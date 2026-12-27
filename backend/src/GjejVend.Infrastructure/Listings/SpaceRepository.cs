using GjejVend.Domain.Bookings;
using GjejVend.Domain.Listings;
using GjejVend.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace GjejVend.Infrastructure.Listings;

public interface ISpaceRepository
{
    Task<PagedResult<ParkingSpace>> ListAsync(Guid locationId, PageRequest paging, CancellationToken ct = default);

    Task<ParkingSpace?> FindAsync(Guid locationId, Guid spaceId, CancellationToken ct = default);

    Task<bool> LabelTakenAsync(Guid locationId, string label, Guid? exceptSpaceId, CancellationToken ct = default);

    Task<bool> HasOpenBookingsAsync(Guid spaceId, DateTime now, CancellationToken ct = default);

    void Add(ParkingSpace space);

    Task SaveChangesAsync(CancellationToken ct = default);
}

public sealed class SpaceRepository(GjejVendDbContext db) : ISpaceRepository
{
    public Task<PagedResult<ParkingSpace>> ListAsync(Guid locationId, PageRequest paging, CancellationToken ct = default) =>
        db.Set<ParkingSpace>().AsNoTracking()
            .Where(s => s.LocationId == locationId && s.DeletedAt == null)
            .OrderBy(s => s.Label).ThenBy(s => s.Id)
            .ToPageAsync(paging, ct);

    public Task<ParkingSpace?> FindAsync(Guid locationId, Guid spaceId, CancellationToken ct = default) =>
        db.Set<ParkingSpace>().FirstOrDefaultAsync(s => s.Id == spaceId && s.LocationId == locationId && s.DeletedAt == null, ct);

    public Task<bool> LabelTakenAsync(Guid locationId, string label, Guid? exceptSpaceId, CancellationToken ct = default) =>
        db.Set<ParkingSpace>().AnyAsync(s =>
            s.LocationId == locationId && s.Label == label && s.DeletedAt == null && s.Id != exceptSpaceId, ct);

    public Task<bool> HasOpenBookingsAsync(Guid spaceId, DateTime now, CancellationToken ct = default) =>
        db.Set<Booking>().AnyAsync(b => b.SpaceId == spaceId && b.EndsAt > now
            && (b.Status == BookingStatus.Confirmed || b.Status == BookingStatus.Active
                || (b.Status == BookingStatus.Pending && b.ExpiresAt > now)), ct);

    public void Add(ParkingSpace space) => db.Add(space);

    public Task SaveChangesAsync(CancellationToken ct = default) => db.SaveChangesAsync(ct);
}
