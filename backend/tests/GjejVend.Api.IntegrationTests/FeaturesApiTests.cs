using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Serialization;
using GjejVend.Application.Listings;
using GjejVend.Domain.Identity;

namespace GjejVend.Api.IntegrationTests;

/// <summary>Amenities and accepted vehicle types over HTTP, with the in-memory store in place of the database.</summary>
public sealed class FeaturesApiTests(ApiFactory factory) : IClassFixture<ApiFactory>
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web) { Converters = { new JsonStringEnumConverter() } };

    private HttpClient ClientFor(Guid userId)
    {
        var client = factory.CreateClient();
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", factory.CreateToken(userId));
        return client;
    }

    private async Task<(HttpClient Owner, Guid LotId)> OwnerWithLotAsync()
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
            inventoryMode = "Capacity",
            totalCapacity = 40,
        });
        var lot = await created.Content.ReadFromJsonAsync<ListingResponse>(Json);
        return (owner, lot!.Id);
    }

    [Fact]
    public async Task Anyone_can_read_the_amenities_catalogue()
    {
        using var anonymous = factory.CreateClient();

        var amenities = await anonymous.GetFromJsonAsync<List<AmenityResponse>>("/api/amenities", Json);

        Assert.Equal(7, amenities!.Count);
        Assert.Contains(amenities, a => a is { Code: "ev_charging", Icon: "plug-zap" });
    }

    [Fact]
    public async Task Owner_sets_amenities_and_accepted_vehicle_types()
    {
        var (owner, lot) = await OwnerWithLotAsync();
        using var _ = owner;

        using var amenities = await owner.PutAsJsonAsync($"/api/listings/{lot}/amenities", new[] { "CCTV", "gated", "cctv" });
        using var types = await owner.PutAsJsonAsync($"/api/listings/{lot}/vehicle-types", new[] { "Car", "Suv" });
        var features = await owner.GetFromJsonAsync<LotFeaturesResponse>($"/api/listings/{lot}/features", Json);

        Assert.Equal(HttpStatusCode.OK, amenities.StatusCode);
        Assert.Equal(HttpStatusCode.OK, types.StatusCode);
        Assert.Equal(["cctv", "gated"], features!.Amenities);
        Assert.Equal([VehicleType.Car, VehicleType.Suv], features.VehicleTypes);
    }

    [Fact]
    public async Task An_empty_list_accepts_every_vehicle_again()
    {
        var (owner, lot) = await OwnerWithLotAsync();
        using var _ = owner;
        (await owner.PutAsJsonAsync($"/api/listings/{lot}/vehicle-types", new[] { "Motorcycle" })).Dispose();

        using var cleared = await owner.PutAsJsonAsync($"/api/listings/{lot}/vehicle-types", Array.Empty<string>());
        var features = await cleared.Content.ReadFromJsonAsync<LotFeaturesResponse>(Json);

        Assert.Empty(features!.VehicleTypes);
    }

    [Fact]
    public async Task An_unknown_amenity_is_a_bad_request()
    {
        var (owner, lot) = await OwnerWithLotAsync();
        using var _ = owner;

        using var response = await owner.PutAsJsonAsync($"/api/listings/{lot}/amenities", new[] { "cctv", "pool" });

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task Another_owner_cannot_change_the_features()
    {
        var (owner, lot) = await OwnerWithLotAsync();
        using var _ = owner;
        var (other, __) = await OwnerWithLotAsync();
        using var ___ = other;

        using var response = await other.PutAsJsonAsync($"/api/listings/{lot}/vehicle-types", new[] { "Van" });

        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
    }
}
