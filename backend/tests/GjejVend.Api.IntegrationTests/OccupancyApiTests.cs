using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Serialization;
using GjejVend.Application.Listings;

namespace GjejVend.Api.IntegrationTests;

/// <summary>The owner's live free-spot control over HTTP, with the in-memory store in place of the database.</summary>
public sealed class OccupancyApiTests(ApiFactory factory) : IClassFixture<ApiFactory>
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web) { Converters = { new JsonStringEnumConverter() } };

    private HttpClient ClientFor(Guid userId)
    {
        var client = factory.CreateClient();
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", factory.CreateToken(userId));
        return client;
    }

    private async Task<(HttpClient Owner, Guid LotId)> OwnerWithLotAsync(string inventoryMode = "Capacity")
    {
        var owner = ClientFor(Guid.NewGuid());
        (await owner.PostAsJsonAsync("/api/providers", new { providerType = "Individual", displayName = "Owner" })).Dispose();
        using var created = await owner.PostAsJsonAsync("/api/listings", new
        {
            name = "Parking Qendra",
            addressLine = "Rr. Agim Ramadani 12",
            latitude = 42.6629m,
            longitude = 21.1655m,
            parkingType = "Garage",
            inventoryMode,
            totalCapacity = 40,
        });
        var lot = await created.Content.ReadFromJsonAsync<ListingResponse>(Json);
        return (owner, lot!.Id);
    }

    private static Task<HttpResponseMessage> SetAsync(HttpClient client, Guid lot, int taken) =>
        client.PatchAsJsonAsync($"/api/listings/{lot}/occupancy", new { offlineOccupied = taken });

    [Fact]
    public async Task Owner_sets_spots_taken_offline()
    {
        var (owner, lot) = await OwnerWithLotAsync();
        using var _ = owner;

        using var response = await SetAsync(owner, lot, 5);
        var occupancy = await owner.GetFromJsonAsync<OccupancyResponse>($"/api/listings/{lot}/occupancy", Json);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal(5, occupancy!.OfflineOccupied);
        Assert.Equal(35, occupancy.AvailableOnline);
    }

    [Theory]
    [InlineData(-1)]
    [InlineData(41)]
    public async Task Taken_spots_outside_zero_to_capacity_are_a_bad_request(int taken)
    {
        var (owner, lot) = await OwnerWithLotAsync();
        using var _ = owner;

        using var response = await SetAsync(owner, lot, taken);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task A_lot_sold_by_space_has_no_offline_count()
    {
        var (owner, lot) = await OwnerWithLotAsync("Spaces");
        using var _ = owner;

        using var response = await SetAsync(owner, lot, 1);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task Another_owner_cannot_change_the_count()
    {
        var (owner, lot) = await OwnerWithLotAsync();
        using var _ = owner;
        var (other, _) = await OwnerWithLotAsync();
        using var __ = other;

        using var response = await SetAsync(other, lot, 3);

        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
    }
}
