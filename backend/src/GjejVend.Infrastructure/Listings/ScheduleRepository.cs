using GjejVend.Domain.Pricing;
using GjejVend.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace GjejVend.Infrastructure.Listings;

/// <summary>A lot's weekly opening hours for one ISO weekday (1 = Monday ... 7 = Sunday).</summary>
public sealed record DayHours(int Weekday, TimeOnly OpensAt, TimeOnly ClosesAt);

/// <summary>Data access for parking_operating_hours and availability_overrides.</summary>
public interface IScheduleRepository
{
    /// <summary>The weekly hours of a lot, Monday first. A weekday without a row is closed.</summary>
    Task<IReadOnlyList<OperatingHours>> GetHoursAsync(Guid locationId, CancellationToken ct = default);

    /// <summary>
    /// Makes the stored week match <paramref name="days"/>: changed days are updated in place, missing days
    /// are removed and new days are added, so the unique (location, weekday) index is never hit twice.
    /// </summary>
    Task ReplaceHoursAsync(Guid locationId, IReadOnlyList<DayHours> days, CancellationToken ct = default);

    /// <summary>Exceptions of a lot that end after <paramref name="endingAfter"/>, soonest first.</summary>
    Task<IReadOnlyList<AvailabilityOverride>> ListOverridesAsync(Guid locationId, DateTime endingAfter, CancellationToken ct = default);

    /// <summary>One exception of the given lot, or null.</summary>
    Task<AvailabilityOverride?> FindOverrideAsync(Guid locationId, Guid overrideId, CancellationToken ct = default);

    void AddOverride(AvailabilityOverride availabilityOverride);

    void RemoveOverride(AvailabilityOverride availabilityOverride);

    Task SaveChangesAsync(CancellationToken ct = default);
}

public sealed class ScheduleRepository(GjejVendDbContext db) : IScheduleRepository
{
    public async Task<IReadOnlyList<OperatingHours>> GetHoursAsync(Guid locationId, CancellationToken ct = default) =>
        await db.Set<OperatingHours>().AsNoTracking()
            .Where(h => h.LocationId == locationId)
            .OrderBy(h => h.Weekday)
            .ToListAsync(ct);

    public async Task ReplaceHoursAsync(Guid locationId, IReadOnlyList<DayHours> days, CancellationToken ct = default)
    {
        var existing = await db.Set<OperatingHours>().Where(h => h.LocationId == locationId).ToListAsync(ct);

        foreach (var row in existing)
        {
            var day = days.FirstOrDefault(d => d.Weekday == row.Weekday);
            if (day is null)
            {
                db.Remove(row);
                continue;
            }
            row.OpensAt = day.OpensAt;
            row.ClosesAt = day.ClosesAt;
        }

        foreach (var day in days.Where(d => existing.All(row => row.Weekday != d.Weekday)))
        {
            db.Add(new OperatingHours { LocationId = locationId, Weekday = day.Weekday, OpensAt = day.OpensAt, ClosesAt = day.ClosesAt });
        }
    }

    public async Task<IReadOnlyList<AvailabilityOverride>> ListOverridesAsync(
        Guid locationId, DateTime endingAfter, CancellationToken ct = default) =>
        await db.Set<AvailabilityOverride>().AsNoTracking()
            .Where(o => o.LocationId == locationId && o.EndsAt > endingAfter)
            .OrderBy(o => o.StartsAt)
            .ToListAsync(ct);

    public Task<AvailabilityOverride?> FindOverrideAsync(Guid locationId, Guid overrideId, CancellationToken ct = default) =>
        db.Set<AvailabilityOverride>().FirstOrDefaultAsync(o => o.Id == overrideId && o.LocationId == locationId, ct);

    public void AddOverride(AvailabilityOverride availabilityOverride) => db.Add(availabilityOverride);

    public void RemoveOverride(AvailabilityOverride availabilityOverride) => db.Remove(availabilityOverride);

    public Task SaveChangesAsync(CancellationToken ct = default) => db.SaveChangesAsync(ct);
}
