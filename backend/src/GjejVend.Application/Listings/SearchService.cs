using GjejVend.Application.Common;
using GjejVend.Domain.Identity;
using GjejVend.Infrastructure.Listings;

namespace GjejVend.Application.Listings;

/// <summary>Search around a point: GET api/search?lat&amp;lng&amp;radius&amp;from&amp;to&amp;vehicleType&amp;maxPrice&amp;limit.</summary>
public sealed record SearchQuery(
    double Lat,
    double Lng,
    double? Radius,
    DateTimeOffset? From,
    DateTimeOffset? To,
    VehicleType? VehicleType,
    decimal? MaxPrice,
    int? Limit);

/// <summary>Search inside the map the driver sees: GET api/search/area?minLat&amp;minLng&amp;maxLat&amp;maxLng&amp;â€¦</summary>
public sealed record AreaQuery(
    double MinLat,
    double MinLng,
    double MaxLat,
    double MaxLng,
    DateTimeOffset? From,
    DateTimeOffset? To,
    VehicleType? VehicleType,
    decimal? MaxPrice,
    int? Limit);

/// <summary>Geo search for drivers (M1), read only. Published lots only, nearest first.</summary>
public interface ISearchService
{
    /// <summary>
    /// Lots within a radius of a point. Pre: valid coordinates, 50 m &lt;= radius &lt;= 20 km, from and to
    /// given together with to &gt; from, price cap &gt; 0. Post: lots sorted by distance with rate, open state
    /// and free capacity (the last two only when a period is given).
    /// </summary>
    Task<IReadOnlyList<SearchHit>> SearchAsync(SearchQuery query, CancellationToken ct = default);

    /// <summary>Lots inside a map rectangle (for panning). Same filters; the box may be at most 40 km across.</summary>
    Task<IReadOnlyList<SearchHit>> SearchAreaAsync(AreaQuery query, CancellationToken ct = default);
}

public sealed class SearchService(ISearchRepository search) : ISearchService
{
    public const double DefaultRadiusMeters = 1500;
    public const double MinRadiusMeters = 50;
    public const double MaxRadiusMeters = 20_000;
    public const int DefaultLimit = 50;
    public const int MaxLimit = 200;

    public Task<IReadOnlyList<SearchHit>> SearchAsync(SearchQuery query, CancellationToken ct = default)
    {
        RequirePoint(query.Lat, query.Lng);
        var radius = query.Radius ?? DefaultRadiusMeters;
        if (radius is < MinRadiusMeters or > MaxRadiusMeters)
            throw new BusinessRuleException($"Radius must be between {MinRadiusMeters} and {MaxRadiusMeters} meters.");

        return search.SearchAsync(Criteria(query.Lat, query.Lng, radius, query.From, query.To, query.VehicleType, query.MaxPrice, query.Limit), ct);
    }

    public async Task<IReadOnlyList<SearchHit>> SearchAreaAsync(AreaQuery query, CancellationToken ct = default)
    {
        RequirePoint(query.MinLat, query.MinLng);
        RequirePoint(query.MaxLat, query.MaxLng);
        if (query.MinLat >= query.MaxLat || query.MinLng >= query.MaxLng)
            throw new BusinessRuleException("The south-west corner must be below and left of the north-east corner.");

        // search_parking works with a circle, so we ask for the circle around the box and keep what is inside it.
        // This reuses the same rate, open-state and capacity logic as the radius search.
        var centerLat = (query.MinLat + query.MaxLat) / 2;
        var centerLng = (query.MinLng + query.MaxLng) / 2;
        var radius = Math.Max(MinRadiusMeters, DistanceMeters(centerLat, centerLng, query.MaxLat, query.MaxLng));
        if (radius > MaxRadiusMeters)
            throw new BusinessRuleException("The map area is too large. Zoom in to search.");

        var hits = await search.SearchAsync(
            Criteria(centerLat, centerLng, radius, query.From, query.To, query.VehicleType, query.MaxPrice, query.Limit ?? MaxLimit), ct);

        return hits.Where(h =>
                (double)h.Latitude >= query.MinLat && (double)h.Latitude <= query.MaxLat &&
                (double)h.Longitude >= query.MinLng && (double)h.Longitude <= query.MaxLng)
            .ToList();
    }

    private static SearchCriteria Criteria(
        double lat, double lng, double radius, DateTimeOffset? from, DateTimeOffset? to,
        VehicleType? vehicleType, decimal? maxPrice, int? limit)
    {
        if (from.HasValue != to.HasValue)
            throw new BusinessRuleException("Give both 'from' and 'to', or neither.");
        if (from >= to)
            throw new BusinessRuleException("'to' must be after 'from'.");
        if (maxPrice <= 0)
            throw new BusinessRuleException("The price cap must be greater than 0.");
        var take = limit ?? DefaultLimit;
        if (take is < 1 or > MaxLimit)
            throw new BusinessRuleException($"Limit must be between 1 and {MaxLimit}.");

        return new SearchCriteria(lat, lng, radius, from?.UtcDateTime, to?.UtcDateTime, vehicleType, maxPrice, take);
    }

    private static void RequirePoint(double lat, double lng)
    {
        if (lat is < -90 or > 90 || lng is < -180 or > 180)
            throw new BusinessRuleException("Latitude must be between -90 and 90 and longitude between -180 and 180.");
    }

    /// <summary>Great-circle distance (haversine) in meters; close enough to PostGIS for sizing the search circle.</summary>
    public static double DistanceMeters(double lat1, double lng1, double lat2, double lng2)
    {
        const double earthRadius = 6_371_000;
        static double Rad(double deg) => deg * Math.PI / 180;
        var dLat = Rad(lat2 - lat1);
        var dLng = Rad(lng2 - lng1);
        var a = Math.Pow(Math.Sin(dLat / 2), 2) + Math.Cos(Rad(lat1)) * Math.Cos(Rad(lat2)) * Math.Pow(Math.Sin(dLng / 2), 2);
        return 2 * earthRadius * Math.Asin(Math.Sqrt(a));
    }
}
