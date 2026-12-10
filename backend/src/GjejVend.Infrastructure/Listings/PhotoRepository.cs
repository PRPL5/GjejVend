using GjejVend.Domain.Listings;
using GjejVend.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace GjejVend.Infrastructure.Listings;

public interface IPhotoRepository
{
    Task<IReadOnlyList<ParkingPhoto>> ListPhotosAsync(Guid locationId, CancellationToken ct = default);

    Task<ParkingPhoto?> FindPhotoAsync(Guid locationId, Guid photoId, CancellationToken ct = default);

    Task<bool> PhotoPathExistsAsync(string storagePath, CancellationToken ct = default);

    void AddPhoto(ParkingPhoto photo);

    void RemovePhoto(ParkingPhoto photo);

    Task SetPrimaryPhotoAsync(Guid locationId, Guid photoId, CancellationToken ct = default);

    Task SaveChangesAsync(CancellationToken ct = default);
}

public sealed class PhotoRepository(GjejVendDbContext db) : IPhotoRepository
{
    public async Task<IReadOnlyList<ParkingPhoto>> ListPhotosAsync(Guid locationId, CancellationToken ct = default) =>
        await db.Set<ParkingPhoto>().AsNoTracking()
            .Where(p => p.LocationId == locationId)
            .OrderBy(p => p.SortOrder).ThenBy(p => p.CreatedAt)
            .ToListAsync(ct);

    public Task<ParkingPhoto?> FindPhotoAsync(Guid locationId, Guid photoId, CancellationToken ct = default) =>
        db.Set<ParkingPhoto>().FirstOrDefaultAsync(p => p.Id == photoId && p.LocationId == locationId, ct);

    public Task<bool> PhotoPathExistsAsync(string storagePath, CancellationToken ct = default) =>
        db.Set<ParkingPhoto>().AnyAsync(p => p.StoragePath == storagePath, ct);

    public void AddPhoto(ParkingPhoto photo) => db.Add(photo);

    public void RemovePhoto(ParkingPhoto photo) => db.Remove(photo);

    public Task SetPrimaryPhotoAsync(Guid locationId, Guid photoId, CancellationToken ct = default) =>
        db.Database.CreateExecutionStrategy().ExecuteAsync(async () =>
        {
            await using var transaction = await db.Database.BeginTransactionAsync(ct);
            await db.Set<ParkingPhoto>()
                .Where(p => p.LocationId == locationId && p.IsPrimary && p.Id != photoId)
                .ExecuteUpdateAsync(s => s.SetProperty(p => p.IsPrimary, false), ct);
            await db.Set<ParkingPhoto>()
                .Where(p => p.LocationId == locationId && p.Id == photoId)
                .ExecuteUpdateAsync(s => s.SetProperty(p => p.IsPrimary, true), ct);
            await transaction.CommitAsync(ct);
        });

    public Task SaveChangesAsync(CancellationToken ct = default) => db.SaveChangesAsync(ct);
}
