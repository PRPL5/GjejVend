using GjejVend.Application.Common;
using GjejVend.Domain.Listings;
using GjejVend.Infrastructure.Listings;

namespace GjejVend.Application.Listings;

public sealed record OccupancyRequest(int OfflineOccupied);

public sealed record OccupancyResponse(Guid LocationId, int TotalCapacity, int OfflineOccupied, int AvailableOnline);

public interface IOccupancyService
{
    Task<OccupancyResponse> GetAsync(Guid locationId, CancellationToken ct = default);

    Task<OccupancyResponse> SetAsync(Guid locationId, OccupancyRequest request, CancellationToken ct = default);
}

public sealed class OccupancyService(IListingRepository listings, IListingOwnership ownership) : IOccupancyService
{
    public async Task<OccupancyResponse> GetAsync(Guid locationId, CancellationToken ct = default) =>
        ToResponse(await ownership.RequireOwnedLotAsync(locationId, ct));

    public async Task<OccupancyResponse> SetAsync(Guid locationId, OccupancyRequest request, CancellationToken ct = default)
    {
        var location = await ownership.RequireOwnedLotAsync(locationId, ct);

        if (location.InventoryMode == InventoryMode.Spaces)
            throw new BusinessRuleException("This lot is sold by space. Mark single spaces out of service instead.");
        if (request.OfflineOccupied < 0 || request.OfflineOccupied > location.TotalCapacity)
            throw new BusinessRuleException($"Taken spots must be between 0 and {location.TotalCapacity}.");

        location.OfflineOccupied = request.OfflineOccupied;
        await listings.SaveChangesAsync(ct);
        return ToResponse(location);
    }

    private static OccupancyResponse ToResponse(ParkingLocation l) =>
        new(l.Id, l.TotalCapacity, l.OfflineOccupied, l.TotalCapacity - l.OfflineOccupied);
}
