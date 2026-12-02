using System.Globalization;
using GjejVend.Application.Common;
using GjejVend.Domain.Identity;
using GjejVend.Infrastructure.Listings;

namespace GjejVend.Application.Listings;

/// <summary>One entry of the amenities catalogue; Icon is a Lucide icon name for the frontend.</summary>
public sealed record AmenityResponse(string Code, string Name, string Icon);

/// <summary>What a lot offers. An empty VehicleTypes list means every vehicle type is welcome.</summary>
public sealed record LotFeaturesResponse(IReadOnlyList<string> Amenities, IReadOnlyList<VehicleType> VehicleTypes);

/// <summary>Amenities and accepted vehicle types of the owner's lots (M1).</summary>
public interface IFeatureService
{
    /// <summary>The seeded amenities catalogue, for owner forms and map filters.</summary>
    Task<IReadOnlyList<AmenityResponse>> ListAmenitiesAsync(CancellationToken ct = default);

    Task<LotFeaturesResponse> GetAsync(Guid locationId, CancellationToken ct = default);

    /// <summary>Pre: own lot, every code is in the catalogue. Post: the lot has exactly these amenities.</summary>
    Task<LotFeaturesResponse> SetAmenitiesAsync(Guid locationId, IReadOnlyList<string> codes, CancellationToken ct = default);

    /// <summary>
    /// Pre: own lot. Post: the lot accepts exactly these vehicle types, and search_parking filters on them
    /// (an empty list accepts every vehicle).
    /// </summary>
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
