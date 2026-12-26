using GjejVend.Application.Common;
using GjejVend.Domain.Identity;
using GjejVend.Infrastructure.Listings;

namespace GjejVend.Application.Listings;

public sealed record SearchQuery(
    double Lat,
    double Lng,
    double? Radius,
    DateTimeOffset? From,
    DateTimeOffset? To,
    VehicleType? VehicleType,
    decimal? MaxPrice,
    int? Limit);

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

public interface ISearchService
{
    Task<IReadOnlyList<SearchHit>> SearchAsync(SearchQuery query, CancellationToken ct = default);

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
        if (to - from > StayPeriod.Max)
            throw new BusinessRuleException($"The search period can be at most {StayPeriod.Max.Days} days.");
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
