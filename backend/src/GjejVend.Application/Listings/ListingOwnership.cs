using GjejVend.Application.Common;
using GjejVend.Domain.Listings;
using GjejVend.Infrastructure.Listings;

namespace GjejVend.Application.Listings;

public interface IListingOwnership
{
    Task<ParkingProvider> RequireProviderAsync(CancellationToken ct = default);

    Task<ParkingLocation> RequireOwnedLotAsync(Guid locationId, CancellationToken ct = default);
}

public sealed class ListingOwnership(IListingRepository listings, IProviderRepository providers, AccessGuard access) : IListingOwnership
{
    public async Task<ParkingProvider> RequireProviderAsync(CancellationToken ct = default)
    {
        var userId = access.RequireUser();
        return await providers.FindByOwnerAsync(userId, ct)
            ?? throw new ForbiddenException("Create your provider profile before listing a lot.");
    }

    public async Task<ParkingLocation> RequireOwnedLotAsync(Guid locationId, CancellationToken ct = default)
    {
        var provider = await RequireProviderAsync(ct);
        var location = await listings.FindByIdAsync(locationId, ct) ?? throw new NotFoundException("Parking lot not found.");
        if (location.ProviderId != provider.Id) throw new ForbiddenException("This lot belongs to another owner.");
        return location;
    }
}
