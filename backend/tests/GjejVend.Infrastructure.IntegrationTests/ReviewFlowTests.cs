using GjejVend.Application.Admin;
using GjejVend.Application.Common;
using GjejVend.Application.Listings;
using GjejVend.Domain.Listings;
using GjejVend.Domain.Moderation;
using GjejVend.Infrastructure.Listings;
using GjejVend.Infrastructure.Persistence;

namespace GjejVend.Infrastructure.IntegrationTests;

/// <summary>
/// The publish flow against a real database: the owner submits (M1), the admin reviews in the M3 queue,
/// and an approved lot shows up in search.
/// </summary>
[Collection(DatabaseGroup.Name)]
public sealed class ReviewFlowTests(DatabaseFixture database)
{
    private sealed record TestUser(Guid? Id) : ICurrentUser;

    private static ListingReviewService Reviews(GjejVendDbContext db, Guid owner)
    {
        var access = new AccessGuard(new TestUser(owner), db);
        var ownership = new ListingOwnership(new ListingRepository(db), new ProviderRepository(db), access);
        return new ListingReviewService(new ReviewRepository(db), new ScheduleRepository(db), new RateRepository(db), ownership, access);
    }

    /// <summary>An owner with a draft lot that has opening hours and a price, ready to submit.</summary>
    private async Task<(Guid Owner, Guid Lot)> ReadyLotAsync(decimal latitude)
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
            .CreateAsync(new ListingRequest($"Lot {Guid.NewGuid():N}", null, "Street 1", null, null, null, latitude, 21.1655m,
                ParkingType.OutdoorLot, InventoryMode.Capacity, 5, null, null, null));
        await new ScheduleService(new ScheduleRepository(db), listings, ownership, access, TimeProvider.System)
            .SetHoursAsync(lot.Id, Enumerable.Range(1, 7).Select(d => new DayHoursDto(d, new TimeOnly(0, 0), new TimeOnly(0, 0))).ToList());
        await new RateService(new RateRepository(db), ownership, TimeProvider.System)
            .SetAsync(lot.Id, new RateRequest(1.50m, null, null, null, null));
        return (owner, lot.Id);
    }

    private async Task<Guid> AdminAsync()
    {
        await using var connection = await database.OpenAsync();
        var admin = await connection.CreateUserAsync();
        await connection.ExecuteAsync("INSERT INTO user_roles (user_id, role) VALUES ($1, 'admin')", admin);
        return admin;
    }

    private async Task ReviewAsync(Guid lot, bool approve, string? notes)
    {
        var admin = await AdminAsync();
        await using var db = database.CreateContext(new TestUser(admin));
        var queue = new VerificationService(db, new AccessGuard(new TestUser(admin), db), TimeProvider.System);
        var request = (await queue.ListAsync(VerificationRequestStatus.Pending)).Single(r => r.TargetId == lot);
        await queue.ReviewAsync(request.Id, approve, notes);
    }

    private async Task<bool> SearchableAsync(Guid lot, decimal latitude)
    {
        await using var db = database.CreateContext(new TestUser(null));
        var hits = await new SearchService(new SearchRepository(db))
            .SearchAsync(new SearchQuery((double)latitude, 21.1655, 300, null, null, null, null, 200));
        return hits.Any(h => h.LocationId == lot);
    }

    [Fact]
    public async Task A_submitted_lot_is_published_and_searchable_after_the_admin_approves()
    {
        const decimal latitude = 42.6610m;
        var (owner, lot) = await ReadyLotAsync(latitude);
        await using (var db = database.CreateContext(new TestUser(owner)))
        {
            var pending = await Reviews(db, owner).SubmitAsync(lot, new SubmitRequest([$"{owner}/ownership.pdf"]));
            Assert.Equal(ListingStatus.PendingReview, pending.ListingStatus);
        }
        Assert.False(await SearchableAsync(lot, latitude));

        await ReviewAsync(lot, approve: true, notes: null);

        await using var check = database.CreateContext(new TestUser(owner));
        var status = await Reviews(check, owner).GetStatusAsync(lot);
        Assert.Equal(ListingStatus.Published, status.ListingStatus);
        Assert.Equal(VerificationStatus.Verified, status.VerificationStatus);
        Assert.Equal(VerificationRequestStatus.Approved, status.RequestStatus);
        Assert.True(await SearchableAsync(lot, latitude));
    }

    [Fact]
    public async Task A_rejected_lot_shows_the_notes_and_can_be_submitted_again()
    {
        var (owner, lot) = await ReadyLotAsync(42.6612m);
        await using (var db = database.CreateContext(new TestUser(owner)))
            await Reviews(db, owner).SubmitAsync(lot, new SubmitRequest([$"{owner}/ownership.pdf"]));

        await ReviewAsync(lot, approve: false, notes: "The document is not readable.");

        await using var again = database.CreateContext(new TestUser(owner));
        var reviews = Reviews(again, owner);
        var rejected = await reviews.GetStatusAsync(lot);
        var resubmitted = await reviews.SubmitAsync(lot, new SubmitRequest([$"{owner}/ownership-v2.pdf"]));

        Assert.Equal(ListingStatus.Draft, rejected.ListingStatus);
        Assert.Equal("The document is not readable.", rejected.ReviewNotes);
        Assert.Equal(ListingStatus.PendingReview, resubmitted.ListingStatus);
        await using var connection = await database.OpenAsync();
        Assert.Equal(2L, await connection.ScalarAsync<long>("SELECT count(*) FROM verification_requests WHERE location_id = $1", lot));
    }

    [Fact]
    public async Task Listing_moderation_publishes_and_suspends_a_lot()
    {
        const decimal latitude = 42.6614m;
        var (_, lot) = await ReadyLotAsync(latitude);
        await using var db = database.CreateContext(new TestUser(null));
        var moderation = new ListingModeration(new ListingRepository(db));

        await moderation.PublishAsync(lot);
        var searchableWhenPublished = await SearchableAsync(lot, latitude);
        await moderation.SuspendAsync(lot);

        Assert.True(searchableWhenPublished);
        Assert.False(await SearchableAsync(lot, latitude));
    }
}
