using GjejVend.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace GjejVend.Infrastructure.Listings;

/// <summary>
/// Read access to the availability functions of the database. Availability is never stored: the functions
/// work it out from opening hours, overrides, offline_occupied, spaces and live bookings every time.
/// </summary>
public interface IAvailabilityRepository
{
    /// <summary>location_is_open: the lot is open for the whole period (weekly hours + extra hours − closures).</summary>
    Task<bool> IsOpenAsync(Guid locationId, DateTime startsAt, DateTime endsAt, CancellationToken ct = default);

    /// <summary>location_free_capacity: spots still free over the whole period (the busiest moment counts).</summary>
    Task<int> FreeCapacityAsync(Guid locationId, DateTime startsAt, DateTime endsAt, CancellationToken ct = default);

    /// <summary>space_is_free: no live booking and no closure on this space during the period.</summary>
    Task<bool> IsSpaceFreeAsync(Guid spaceId, DateTime startsAt, DateTime endsAt, CancellationToken ct = default);
}

public sealed class AvailabilityRepository(GjejVendDbContext db) : IAvailabilityRepository
{
    public Task<bool> IsOpenAsync(Guid locationId, DateTime startsAt, DateTime endsAt, CancellationToken ct = default) =>
        DatabaseErrors.GuardAsync(() => db.Database
            .SqlQuery<bool>($"""SELECT public.location_is_open({locationId}, {startsAt}, {endsAt}) AS "Value" """)
            .SingleAsync(ct));

    public Task<int> FreeCapacityAsync(Guid locationId, DateTime startsAt, DateTime endsAt, CancellationToken ct = default) =>
        DatabaseErrors.GuardAsync(() => db.Database
            .SqlQuery<int>($"""SELECT public.location_free_capacity({locationId}, {startsAt}, {endsAt}) AS "Value" """)
            .SingleAsync(ct));

    public Task<bool> IsSpaceFreeAsync(Guid spaceId, DateTime startsAt, DateTime endsAt, CancellationToken ct = default) =>
        DatabaseErrors.GuardAsync(() => db.Database
            .SqlQuery<bool>($"""SELECT public.space_is_free({spaceId}, {startsAt}, {endsAt}) AS "Value" """)
            .SingleAsync(ct));
}
