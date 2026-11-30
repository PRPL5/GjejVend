using GjejVend.Application.Common;
using GjejVend.Application.Listings;
using GjejVend.Domain.Listings;
using GjejVend.Infrastructure.Listings;
using GjejVend.Infrastructure.Persistence;

namespace GjejVend.Infrastructure.IntegrationTests;

/// <summary>The live free-spot control against a real database: location_free_capacity (used by search and booking) follows it.</summary>
[Collection(DatabaseGroup.Name)]
public sealed class OccupancyFlowTests(DatabaseFixture database)
{
    private sealed record TestUser(Guid? Id) : ICurrentUser;

    private const string FreeNow = "SELECT location_free_capacity($1, now() + interval '1 hour', now() + interval '2 hours')";

    [Fact]
    public async Task Setting_five_taken_spots_leaves_five_fewer_free()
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
                ParkingType.OutdoorLot, InventoryMode.Capacity, 12, null, null, null));
        var before = await connection.ScalarAsync<int>(FreeNow, lot.Id);

        await new OccupancyService(listings, ownership).SetAsync(lot.Id, new OccupancyRequest(5));

        Assert.Equal(12, before);
        Assert.Equal(7, await connection.ScalarAsync<int>(FreeNow, lot.Id));
        Assert.Equal(5, await connection.ScalarAsync<int>("SELECT offline_occupied FROM parking_locations WHERE id = $1", lot.Id));
    }
}
