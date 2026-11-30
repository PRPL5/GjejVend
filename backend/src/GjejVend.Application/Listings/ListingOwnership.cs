using GjejVend.Application.Common;
using GjejVend.Domain.Listings;
using GjejVend.Infrastructure.Listings;

namespace GjejVend.Application.Listings;

/// <summary>
/// The one ownership check for M1 owner actions. Every service that changes a lot (details, hours, rates,
/// spaces, photos) asks here first, so the rule lives in one place.
/// </summary>
public interface IListingOwnership
{
    /// <summary>The signed-in user's provider profile. Forbidden when they have none yet.</summary>
    Task<ParkingProvider> RequireProviderAsync(CancellationToken ct = default);

    /// <summary>A lot owned by the signed-in provider. NotFound when it does not exist, Forbidden when it is someone else's.</summary>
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
