using GjejVend.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace GjejVend.Infrastructure.Listings;

public interface IAvailabilityRepository
{
    Task<bool> IsOpenAsync(Guid locationId, DateTime startsAt, DateTime endsAt, CancellationToken ct = default);

    Task<int> FreeCapacityAsync(Guid locationId, DateTime startsAt, DateTime endsAt, CancellationToken ct = default);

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
