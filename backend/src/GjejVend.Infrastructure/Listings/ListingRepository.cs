using GjejVend.Domain.Listings;
using GjejVend.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace GjejVend.Infrastructure.Listings;

public interface IListingRepository
{
    Task<ParkingLocation?> FindByIdAsync(Guid id, CancellationToken ct = default);

    Task<IReadOnlyList<ParkingLocation>> ListByProviderAsync(Guid providerId, CancellationToken ct = default);

    Task<bool> SlugExistsAsync(string slug, CancellationToken ct = default);

    void Add(ParkingLocation location);

    Task SaveChangesAsync(CancellationToken ct = default);
}

public sealed class ListingRepository(GjejVendDbContext db) : IListingRepository
{
    public Task<ParkingLocation?> FindByIdAsync(Guid id, CancellationToken ct = default) =>
        db.Set<ParkingLocation>().FirstOrDefaultAsync(l => l.Id == id && l.DeletedAt == null, ct);

    public async Task<IReadOnlyList<ParkingLocation>> ListByProviderAsync(Guid providerId, CancellationToken ct = default) =>
        await db.Set<ParkingLocation>().AsNoTracking()
            .Where(l => l.ProviderId == providerId && l.DeletedAt == null)
            .OrderByDescending(l => l.CreatedAt)
            .ToListAsync(ct);

    public Task<bool> SlugExistsAsync(string slug, CancellationToken ct = default) =>
        db.Set<ParkingLocation>().AnyAsync(l => l.Slug == slug, ct);

    public void Add(ParkingLocation location) => db.Add(location);

    public Task SaveChangesAsync(CancellationToken ct = default) => db.SaveChangesAsync(ct);
}
