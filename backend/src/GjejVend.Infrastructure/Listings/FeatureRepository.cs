using GjejVend.Domain.Identity;
using GjejVend.Domain.Listings;
using GjejVend.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace GjejVend.Infrastructure.Listings;

/// <summary>
/// Data access for what a lot offers: amenities (from the seeded amenities catalogue, via parking_location_amenities)
/// and accepted vehicle types (parking_location_vehicle_types). No vehicle type rows means every vehicle is accepted.
/// </summary>
public interface IFeatureRepository
{
    /// <summary>The seeded amenities catalogue (cctv, guarded, covered, …), by name.</summary>
    Task<IReadOnlyList<Amenity>> ListAmenitiesAsync(CancellationToken ct = default);

    Task<IReadOnlyList<string>> GetAmenityCodesAsync(Guid locationId, CancellationToken ct = default);

    Task<IReadOnlyList<VehicleType>> GetVehicleTypesAsync(Guid locationId, CancellationToken ct = default);

    /// <summary>Makes the lot's amenities exactly <paramref name="codes"/>: missing ones are removed, new ones added.</summary>
    Task ReplaceAmenitiesAsync(Guid locationId, IReadOnlyCollection<string> codes, CancellationToken ct = default);

    /// <summary>Makes the lot's accepted vehicle types exactly <paramref name="types"/>.</summary>
    Task ReplaceVehicleTypesAsync(Guid locationId, IReadOnlyCollection<VehicleType> types, CancellationToken ct = default);

    Task SaveChangesAsync(CancellationToken ct = default);
}

public sealed class FeatureRepository(GjejVendDbContext db) : IFeatureRepository
{
    public async Task<IReadOnlyList<Amenity>> ListAmenitiesAsync(CancellationToken ct = default) =>
        await db.Set<Amenity>().AsNoTracking().OrderBy(a => a.Name).ToListAsync(ct);

    public async Task<IReadOnlyList<string>> GetAmenityCodesAsync(Guid locationId, CancellationToken ct = default) =>
        await db.Set<ParkingLocationAmenity>().AsNoTracking()
            .Where(a => a.LocationId == locationId)
            .OrderBy(a => a.AmenityCode)
            .Select(a => a.AmenityCode)
            .ToListAsync(ct);

    public async Task<IReadOnlyList<VehicleType>> GetVehicleTypesAsync(Guid locationId, CancellationToken ct = default) =>
        await db.Set<ParkingLocationVehicleType>().AsNoTracking()
            .Where(v => v.LocationId == locationId)
            .OrderBy(v => v.VehicleType)
            .Select(v => v.VehicleType)
            .ToListAsync(ct);

    public async Task ReplaceAmenitiesAsync(Guid locationId, IReadOnlyCollection<string> codes, CancellationToken ct = default)
    {
        var existing = await db.Set<ParkingLocationAmenity>().Where(a => a.LocationId == locationId).ToListAsync(ct);
        db.RemoveRange(existing.Where(a => !codes.Contains(a.AmenityCode)));
        foreach (var code in codes.Where(c => existing.All(a => a.AmenityCode != c)))
            db.Add(new ParkingLocationAmenity { LocationId = locationId, AmenityCode = code });
    }

    public async Task ReplaceVehicleTypesAsync(Guid locationId, IReadOnlyCollection<VehicleType> types, CancellationToken ct = default)
    {
        var existing = await db.Set<ParkingLocationVehicleType>().Where(v => v.LocationId == locationId).ToListAsync(ct);
        db.RemoveRange(existing.Where(v => !types.Contains(v.VehicleType)));
        foreach (var type in types.Where(t => existing.All(v => v.VehicleType != t)))
            db.Add(new ParkingLocationVehicleType { LocationId = locationId, VehicleType = type });
    }

    public Task SaveChangesAsync(CancellationToken ct = default) => db.SaveChangesAsync(ct);
}
