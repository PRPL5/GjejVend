using System.Globalization;
using GjejVend.Application.Common;
using GjejVend.Domain.Identity;
using GjejVend.Infrastructure.Listings;

namespace GjejVend.Application.Listings;

public sealed record AmenityResponse(string Code, string Name, string Icon);

public sealed record LotFeaturesResponse(IReadOnlyList<string> Amenities, IReadOnlyList<VehicleType> VehicleTypes);

public interface IFeatureService
{
    Task<IReadOnlyList<AmenityResponse>> ListAmenitiesAsync(CancellationToken ct = default);

    Task<LotFeaturesResponse> GetAsync(Guid locationId, CancellationToken ct = default);

    Task<LotFeaturesResponse> SetAmenitiesAsync(Guid locationId, IReadOnlyList<string> codes, CancellationToken ct = default);

    Task<LotFeaturesResponse> SetVehicleTypesAsync(Guid locationId, IReadOnlyList<VehicleType> types, CancellationToken ct = default);
}

public sealed class FeatureService(IFeatureRepository features, IListingOwnership ownership) : IFeatureService
{
    public async Task<IReadOnlyList<AmenityResponse>> ListAmenitiesAsync(CancellationToken ct = default) =>
        (await features.ListAmenitiesAsync(ct)).Select(a => new AmenityResponse(a.Code, a.Name, a.Icon)).ToList();

    public async Task<LotFeaturesResponse> GetAsync(Guid locationId, CancellationToken ct = default)
    {
        await ownership.RequireOwnedLotAsync(locationId, ct);
        return await ReadAsync(locationId, ct);
    }

    public async Task<LotFeaturesResponse> SetAmenitiesAsync(Guid locationId, IReadOnlyList<string> codes, CancellationToken ct = default)
    {
        await ownership.RequireOwnedLotAsync(locationId, ct);
        var wanted = codes.Select(c => c.Trim().ToLower(CultureInfo.InvariantCulture)).Distinct().ToList();
        var known = (await features.ListAmenitiesAsync(ct)).Select(a => a.Code).ToHashSet();
        var unknown = wanted.Where(c => !known.Contains(c)).ToList();
        if (unknown.Count > 0)
            throw new BusinessRuleException($"Unknown amenities: {string.Join(", ", unknown)}.");

        await features.ReplaceAmenitiesAsync(locationId, wanted, ct);
        await features.SaveChangesAsync(ct);
        return await ReadAsync(locationId, ct);
    }

    public async Task<LotFeaturesResponse> SetVehicleTypesAsync(Guid locationId, IReadOnlyList<VehicleType> types, CancellationToken ct = default)
    {
        await ownership.RequireOwnedLotAsync(locationId, ct);
        if (types.Any(t => !Enum.IsDefined(t)))
            throw new BusinessRuleException("Unknown vehicle type.");

        await features.ReplaceVehicleTypesAsync(locationId, types.Distinct().ToList(), ct);
        await features.SaveChangesAsync(ct);
        return await ReadAsync(locationId, ct);
    }

    private async Task<LotFeaturesResponse> ReadAsync(Guid locationId, CancellationToken ct) =>
        new(await features.GetAmenityCodesAsync(locationId, ct), await features.GetVehicleTypesAsync(locationId, ct));
}
