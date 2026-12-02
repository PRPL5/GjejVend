using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Serialization;
using GjejVend.Application.Listings;

namespace GjejVend.Api.IntegrationTests;

/// <summary>The availability endpoint over HTTP, with a simplified in-memory availability.</summary>
public sealed class AvailabilityApiTests(ApiFactory factory) : IClassFixture<ApiFactory>
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web) { Converters = { new JsonStringEnumConverter() } };

    private async Task<Guid> LotAsync(bool publish)
    {
        using var owner = factory.CreateClient();
        owner.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", factory.CreateToken(Guid.NewGuid()));
        (await owner.PostAsJsonAsync("/api/providers", new { providerType = "Individual", displayName = "Owner" })).Dispose();
        using var created = await owner.PostAsJsonAsync("/api/listings", new
        {
            name = "Parking Qendra",
            addressLine = "Rr. Agim Ramadani 12",
            latitude = 42.6629m,
            longitude = 21.1655m,
            parkingType = "Garage",
            inventoryMode = "Capacity",
            totalCapacity = 40,
        });
        var lot = (await created.Content.ReadFromJsonAsync<ListingResponse>(Json))!.Id;
        var week = Enumerable.Range(1, 7).Select(d => new { weekday = d, opensAt = "00:00", closesAt = "00:00" });
        (await owner.PutAsJsonAsync($"/api/listings/{lot}/hours", week)).Dispose();
        (await owner.PatchAsJsonAsync($"/api/listings/{lot}/occupancy", new { offlineOccupied = 15 })).Dispose();
        if (publish) factory.Store.Publish(lot);
        return lot;
    }

    private static string Url(Guid lot, int startHours, int endHours)
    {
        var now = DateTimeOffset.UtcNow;
        return $"/api/listings/{lot}/availability?from={Uri.EscapeDataString(now.AddHours(startHours).ToString("O"))}&to={Uri.EscapeDataString(now.AddHours(endHours).ToString("O"))}";
    }

    [Fact]
    public async Task Anyone_sees_how_many_spots_a_published_lot_has_free()
    {
        var lot = await LotAsync(publish: true);
        using var anonymous = factory.CreateClient();

        var result = await anonymous.GetFromJsonAsync<AvailabilityResponse>(Url(lot, 1, 3), Json);

        Assert.True(result!.IsAvailable);
        Assert.Equal(25, result.FreeCapacity);
    }

    [Fact]
    public async Task A_draft_lot_is_hidden()
    {
        var lot = await LotAsync(publish: false);
        using var anonymous = factory.CreateClient();

        using var response = await anonymous.GetAsync(Url(lot, 1, 3));

        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
    }

    [Fact]
    public async Task A_period_that_ends_before_it_starts_is_a_bad_request()
    {
        var lot = await LotAsync(publish: true);
        using var anonymous = factory.CreateClient();

        using var response = await anonymous.GetAsync(Url(lot, 3, 1));

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }
}
