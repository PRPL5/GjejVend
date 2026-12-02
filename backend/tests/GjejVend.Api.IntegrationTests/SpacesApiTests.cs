using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Serialization;
using GjejVend.Application.Listings;
using GjejVend.Domain.Identity;
using GjejVend.Domain.Listings;

namespace GjejVend.Api.IntegrationTests;

/// <summary>The owner's numbered spaces over HTTP, with the in-memory store in place of the database.</summary>
public sealed class SpacesApiTests(ApiFactory factory) : IClassFixture<ApiFactory>
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web) { Converters = { new JsonStringEnumConverter() } };

    private HttpClient ClientFor(Guid userId)
    {
        var client = factory.CreateClient();
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", factory.CreateToken(userId));
        return client;
    }

    private async Task<(HttpClient Owner, Guid LotId)> OwnerWithLotAsync(string inventoryMode = "Spaces")
    {
        var owner = ClientFor(Guid.NewGuid());
        (await owner.PostAsJsonAsync("/api/providers", new { providerType = "Individual", displayName = "Owner" })).Dispose();
        using var created = await owner.PostAsJsonAsync("/api/listings", new
        {
            name = "Garazhi Dardania",
            addressLine = "Rr. Bill Clinton 5",
            latitude = 42.6560m,
            longitude = 21.1550m,
            parkingType = "Garage",
            inventoryMode,
            totalCapacity = 3,
        });
        var lot = await created.Content.ReadFromJsonAsync<ListingResponse>(Json);
        return (owner, lot!.Id);
    }

    [Fact]
    public async Task Owner_adds_changes_and_removes_spaces()
    {
        var (owner, lot) = await OwnerWithLotAsync();
        using var _ = owner;

        using var added = await owner.PostAsJsonAsync($"/api/listings/{lot}/spaces",
            new { label = " A1 ", hasEvCharger = true, heightLimitCm = 210 });
        var space = await added.Content.ReadFromJsonAsync<SpaceResponse>(Json);
        (await owner.PostAsJsonAsync($"/api/listings/{lot}/spaces", new { label = "A2", vehicleType = "Motorcycle" })).Dispose();
        using var changed = await owner.PutAsJsonAsync($"/api/listings/{lot}/spaces/{space!.Id}",
            new { label = "A1", status = "OutOfService" });
        using var deleted = await owner.DeleteAsync($"/api/listings/{lot}/spaces/{space.Id}");
        var left = await owner.GetFromJsonAsync<List<SpaceResponse>>($"/api/listings/{lot}/spaces", Json);

        Assert.Equal(HttpStatusCode.Created, added.StatusCode);
        Assert.Equal("A1", space.Label);
        Assert.True(space.HasEvCharger);
        Assert.Equal(210, space.HeightLimitCm);
        Assert.Equal(SpaceStatus.OutOfService, (await changed.Content.ReadFromJsonAsync<SpaceResponse>(Json))!.Status);
        Assert.Equal(HttpStatusCode.NoContent, deleted.StatusCode);
        var a2 = Assert.Single(left!);
        Assert.Equal(VehicleType.Motorcycle, a2.VehicleType);
    }

    [Fact]
    public async Task A_label_can_be_used_only_once_per_lot()
    {
        var (owner, lot) = await OwnerWithLotAsync();
        using var _ = owner;
        (await owner.PostAsJsonAsync($"/api/listings/{lot}/spaces", new { label = "B1" })).Dispose();

        using var again = await owner.PostAsJsonAsync($"/api/listings/{lot}/spaces", new { label = "B1" });

        Assert.Equal(HttpStatusCode.Conflict, again.StatusCode);
    }

    [Fact]
    public async Task A_lot_sold_by_capacity_has_no_spaces()
    {
        var (owner, lot) = await OwnerWithLotAsync("Capacity");
        using var _ = owner;

        using var response = await owner.PostAsJsonAsync($"/api/listings/{lot}/spaces", new { label = "C1" });

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Theory]
    [InlineData("")]
    [InlineData("A-very-long-space-label-1")]
    public async Task A_missing_or_long_label_is_a_bad_request(string label)
    {
        var (owner, lot) = await OwnerWithLotAsync();
        using var _ = owner;

        using var response = await owner.PostAsJsonAsync($"/api/listings/{lot}/spaces", new { label });

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task A_size_of_zero_is_a_bad_request()
    {
        var (owner, lot) = await OwnerWithLotAsync();
        using var _ = owner;

        using var response = await owner.PostAsJsonAsync($"/api/listings/{lot}/spaces", new { label = "D1", widthCm = 0 });

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task Another_owner_cannot_see_or_add_spaces()
    {
        var (owner, lot) = await OwnerWithLotAsync();
        using var _ = owner;
        var (other, __) = await OwnerWithLotAsync();
        using var ___ = other;

        using var list = await other.GetAsync($"/api/listings/{lot}/spaces");
        using var add = await other.PostAsJsonAsync($"/api/listings/{lot}/spaces", new { label = "E1" });

        Assert.Equal(HttpStatusCode.Forbidden, list.StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, add.StatusCode);
    }

    [Fact]
    public async Task An_unknown_space_is_not_found()
    {
        var (owner, lot) = await OwnerWithLotAsync();
        using var _ = owner;

        using var response = await owner.DeleteAsync($"/api/listings/{lot}/spaces/{Guid.NewGuid()}");

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }
}
