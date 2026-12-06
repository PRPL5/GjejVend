using GjejVend.Application.Common;
using GjejVend.Application.Listings;
using GjejVend.Domain.Listings;
using GjejVend.Domain.Pricing;
using GjejVend.Infrastructure.Listings;
using GjejVend.Infrastructure.Persistence;

namespace GjejVend.Infrastructure.IntegrationTests;

/// <summary>IAvailabilityService against the real availability functions: open, closed by an override, full.</summary>
[Collection(DatabaseGroup.Name)]
public sealed class AvailabilityFlowTests(DatabaseFixture database)
{
    private sealed record TestUser(Guid? Id) : ICurrentUser;

    /// <summary>A published lot with 3 spots, open around the clock.</summary>
    private async Task<(Guid Owner, Guid Lot)> OpenLotAsync()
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
            .CreateAsync(new ListingRequest($"Lot {Guid.NewGuid():N}", null, "Street 1", null, null, null, 42.6629m, 21.1655m,
                ParkingType.OutdoorLot, InventoryMode.Capacity, 3, null, null, null));
        await new ScheduleService(new ScheduleRepository(db), listings, ownership, access, TimeProvider.System)
            .SetHoursAsync(lot.Id, Enumerable.Range(1, 7).Select(d => new DayHoursDto(d, new TimeOnly(0, 0), new TimeOnly(0, 0))).ToList());
        await connection.ExecuteAsync("UPDATE parking_locations SET listing_status = 'published' WHERE id = $1", lot.Id);
        return (owner, lot.Id);
    }

    private AvailabilityService Service(GjejVendDbContext db, Guid? user)
    {
        var access = new AccessGuard(new TestUser(user), db);
        var listings = new ListingRepository(db);
        return new AvailabilityService(new AvailabilityRepository(db), listings, new SpaceRepository(db),
            new ListingOwnership(listings, new ProviderRepository(db), access));
    }

    private static readonly DateTimeOffset Start = DateTimeOffset.UtcNow.AddDays(2);
    private static readonly DateTimeOffset End = Start.AddHours(2);

    [Fact]
    public async Task An_open_lot_shows_its_free_spots()
    {
        var (_, lot) = await OpenLotAsync();
        await using var db = database.CreateContext(new TestUser(null));

        var result = await Service(db, null).GetAsync(lot, Start, End);

        Assert.True(result.IsAvailable);
        Assert.Equal(3, result.FreeCapacity);
    }

    [Fact]
    public async Task A_closed_override_makes_the_lot_unavailable()
    {
        var (owner, lot) = await OpenLotAsync();
        await using (var ownerDb = database.CreateContext(new TestUser(owner)))
        {
            var access = new AccessGuard(new TestUser(owner), ownerDb);
            var listings = new ListingRepository(ownerDb);
            await new ScheduleService(new ScheduleRepository(ownerDb), listings, new ListingOwnership(listings, new ProviderRepository(ownerDb), access), access, TimeProvider.System)
                .AddOverrideAsync(lot, new OverrideRequest(Start.AddHours(-1), End.AddHours(1), OverrideKind.Closed, null, "Maintenance"));
        }
        await using var db = database.CreateContext(new TestUser(null));

        var result = await Service(db, null).GetAsync(lot, Start, End);

        Assert.False(result.IsOpen);
        Assert.False(result.IsAvailable);
    }

    [Fact]
    public async Task A_full_lot_is_unavailable()
    {
        var (_, lot) = await OpenLotAsync();
        await using (var connection = await database.OpenAsync())
            await connection.ExecuteAsync("UPDATE parking_locations SET offline_occupied = total_capacity WHERE id = $1", lot);
        await using var db = database.CreateContext(new TestUser(null));

        var result = await Service(db, null).GetAsync(lot, Start, End);

        Assert.True(result.IsOpen);
        Assert.Equal(0, result.FreeCapacity);
        Assert.False(result.IsAvailable);
    }
}
