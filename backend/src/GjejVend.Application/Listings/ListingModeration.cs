using GjejVend.Application.Common;
using GjejVend.Domain.Listings;
using GjejVend.Infrastructure.Listings;

namespace GjejVend.Application.Listings;

/// <summary>
/// What M1 offers M3 (admin) for publishing: M3 decides, M1 changes the listing tables. The caller has already
/// checked that the user is an admin. Each call saves at once.
/// </summary>
public interface IListingModeration
{
    /// <summary>Approve: the lot becomes verified and published, so search finds it.</summary>
    Task PublishAsync(Guid locationId, CancellationToken ct = default);

    /// <summary>Reject: the lot is marked rejected and goes back to draft so the owner can fix it and submit again.</summary>
    Task RejectAsync(Guid locationId, CancellationToken ct = default);

    /// <summary>Suspend (e.g. after a report): the lot leaves search and booking until it is published again.</summary>
    Task SuspendAsync(Guid locationId, CancellationToken ct = default);
}

public sealed class ListingModeration(IListingRepository listings) : IListingModeration
{
    public Task PublishAsync(Guid locationId, CancellationToken ct = default) =>
        ChangeAsync(locationId, l =>
        {
            l.VerificationStatus = VerificationStatus.Verified;
            l.ListingStatus = ListingStatus.Published;
        }, ct);

    public Task RejectAsync(Guid locationId, CancellationToken ct = default) =>
        ChangeAsync(locationId, l =>
        {
            l.VerificationStatus = VerificationStatus.Rejected;
            if (l.ListingStatus == ListingStatus.PendingReview) l.ListingStatus = ListingStatus.Draft;
        }, ct);

    public Task SuspendAsync(Guid locationId, CancellationToken ct = default) =>
        ChangeAsync(locationId, l => l.ListingStatus = ListingStatus.Suspended, ct);

    private async Task ChangeAsync(Guid locationId, Action<ParkingLocation> change, CancellationToken ct)
    {
        var location = await listings.FindByIdAsync(locationId, ct) ?? throw new NotFoundException("Parking lot not found.");
        change(location);
        await listings.SaveChangesAsync(ct);
    }
}
