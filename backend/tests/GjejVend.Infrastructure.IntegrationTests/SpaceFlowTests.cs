using GjejVend.Application.Common;
using GjejVend.Application.Listings;
using GjejVend.Domain.Identity;
using GjejVend.Domain.Listings;
using GjejVend.Infrastructure.Listings;
using GjejVend.Infrastructure.Persistence;

namespace GjejVend.Infrastructure.IntegrationTests;

/// <summary>
/// Spaces, amenities and vehicle types set through the M1 services against a real database:
/// free capacity counts active spaces, and search filters on the accepted vehicle types.
/// </summary>
[Collection(DatabaseGroup.Name)]
public sealed class SpaceFlowTests(DatabaseFixture database)
{
    private sealed record TestUser(Guid? Id) : ICurrentUser;

    private sealed record Services(SpaceService Spaces, FeatureService Features);

    private static Services Build(GjejVendDbContext db, Guid owner)
    {
        var access = new AccessGuard(new TestUser(owner), db);
        var ownership = new ListingOwnership(new ListingRepository(db), new ProviderRepository(db), access);
        return new Services(
            new SpaceService(new SpaceRepository(db), ownership, TimeProvider.System),
            new FeatureService(new FeatureRepository(db), ownership));
    }

    /// <summary>An owner with one published lot near central Pristina, open around the clock.</summary>
    private async Task<(Guid Owner, Guid Lot)> LotAsync(InventoryMode mode)
    {
        await using var connection = await database.OpenAsync();
        var owner = await connection.CreateUserAsync();
        await using var db = database.CreateContext(new TestUser(owner));
        var access = new AccessGuard(new TestUser(owner), db);
        await new ProviderService(new ProviderRepository(db), access)
            .CreateAsync(new ProviderRequest(ProviderType.Individual, "Owner", null, null, null, null, null));
        var listings = new ListingRepository(db);
        var lot = await new ListingService(listings, new ListingOwnership(listings, new ProviderRepository(db), access),
                new ParkingLocationFactory(listings), TimeProvider.System)
            .CreateAsync(new ListingRequest($"Lot {Guid.NewGuid():N}", null, "Street 1", null, null, null, 42.6570m, 21.1570m,
                ParkingType.Garage, mode, 3, null, null, null));

        await connection.ExecuteAsync("UPDATE parking_locations SET listing_status = 'published' WHERE id = $1", lot.Id);
        await connection.ExecuteAsync(
            "INSERT INTO parking_operating_hours (location_id, weekday, opens_at, closes_at) SELECT $1, d, '00:00', '00:00' FROM generate_series(1, 7) d",
            lot.Id);
        return (owner, lot.Id);
    }

    private const string FreeSoon = "SELECT location_free_capacity($1, now() + interval '1 hour', now() + interval '2 hours')";

    [Fact]
    public async Task Free_capacity_counts_only_active_spaces()
    {
        var (owner, lot) = await LotAsync(InventoryMode.Spaces);
        await using var db = database.CreateContext(new TestUser(owner));
        var services = Build(db, owner);

        await services.Spaces.AddAsync(lot, new SpaceRequest("A1"));
        var a2 = await services.Spaces.AddAsync(lot, new SpaceRequest("A2", HasEvCharger: true));
        await services.Spaces.AddAsync(lot, new SpaceRequest("A3"));
        await services.Spaces.UpdateAsync(lot, a2.Id, new SpaceRequest("A2", HasEvCharger: true, Status: SpaceStatus.OutOfService));
        var a3 = (await services.Spaces.ListAsync(lot)).Single(s => s.Label == "A3");
        await services.Spaces.DeleteAsync(lot, a3.Id);

        await using var connection = await database.OpenAsync();
        Assert.Equal(1, await connection.ScalarAsync<int>(FreeSoon, lot));
        Assert.Equal("A1:active,A2:out_of_service", await connection.ScalarAsync<string>(
            "SELECT string_agg(label || ':' || status, ',' ORDER BY label) FROM parking_spaces WHERE location_id = $1 AND deleted_at IS NULL", lot));
    }

    [Fact]
    public async Task A_deleted_space_frees_its_label()
    {
        var (owner, lot) = await LotAsync(InventoryMode.Spaces);
        await using var db = database.CreateContext(new TestUser(owner));
        var services = Build(db, owner);
        var first = await services.Spaces.AddAsync(lot, new SpaceRequest("B1"));
        await services.Spaces.DeleteAsync(lot, first.Id);

        var again = await services.Spaces.AddAsync(lot, new SpaceRequest("B1"));

        Assert.NotEqual(first.Id, again.Id);
        await using var connection = await database.OpenAsync();
        Assert.Equal(2L, await connection.ScalarAsync<long>("SELECT count(*) FROM parking_spaces WHERE location_id = $1", lot));
    }

    [Fact]
    public async Task Search_filters_by_the_vehicle_types_the_owner_accepts()
    {
        var (owner, lot) = await LotAsync(InventoryMode.Capacity);
        await using var db = database.CreateContext(new TestUser(owner));
        var services = Build(db, owner);

        var features = await services.Features.SetVehicleTypesAsync(lot, [VehicleType.Motorcycle, VehicleType.Motorcycle]);
        await services.Features.SetAmenitiesAsync(lot, ["cctv", "gated"]);
        await services.Features.SetAmenitiesAsync(lot, ["gated", "ev_charging"]);

        var search = new SearchService(new SearchRepository(db));
        SearchQuery Query(VehicleType vehicle) => new(42.6570, 21.1570, 500, null, null, vehicle, null, 200);
        var cars = await search.SearchAsync(Query(VehicleType.Car));
        var motorcycles = await search.SearchAsync(Query(VehicleType.Motorcycle));

        Assert.Equal([VehicleType.Motorcycle], features.VehicleTypes);
        Assert.DoesNotContain(cars, h => h.LocationId == lot);
        Assert.Contains(motorcycles, h => h.LocationId == lot);
        Assert.Equal(["ev_charging", "gated"], (await services.Features.GetAsync(lot)).Amenities);
    }
}
