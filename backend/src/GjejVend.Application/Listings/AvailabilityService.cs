using GjejVend.Application.Common;
using GjejVend.Domain.Listings;
using GjejVend.Infrastructure.Listings;

namespace GjejVend.Application.Listings;

public sealed record AvailabilityResponse(
    Guid LocationId, DateTimeOffset StartsAt, DateTimeOffset EndsAt, bool IsOpen, int FreeCapacity, bool IsAvailable);

public interface IAvailabilityService
{
    Task<AvailabilityResponse> GetAsync(Guid locationId, DateTimeOffset startsAt, DateTimeOffset endsAt, CancellationToken ct = default);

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
