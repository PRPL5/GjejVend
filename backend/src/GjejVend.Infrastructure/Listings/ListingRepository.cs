using GjejVend.Domain.Bookings;
using GjejVend.Domain.Listings;
using GjejVend.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace GjejVend.Infrastructure.Listings;

public interface IListingRepository
{
    Task<ParkingLocation?> FindByIdAsync(Guid id, CancellationToken ct = default);

    Task<PagedResult<ParkingLocation>> ListByProviderAsync(Guid providerId, PageRequest paging, CancellationToken ct = default);

    Task<bool> SlugExistsAsync(string slug, CancellationToken ct = default);

    Task<bool> HasOpenBookingsAsync(Guid locationId, DateTime now, CancellationToken ct = default);

    void Add(ParkingLocation location);

    Task SaveChangesAsync(CancellationToken ct = default);
}

public sealed class ListingRepository(GjejVendDbContext db) : IListingRepository
{
    public Task<ParkingLocation?> FindByIdAsync(Guid id, CancellationToken ct = default) =>
        db.Set<ParkingLocation>().FirstOrDefaultAsync(l => l.Id == id && l.DeletedAt == null, ct);

    public Task<PagedResult<ParkingLocation>> ListByProviderAsync(Guid providerId, PageRequest paging, CancellationToken ct = default) =>
        db.Set<ParkingLocation>().AsNoTracking()
            .Where(l => l.ProviderId == providerId && l.DeletedAt == null)
            .OrderByDescending(l => l.CreatedAt).ThenBy(l => l.Id)
            .ToPageAsync(paging, ct);

    public Task<bool> SlugExistsAsync(string slug, CancellationToken ct = default) =>
        db.Set<ParkingLocation>().AnyAsync(l => l.Slug == slug, ct);

    public Task<bool> HasOpenBookingsAsync(Guid locationId, DateTime now, CancellationToken ct = default) =>
        db.Set<Booking>().AnyAsync(b => b.LocationId == locationId && b.EndsAt > now
            && (b.Status == BookingStatus.Confirmed || b.Status == BookingStatus.Active
                || (b.Status == BookingStatus.Pending && b.ExpiresAt > now)), ct);

    public void Add(ParkingLocation location) => db.Add(location);

    public Task SaveChangesAsync(CancellationToken ct = default) => db.SaveChangesAsync(ct);
}
