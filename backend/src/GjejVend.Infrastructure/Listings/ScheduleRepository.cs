using GjejVend.Domain.Pricing;
using GjejVend.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace GjejVend.Infrastructure.Listings;

public sealed record DayHours(int Weekday, TimeOnly OpensAt, TimeOnly ClosesAt);

public interface IScheduleRepository
{
    Task<IReadOnlyList<OperatingHours>> GetHoursAsync(Guid locationId, CancellationToken ct = default);

    Task ReplaceHoursAsync(Guid locationId, IReadOnlyList<DayHours> days, CancellationToken ct = default);

    Task<PagedResult<AvailabilityOverride>> ListOverridesAsync(
        Guid locationId, DateTime endingAfter, PageRequest paging, CancellationToken ct = default);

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

    public Task<PagedResult<AvailabilityOverride>> ListOverridesAsync(
        Guid locationId, DateTime endingAfter, PageRequest paging, CancellationToken ct = default) =>
        db.Set<AvailabilityOverride>().AsNoTracking()
            .Where(o => o.LocationId == locationId && o.EndsAt > endingAfter)
            .OrderBy(o => o.StartsAt).ThenBy(o => o.Id)
            .ToPageAsync(paging, ct);

    public Task<AvailabilityOverride?> FindOverrideAsync(Guid locationId, Guid overrideId, CancellationToken ct = default) =>
        db.Set<AvailabilityOverride>().FirstOrDefaultAsync(o => o.Id == overrideId && o.LocationId == locationId, ct);

    public void AddOverride(AvailabilityOverride availabilityOverride) => db.Add(availabilityOverride);

    public void RemoveOverride(AvailabilityOverride availabilityOverride) => db.Remove(availabilityOverride);

    public Task SaveChangesAsync(CancellationToken ct = default) => db.SaveChangesAsync(ct);
}
