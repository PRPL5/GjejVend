using GjejVend.Application.Common;
using GjejVend.Domain.Listings;
using GjejVend.Infrastructure.Listings;

namespace GjejVend.Application.Listings;

/// <summary>How many spots are taken by cars that drove in without booking.</summary>
public sealed record OccupancyRequest(int OfflineOccupied);

/// <summary>The owner's live control: total spots, spots taken offline, and what is left for GjejVend before bookings.</summary>
public sealed record OccupancyResponse(Guid LocationId, int TotalCapacity, int OfflineOccupied, int AvailableOnline);

public interface IOccupancyService
{
    /// <summary>The live free-spot control of one of the owner's lots.</summary>
    Task<OccupancyResponse> GetAsync(Guid locationId, CancellationToken ct = default);

    /// <summary>
    /// Sets the spots taken by drive-in cars. Pre: 0 &lt;= value &lt;= total capacity, lot sold by capacity.
    /// Post: location_free_capacity (search and booking) is lower by this value straight away.
    /// </summary>
    Task<OccupancyResponse> SetAsync(Guid locationId, OccupancyRequest request, CancellationToken ct = default);
}

/// <summary>Live free-spot control for owners (M1). Free capacity is never stored; the database derives it.</summary>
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
