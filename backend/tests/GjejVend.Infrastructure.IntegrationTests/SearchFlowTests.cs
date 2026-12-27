using GjejVend.Application.Common;
using GjejVend.Application.Listings;
using GjejVend.Domain.Identity;
using GjejVend.Domain.Listings;
using GjejVend.Infrastructure.Listings;
using GjejVend.Infrastructure.Persistence;

namespace GjejVend.Infrastructure.IntegrationTests;

[Collection(DatabaseGroup.Name)]
public sealed class SearchFlowTests(DatabaseFixture database)
{
    private sealed record TestUser(Guid? Id) : ICurrentUser;

    private async Task<Guid> LotAsync(decimal latitude, decimal longitude, decimal hourlyRate, bool publish = true)
    {
        await using var connection = await database.OpenAsync();
        var owner = await connection.CreateUserAsync();
        await using var db = database.CreateContext(new TestUser(owner));
        var access = new AccessGuard(new TestUser(owner), db);
        await new ProviderService(new ProviderRepository(db), access)
            .CreateAsync(new ProviderRequest(ProviderType.Individual, "Owner", null, null, null, null, null));
        var listings = new ListingRepository(db);
        var ownership = new ListingOwnership(listings, new ProviderRepository(db), access);
        var lot = await new ListingService(listings, ownership, new ParkingLocationFactory(listings), TimeProvider.System)
            .CreateAsync(new ListingRequest($"Lot {Guid.NewGuid():N}", null, "Street 1", null, null, null, latitude, longitude,
                ParkingType.OutdoorLot, InventoryMode.Capacity, 10, null, null, null));
        await new RateService(new RateRepository(db), ownership, TimeProvider.System)
            .SetAsync(lot.Id, new RateRequest(hourlyRate, null, null, null, null));

        await connection.ExecuteAsync(
            "INSERT INTO parking_operating_hours (location_id, weekday, opens_at, closes_at) SELECT $1, d, '00:00', '00:00' FROM generate_series(1, 7) d",
            lot.Id);
        if (publish)
            await connection.ExecuteAsync("UPDATE parking_locations SET listing_status = 'published' WHERE id = $1", lot.Id);
        return lot.Id;
    }

    private async Task<IReadOnlyList<SearchHit>> SearchAsync(SearchQuery query)
    {
        await using var db = database.CreateContext(new TestUser(null));
        return (await new SearchService(new SearchRepository(db)).SearchAsync(query)).Items;
    }

    private static SearchQuery Around(DateTimeOffset? from = null, VehicleType? vehicle = null, decimal? maxPrice = null) =>
        new(42.6629, 21.1655, 1000, from, from?.AddHours(2), vehicle, maxPrice, PageSize: 200);

    [Fact]
    public async Task Searching_central_pristina_returns_published_lots_with_free_spots_and_price()
    {
        var lot = await LotAsync(42.6640m, 21.1660m, 1.50m);
        var draft = await LotAsync(42.6641m, 21.1661m, 1.50m, publish: false);
        await using (var connection = await database.OpenAsync())
            await connection.ExecuteAsync("UPDATE parking_locations SET offline_occupied = 4 WHERE id = $1", lot);

        var hits = await SearchAsync(Around(DateTimeOffset.UtcNow.AddHours(1)));

        var hit = Assert.Single(hits, h => h.LocationId == lot);
        Assert.Equal(1.50m, hit.HourlyRate);
        Assert.Equal("EUR", hit.Currency);
        Assert.True(hit.IsOpen);
        Assert.Equal(6, hit.FreeCapacity);
        Assert.Equal(ParkingType.OutdoorLot, hit.ParkingType);
        Assert.InRange(hit.DistanceMeters, 1, 1000);
        Assert.DoesNotContain(hits, h => h.LocationId == draft);
    }

    [Fact]
    public async Task Without_a_period_open_state_and_free_spots_are_unknown()
    {
        var lot = await LotAsync(42.6642m, 21.1662m, 1.00m);

        var hit = Assert.Single(await SearchAsync(Around()), h => h.LocationId == lot);

        Assert.Null(hit.IsOpen);
        Assert.Null(hit.FreeCapacity);
    }

    [Fact]
    public async Task The_price_cap_and_vehicle_type_filters_change_the_results()
    {
        var cheap = await LotAsync(42.6645m, 21.1665m, 1.00m);
        var dear = await LotAsync(42.6646m, 21.1666m, 3.00m);
        await using (var connection = await database.OpenAsync())
            await connection.ExecuteAsync(
                "INSERT INTO parking_location_vehicle_types (location_id, vehicle_type) VALUES ($1, 'motorcycle')", cheap);

        var all = await SearchAsync(Around());
        var capped = await SearchAsync(Around(maxPrice: 2m));
        var cars = await SearchAsync(Around(vehicle: VehicleType.Car));
        var motorcycles = await SearchAsync(Around(vehicle: VehicleType.Motorcycle));

        Assert.Contains(all, h => h.LocationId == cheap);
        Assert.Contains(all, h => h.LocationId == dear);
        Assert.DoesNotContain(capped, h => h.LocationId == dear);
        Assert.Contains(capped, h => h.LocationId == cheap);
        Assert.DoesNotContain(cars, h => h.LocationId == cheap);
        Assert.Contains(cars, h => h.LocationId == dear);
        Assert.Contains(motorcycles, h => h.LocationId == cheap);
    }

    [Fact]
    public async Task Area_search_returns_the_lots_inside_the_map()
    {
        var inside = await LotAsync(42.6555m, 21.1555m, 1.00m);
        var outside = await LotAsync(42.6555m, 21.1450m, 1.00m);
        await using var db = database.CreateContext(new TestUser(null));

        var hits = await new SearchService(new SearchRepository(db))
            .SearchAreaAsync(new AreaQuery(42.6500, 21.1500, 42.6600, 21.1600, null, null, null, null, null));

        Assert.Contains(hits.Items, h => h.LocationId == inside);
        Assert.DoesNotContain(hits.Items, h => h.LocationId == outside);
    }

    [Fact]
    public async Task Pages_of_results_do_not_repeat_or_skip_lots_at_the_same_distance()
    {
        var lots = new List<Guid>();
        for (var i = 0; i < 5; i++) lots.Add(await LotAsync(42.6200m, 21.1200m, 1.00m));
        await using var db = database.CreateContext(new TestUser(null));
        var search = new SearchService(new SearchRepository(db));

        var pages = new List<PagedResult<SearchHit>>();
        for (var page = 1; page <= 3; page++)
            pages.Add(await search.SearchAsync(new SearchQuery(42.6200, 21.1200, 100, null, null, null, null, page, 2)));

        Assert.All(pages, page => Assert.Equal(5, page.Total));
        Assert.Equal([2, 2, 1], pages.Select(page => page.Items.Count));
        Assert.Equal(lots.Order(), pages.SelectMany(page => page.Items).Select(hit => hit.LocationId).Order());
    }
}
