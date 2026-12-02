using GjejVend.Application.Common;
using GjejVend.Domain.Listings;
using GjejVend.Infrastructure.Listings;

namespace GjejVend.Application.Listings;

/// <summary>
/// Whether a lot can take one more car for a period. IsAvailable = open for the whole period and at least one
/// free spot; checkout shows "X free" from FreeCapacity.
/// </summary>
public sealed record AvailabilityResponse(
    Guid LocationId, DateTimeOffset StartsAt, DateTimeOffset EndsAt, bool IsOpen, int FreeCapacity, bool IsAvailable);

/// <summary>
/// The main service M1 offers M2 (Bookings): availability of a lot or a space for a period, straight from the
/// database functions, so it always matches what create_booking will accept.
/// </summary>
public interface IAvailabilityService
{
    /// <summary>
    /// Pre: ends &gt; starts; the lot exists and is published (the owner may also check a draft).
    /// Post: nothing changes; the answer reflects hours, overrides, offline count, spaces and live bookings now.
    /// </summary>
    Task<AvailabilityResponse> GetAsync(Guid locationId, DateTimeOffset startsAt, DateTimeOffset endsAt, CancellationToken ct = default);

    /// <summary>
    /// Pre: as above, and the space belongs to the lot. Post: true when the lot is open and the space
    /// has no live booking or closure in the period.
    /// </summary>
    Task<bool> IsSpaceFreeAsync(Guid locationId, Guid spaceId, DateTimeOffset startsAt, DateTimeOffset endsAt, CancellationToken ct = default);
}

public sealed class AvailabilityService(
    IAvailabilityRepository availability,
    IListingRepository listings,
    ISpaceRepository spaces,
    IListingOwnership ownership) : IAvailabilityService
{
    public async Task<AvailabilityResponse> GetAsync(
        Guid locationId, DateTimeOffset startsAt, DateTimeOffset endsAt, CancellationToken ct = default)
    {
        await RequireVisibleLotAsync(locationId, startsAt, endsAt, ct);

        var isOpen = await availability.IsOpenAsync(locationId, startsAt.UtcDateTime, endsAt.UtcDateTime, ct);
        var free = Math.Max(0, await availability.FreeCapacityAsync(locationId, startsAt.UtcDateTime, endsAt.UtcDateTime, ct));
        return new AvailabilityResponse(locationId, startsAt, endsAt, isOpen, free, isOpen && free > 0);
    }

    public async Task<bool> IsSpaceFreeAsync(
        Guid locationId, Guid spaceId, DateTimeOffset startsAt, DateTimeOffset endsAt, CancellationToken ct = default)
    {
        await RequireVisibleLotAsync(locationId, startsAt, endsAt, ct);
        var space = await spaces.FindAsync(locationId, spaceId, ct) ?? throw new NotFoundException("Space not found.");
        if (space.Status != SpaceStatus.Active)
            return false;

        return await availability.IsOpenAsync(locationId, startsAt.UtcDateTime, endsAt.UtcDateTime, ct)
               && await availability.IsSpaceFreeAsync(spaceId, startsAt.UtcDateTime, endsAt.UtcDateTime, ct);
    }

    private async Task RequireVisibleLotAsync(Guid locationId, DateTimeOffset startsAt, DateTimeOffset endsAt, CancellationToken ct)
    {
        if (endsAt <= startsAt)
            throw new BusinessRuleException("The stay must end after it starts.");

        var location = await listings.FindByIdAsync(locationId, ct) ?? throw new NotFoundException("Parking lot not found.");
        if (location.ListingStatus != ListingStatus.Published)
            await ownership.RequireOwnedLotAsync(locationId, ct);
    }
}
