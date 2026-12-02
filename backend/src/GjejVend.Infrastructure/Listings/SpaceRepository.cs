using GjejVend.Domain.Listings;
using GjejVend.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace GjejVend.Infrastructure.Listings;

/// <summary>Data access for parking_spaces (only used by lots sold per space). Removed spaces are soft deleted.</summary>
public interface ISpaceRepository
{
    /// <summary>The spaces of a lot that are not deleted, by label.</summary>
    Task<IReadOnlyList<ParkingSpace>> ListAsync(Guid locationId, CancellationToken ct = default);

    /// <summary>One space of the given lot that is not deleted, or null.</summary>
    Task<ParkingSpace?> FindAsync(Guid locationId, Guid spaceId, CancellationToken ct = default);

    /// <summary>
    /// True when another live space of the lot already has this label. The unique index only covers
    /// rows with deleted_at IS NULL, so a deleted space's label may be used again.
    /// </summary>
    Task<bool> LabelTakenAsync(Guid locationId, string label, Guid? exceptSpaceId, CancellationToken ct = default);

    void Add(ParkingSpace space);

    Task SaveChangesAsync(CancellationToken ct = default);
}

public sealed class SpaceRepository(GjejVendDbContext db) : ISpaceRepository
{
    public async Task<IReadOnlyList<ParkingSpace>> ListAsync(Guid locationId, CancellationToken ct = default) =>
        await db.Set<ParkingSpace>().AsNoTracking()
            .Where(s => s.LocationId == locationId && s.DeletedAt == null)
            .OrderBy(s => s.Label)
            .ToListAsync(ct);

    public Task<ParkingSpace?> FindAsync(Guid locationId, Guid spaceId, CancellationToken ct = default) =>
        db.Set<ParkingSpace>().FirstOrDefaultAsync(s => s.Id == spaceId && s.LocationId == locationId && s.DeletedAt == null, ct);

    public Task<bool> LabelTakenAsync(Guid locationId, string label, Guid? exceptSpaceId, CancellationToken ct = default) =>
        db.Set<ParkingSpace>().AnyAsync(s =>
            s.LocationId == locationId && s.Label == label && s.DeletedAt == null && s.Id != exceptSpaceId, ct);

    public void Add(ParkingSpace space) => db.Add(space);

    public Task SaveChangesAsync(CancellationToken ct = default) => db.SaveChangesAsync(ct);
}
