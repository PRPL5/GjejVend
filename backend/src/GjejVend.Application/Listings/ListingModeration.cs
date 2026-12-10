using GjejVend.Application.Common;
using GjejVend.Domain.Listings;
using GjejVend.Infrastructure.Listings;

namespace GjejVend.Application.Listings;

public interface IListingModeration
{
    Task PublishAsync(Guid locationId, CancellationToken ct = default);

    Task RejectAsync(Guid locationId, CancellationToken ct = default);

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
