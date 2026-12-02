using GjejVend.Application.Common;
using GjejVend.Application.Listings;
using GjejVend.Domain.Listings;
using GjejVend.Infrastructure.Listings;
using GjejVend.Infrastructure.Persistence;

namespace GjejVend.Infrastructure.IntegrationTests;

/// <summary>Lot photos against a real database, where one primary photo per lot is a unique index.</summary>
[Collection(DatabaseGroup.Name)]
public sealed class PhotoFlowTests(DatabaseFixture database)
{
    private sealed record TestUser(Guid? Id) : ICurrentUser;

    private async Task<(Guid Owner, Guid Lot)> LotAsync()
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
            .CreateAsync(new ListingRequest($"Lot {Guid.NewGuid():N}", null, "Street 1", null, null, null, 42.6629m, 21.1655m,
                ParkingType.OutdoorLot, InventoryMode.Capacity, 5, null, null, null));
        return (owner, lot.Id);
    }

    private static PhotoService Build(GjejVendDbContext db, Guid owner)
    {
        var access = new AccessGuard(new TestUser(owner), db);
        var listings = new ListingRepository(db);
        return new PhotoService(new PhotoRepository(db), listings, new ListingOwnership(listings, new ProviderRepository(db), access));
    }

    [Fact]
    public async Task Owner_uploads_three_photos_and_picks_a_primary()
    {
        var (owner, lot) = await LotAsync();
        await using var db = database.CreateContext(new TestUser(owner));
        var photos = Build(db, owner);

        await photos.AddAsync(lot, new PhotoRequest($"{lot}/front.jpg"));
        await photos.AddAsync(lot, new PhotoRequest($"{lot}/entrance.jpg"));
        var inside = await photos.AddAsync(lot, new PhotoRequest($"{lot}/inside.jpg"));
        await photos.SetPrimaryAsync(lot, inside.Id);
        await photos.SetPrimaryAsync(lot, inside.Id);

        await using var connection = await database.OpenAsync();
        Assert.Equal("front.jpg:0:f,entrance.jpg:1:f,inside.jpg:2:t", await connection.ScalarAsync<string>(
            """
            SELECT string_agg(split_part(storage_path, '/', 2) || ':' || sort_order || ':' || CASE WHEN is_primary THEN 't' ELSE 'f' END, ',' ORDER BY sort_order)
            FROM parking_photos WHERE location_id = $1
            """, lot));
    }

    [Fact]
    public async Task Deleting_the_primary_promotes_the_next_photo()
    {
        var (owner, lot) = await LotAsync();
        await using var db = database.CreateContext(new TestUser(owner));
        var photos = Build(db, owner);
        var first = await photos.AddAsync(lot, new PhotoRequest($"{lot}/a.jpg"));
        await photos.AddAsync(lot, new PhotoRequest($"{lot}/b.jpg"));
        var c = await photos.AddAsync(lot, new PhotoRequest($"{lot}/c.jpg"));
        await photos.ReorderAsync(lot, [first.Id, c.Id, (await photos.ListAsync(lot))[1].Id]);

        await photos.DeleteAsync(lot, first.Id);

        var left = await photos.ListAsync(lot);
        Assert.Equal(c.Id, Assert.Single(left, p => p.IsPrimary).Id);
        Assert.Equal(2, left.Count);
    }
}
