using System.Globalization;
using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Serialization;
using GjejVend.Application.Listings;
using GjejVend.Infrastructure.Listings;

namespace GjejVend.Api.IntegrationTests;

/// <summary>Public geo search over HTTP, with the in-memory store in place of search_parking.</summary>
public sealed class SearchApiTests(ApiFactory factory) : IClassFixture<ApiFactory>
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web) { Converters = { new JsonStringEnumConverter() } };

    // Central Pristina (Sheshi Skënderbeu).
    private const double Lat = 42.6629;
    private const double Lng = 21.1655;

    private async Task<Guid> LotAsync(decimal latitude, decimal longitude, decimal hourlyRate, bool publish = true)
    {
        using var owner = factory.CreateClient();
        owner.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", factory.CreateToken(Guid.NewGuid()));
        (await owner.PostAsJsonAsync("/api/providers", new { providerType = "Individual", displayName = "Owner" })).Dispose();
        using var created = await owner.PostAsJsonAsync("/api/listings", new
        {
            name = "Parking Qendra",
            addressLine = "Rr. Agim Ramadani 12",
            latitude,
            longitude,
            parkingType = "Garage",
            inventoryMode = "Capacity",
            totalCapacity = 40,
        });
        var lot = (await created.Content.ReadFromJsonAsync<ListingResponse>(Json))!.Id;
        (await owner.PostAsJsonAsync($"/api/listings/{lot}/rates", new { hourlyRate })).Dispose();
        if (publish) factory.Store.Publish(lot);
        return lot;
    }

    private static string Num(double value) => value.ToString(CultureInfo.InvariantCulture);

    [Fact]
    public async Task Anyone_finds_published_lots_nearby_with_price_but_not_drafts()
    {
        var near = await LotAsync(42.6640m, 21.1660m, 1.50m);
        var draft = await LotAsync(42.6641m, 21.1661m, 1.00m, publish: false);
        using var anonymous = factory.CreateClient();

        var hits = await anonymous.GetFromJsonAsync<List<SearchHit>>($"/api/search?lat={Num(Lat)}&lng={Num(Lng)}&radius=1000", Json);

        var hit = Assert.Single(hits!, h => h.LocationId == near);
        Assert.Equal(1.50m, hit.HourlyRate);
        Assert.True(hit.DistanceMeters < 1000);
        Assert.DoesNotContain(hits!, h => h.LocationId == draft);
    }

    [Fact]
    public async Task The_price_cap_and_radius_filter_the_results()
    {
        var cheap = await LotAsync(42.6650m, 21.1670m, 1.00m);
        var dear = await LotAsync(42.6651m, 21.1671m, 3.00m);
        var far = await LotAsync(42.7000m, 21.2000m, 1.00m);
        using var anonymous = factory.CreateClient();

        var hits = await anonymous.GetFromJsonAsync<List<SearchHit>>(
            $"/api/search?lat={Num(Lat)}&lng={Num(Lng)}&radius=1000&maxPrice=2", Json);

        Assert.Contains(hits!, h => h.LocationId == cheap);
        Assert.DoesNotContain(hits!, h => h.LocationId == dear);
        Assert.DoesNotContain(hits!, h => h.LocationId == far);
    }

    [Fact]
    public async Task Area_search_keeps_only_lots_inside_the_map()
    {
        var inside = await LotAsync(42.6560m, 21.1550m, 1.00m);
        var outside = await LotAsync(42.6560m, 21.1450m, 1.00m);
        using var anonymous = factory.CreateClient();

        var hits = await anonymous.GetFromJsonAsync<List<SearchHit>>(
            "/api/search/area?minLat=42.6500&minLng=21.1500&maxLat=42.6600&maxLng=21.1600", Json);

        Assert.Contains(hits!, h => h.LocationId == inside);
        Assert.DoesNotContain(hits!, h => h.LocationId == outside);
    }

    [Theory]
    [InlineData("/api/search?lat=42.66&lng=21.16&radius=10")]
    [InlineData("/api/search?lat=42.66&lng=21.16&radius=50000")]
    [InlineData("/api/search?lat=95&lng=21.16")]
    [InlineData("/api/search?lat=42.66&lng=21.16&from=2030-01-01T10:00:00Z")]
    [InlineData("/api/search?lat=42.66&lng=21.16&from=2030-01-01T10:00:00Z&to=2030-01-01T09:00:00Z")]
    [InlineData("/api/search?lat=42.66&lng=21.16&maxPrice=0")]
    [InlineData("/api/search/area?minLat=42.67&minLng=21.15&maxLat=42.66&maxLng=21.16")]
    [InlineData("/api/search/area?minLat=42.0&minLng=21.0&maxLat=43.0&maxLng=22.0")]
    public async Task Invalid_searches_are_a_bad_request(string url)
    {
        using var anonymous = factory.CreateClient();

        using var response = await anonymous.GetAsync(url);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }
}
