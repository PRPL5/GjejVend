using GjejVend.Domain.Bookings;
using GjejVend.Domain.Engagement;
using GjejVend.Domain.Identity;
using GjejVend.Domain.Listings;
using GjejVend.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace GjejVend.Infrastructure.Identity;

public interface IProfileRepository
{
    Task<Profile?> FindProfileAsync(Guid userId, CancellationToken ct = default);

    Task<IReadOnlyList<Vehicle>> ListVehiclesAsync(Guid userId, CancellationToken ct = default);

    Task<PagedResult<Vehicle>> PageVehiclesAsync(Guid userId, PageRequest paging, CancellationToken ct = default);

    Task<Vehicle?> FindVehicleAsync(Guid userId, Guid vehicleId, CancellationToken ct = default);

    Task<bool> PlateTakenAsync(Guid userId, string plate, Guid? exceptVehicleId, CancellationToken ct = default);

    void AddVehicle(Vehicle vehicle);

    void RemoveVehicle(Vehicle vehicle);

    Task SetDefaultVehicleAsync(Guid userId, Guid vehicleId, CancellationToken ct = default);

    Task SaveChangesAsync(CancellationToken ct = default);

    Task<AccountStatus?> GetStatusAsync(Guid userId, CancellationToken ct = default);

    Task<bool> HasOpenBookingsAsync(Guid userId, DateTime now, CancellationToken ct = default);

    Task<bool> HasLotsAsync(Guid userId, CancellationToken ct = default);

    Task DeleteAccountAsync(Profile profile, CancellationToken ct = default);
}

public sealed class ProfileRepository(GjejVendDbContext db) : IProfileRepository
{
    public Task<Profile?> FindProfileAsync(Guid userId, CancellationToken ct = default) =>
        db.Set<Profile>().FirstOrDefaultAsync(p => p.Id == userId && p.DeletedAt == null, ct);

    public async Task<IReadOnlyList<Vehicle>> ListVehiclesAsync(Guid userId, CancellationToken ct = default) =>
        await VehiclesOf(userId).ToListAsync(ct);

    public Task<PagedResult<Vehicle>> PageVehiclesAsync(Guid userId, PageRequest paging, CancellationToken ct = default) =>
        VehiclesOf(userId).ToPageAsync(paging, ct);

    private IOrderedQueryable<Vehicle> VehiclesOf(Guid userId) =>
        db.Set<Vehicle>().AsNoTracking()
            .Where(v => v.UserId == userId)
            .OrderByDescending(v => v.IsDefault).ThenBy(v => v.CreatedAt).ThenBy(v => v.Id);

    public Task<Vehicle?> FindVehicleAsync(Guid userId, Guid vehicleId, CancellationToken ct = default) =>
        db.Set<Vehicle>().FirstOrDefaultAsync(v => v.Id == vehicleId && v.UserId == userId, ct);

    public Task<bool> PlateTakenAsync(Guid userId, string plate, Guid? exceptVehicleId, CancellationToken ct = default) =>
        db.Set<Vehicle>().AnyAsync(v => v.UserId == userId && v.Plate == plate && v.Id != exceptVehicleId, ct);

    public void AddVehicle(Vehicle vehicle) => db.Add(vehicle);

    public void RemoveVehicle(Vehicle vehicle) => db.Remove(vehicle);

    public Task SetDefaultVehicleAsync(Guid userId, Guid vehicleId, CancellationToken ct = default) =>
        db.Database.CreateExecutionStrategy().ExecuteAsync(async () =>
        {
            await using var transaction = await db.Database.BeginTransactionAsync(ct);
            await db.Set<Vehicle>()
                .Where(v => v.UserId == userId && v.IsDefault && v.Id != vehicleId)
                .ExecuteUpdateAsync(s => s.SetProperty(v => v.IsDefault, false), ct);
            await db.Set<Vehicle>()
                .Where(v => v.UserId == userId && v.Id == vehicleId)
                .ExecuteUpdateAsync(s => s.SetProperty(v => v.IsDefault, true), ct);
            await transaction.CommitAsync(ct);
        });

    public Task SaveChangesAsync(CancellationToken ct = default) => db.SaveChangesAsync(ct);

    public async Task<AccountStatus?> GetStatusAsync(Guid userId, CancellationToken ct = default) =>
        await db.Set<Profile>().AsNoTracking()
            .Where(p => p.Id == userId)
            .Select(p => (AccountStatus?)p.Status)
            .FirstOrDefaultAsync(ct);

    public Task<bool> HasOpenBookingsAsync(Guid userId, DateTime now, CancellationToken ct = default) =>
        db.Set<Booking>().AnyAsync(b => b.CustomerId == userId
            && (b.Status == BookingStatus.Pending || b.Status == BookingStatus.Confirmed || b.Status == BookingStatus.Active)
            && b.EndsAt > now, ct);

    public Task<bool> HasLotsAsync(Guid userId, CancellationToken ct = default) =>
        db.Set<ParkingLocation>().AnyAsync(l => l.DeletedAt == null
            && db.Set<ParkingProvider>().Any(p => p.Id == l.ProviderId && p.OwnerId == userId), ct);

    public Task DeleteAccountAsync(Profile profile, CancellationToken ct = default) =>
        db.Database.CreateExecutionStrategy().ExecuteAsync(async () =>
        {
            await using var transaction = await db.Database.BeginTransactionAsync(ct);
            await db.Set<Vehicle>().Where(v => v.UserId == profile.Id).ExecuteDeleteAsync(ct);
            await db.Set<FavoriteLocation>().Where(f => f.UserId == profile.Id).ExecuteDeleteAsync(ct);
            await db.Set<Notification>().Where(n => n.UserId == profile.Id).ExecuteDeleteAsync(ct);
            await db.SaveChangesAsync(ct);
            await transaction.CommitAsync(ct);
        });
}
