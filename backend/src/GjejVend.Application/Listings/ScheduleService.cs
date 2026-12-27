using GjejVend.Application.Common;
using GjejVend.Domain.Listings;
using GjejVend.Domain.Pricing;
using GjejVend.Infrastructure.Listings;
using GjejVend.Infrastructure.Persistence;
using System.Text.Json.Serialization;

namespace GjejVend.Application.Listings;

public sealed record DayHoursDto(
    int Weekday,
    [property: JsonConverter(typeof(ClockTimeJsonConverter))] TimeOnly OpensAt,
    [property: JsonConverter(typeof(ClockTimeJsonConverter))] TimeOnly ClosesAt);

public sealed record OverrideRequest(DateTimeOffset StartsAt, DateTimeOffset EndsAt, OverrideKind Kind, int? Capacity, string? Reason);

public sealed record OverrideResponse(
    Guid Id, DateTime StartsAt, DateTime EndsAt, OverrideKind Kind, int? Capacity, string? Reason, DateTime CreatedAt);

public interface IScheduleService
{
    Task<IReadOnlyList<DayHoursDto>> GetHoursAsync(Guid locationId, CancellationToken ct = default);

    Task<IReadOnlyList<DayHoursDto>> SetHoursAsync(Guid locationId, IReadOnlyList<DayHoursDto> days, CancellationToken ct = default);

    Task<PagedResult<OverrideResponse>> ListOverridesAsync(Guid locationId, PageRequest paging, CancellationToken ct = default);

    Task<OverrideResponse> AddOverrideAsync(Guid locationId, OverrideRequest request, CancellationToken ct = default);

    Task DeleteOverrideAsync(Guid locationId, Guid overrideId, CancellationToken ct = default);
}

public sealed class ScheduleService(
    IScheduleRepository schedule,
    IListingRepository listings,
    IListingOwnership ownership,
    AccessGuard access,
    TimeProvider clock) : IScheduleService
{
    public async Task<IReadOnlyList<DayHoursDto>> GetHoursAsync(Guid locationId, CancellationToken ct = default)
    {
        var location = await listings.FindByIdAsync(locationId, ct) ?? throw new NotFoundException("Parking lot not found.");
        if (location.ListingStatus != ListingStatus.Published)
            await ownership.RequireOwnedLotAsync(locationId, ct);
        return (await schedule.GetHoursAsync(locationId, ct)).Select(ToDto).ToList();
    }

    public async Task<IReadOnlyList<DayHoursDto>> SetHoursAsync(
        Guid locationId, IReadOnlyList<DayHoursDto> days, CancellationToken ct = default)
    {
        await ownership.RequireOwnedLotAsync(locationId, ct);

        if (days.Any(d => d.Weekday is < 1 or > 7))
            throw new BusinessRuleException("Weekdays go from 1 (Monday) to 7 (Sunday).");
        if (days.Select(d => d.Weekday).Distinct().Count() != days.Count)
            throw new BusinessRuleException("Each weekday can appear only once.");

        await schedule.ReplaceHoursAsync(locationId, days.Select(d => new DayHours(d.Weekday, d.OpensAt, d.ClosesAt)).ToList(), ct);
        await schedule.SaveChangesAsync(ct);
        return days.OrderBy(d => d.Weekday).ToList();
    }

    public async Task<PagedResult<OverrideResponse>> ListOverridesAsync(Guid locationId, PageRequest paging, CancellationToken ct = default)
    {
        await ownership.RequireOwnedLotAsync(locationId, ct);
        var now = clock.GetUtcNow().UtcDateTime;
        return (await schedule.ListOverridesAsync(locationId, now, paging, ct)).Map(ToResponse);
    }

    public async Task<OverrideResponse> AddOverrideAsync(Guid locationId, OverrideRequest request, CancellationToken ct = default)
    {
        var location = await ownership.RequireOwnedLotAsync(locationId, ct);
        var startsAt = request.StartsAt.UtcDateTime;
        var endsAt = request.EndsAt.UtcDateTime;

        if (endsAt <= startsAt)
            throw new BusinessRuleException("The exception must end after it starts.");
        if (endsAt <= clock.GetUtcNow().UtcDateTime)
            throw new BusinessRuleException("The exception is already over.");

        if (request.Kind == OverrideKind.ReducedCapacity)
        {
            if (request.Capacity is not { } capacity || capacity < 0 || capacity >= location.TotalCapacity)
                throw new BusinessRuleException($"Reduced capacity must be between 0 and {location.TotalCapacity - 1} spots.");
        }
        else if (request.Capacity is not null)
        {
            throw new BusinessRuleException("Only a reduced-capacity exception has a capacity.");
        }

        var availabilityOverride = new AvailabilityOverride
        {
            LocationId = locationId,
            StartsAt = startsAt,
            EndsAt = endsAt,
            Kind = request.Kind,
            Capacity = request.Capacity,
            Reason = string.IsNullOrWhiteSpace(request.Reason) ? null : request.Reason.Trim(),
            CreatedBy = access.RequireUser(),
        };
        schedule.AddOverride(availabilityOverride);
        await schedule.SaveChangesAsync(ct);
        return ToResponse(availabilityOverride);
    }

    public async Task DeleteOverrideAsync(Guid locationId, Guid overrideId, CancellationToken ct = default)
    {
        await ownership.RequireOwnedLotAsync(locationId, ct);
        var availabilityOverride = await schedule.FindOverrideAsync(locationId, overrideId, ct)
            ?? throw new NotFoundException("Exception not found on this lot.");
        schedule.RemoveOverride(availabilityOverride);
        await schedule.SaveChangesAsync(ct);
    }

    private static DayHoursDto ToDto(OperatingHours h) => new(h.Weekday, h.OpensAt, h.ClosesAt);

    private static OverrideResponse ToResponse(AvailabilityOverride o) =>
        new(o.Id, o.StartsAt, o.EndsAt, o.Kind, o.Capacity, o.Reason, o.CreatedAt);
}
