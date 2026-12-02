using GjejVend.Domain.Identity;
using GjejVend.Domain.Listings;
using GjejVend.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace GjejVend.Infrastructure.Listings;

/// <summary>What the driver asks for. Period, vehicle type and price cap are optional filters.</summary>
public sealed record SearchCriteria(
    double Latitude,
    double Longitude,
    double RadiusMeters,
    DateTime? StartsAt,
    DateTime? EndsAt,
    VehicleType? VehicleType,
    decimal? MaxHourlyRate,
    int Limit);

/// <summary>
/// One published lot near the driver, as search_parking returns it. IsOpen and FreeCapacity are
/// only known when a period was given; HourlyRate is null when the lot has no rate yet.
/// </summary>
public sealed record SearchHit(
    Guid LocationId,
    string Name,
    string Slug,
    string AddressLine,
    string? Neighbourhood,
    decimal Latitude,
    decimal Longitude,
    double DistanceMeters,
    ParkingType ParkingType,
    InventoryMode InventoryMode,
    decimal? HourlyRate,
    decimal? DailyRate,
    string? Currency,
    bool? IsOpen,
    int? FreeCapacity,
    decimal? RatingAverage,
    int RatingCount);

/// <summary>Read access to the search_parking database function (published lots only, nearest first).</summary>
public interface ISearchRepository
{
    Task<IReadOnlyList<SearchHit>> SearchAsync(SearchCriteria criteria, CancellationToken ct = default);
}

public sealed class SearchRepository(GjejVendDbContext db) : ISearchRepository
{
    public async Task<IReadOnlyList<SearchHit>> SearchAsync(SearchCriteria criteria, CancellationToken ct = default)
    {
        var vehicleType = criteria.VehicleType is { } v ? SnakeCase.From(v.ToString()) : null;

        var rows = await DatabaseErrors.GuardAsync(() => db.Database
            .SqlQuery<Row>($"""
                SELECT location_id AS "LocationId", name AS "Name", slug AS "Slug", address_line AS "AddressLine",
                       neighbourhood AS "Neighbourhood", latitude AS "Latitude", longitude AS "Longitude",
                       distance_m AS "DistanceMeters", parking_type AS "ParkingType", inventory_mode AS "InventoryMode",
                       hourly_rate AS "HourlyRate", daily_rate AS "DailyRate", currency::text AS "Currency",
                       is_open AS "IsOpen", free_capacity AS "FreeCapacity",
                       rating_average AS "RatingAverage", rating_count AS "RatingCount"
                FROM public.search_parking({criteria.Latitude}, {criteria.Longitude}, {criteria.RadiusMeters},
                    {criteria.StartsAt}::timestamptz, {criteria.EndsAt}::timestamptz, {vehicleType}::text,
                    {criteria.MaxHourlyRate}::numeric, {criteria.Limit})
                """)
            .ToListAsync(ct));

        return rows.Select(r => new SearchHit(
            r.LocationId, r.Name, r.Slug, r.AddressLine, r.Neighbourhood, r.Latitude, r.Longitude, r.DistanceMeters,
            FromDatabase<ParkingType>(r.ParkingType), FromDatabase<InventoryMode>(r.InventoryMode),
            r.HourlyRate, r.DailyRate, r.Currency, r.IsOpen, r.FreeCapacity, r.RatingAverage, r.RatingCount)).ToList();
    }

    // search_parking returns enums as text ("outdoor_lot"); the C# names are the same without underscores.
    private static T FromDatabase<T>(string value) where T : struct, Enum =>
        Enum.Parse<T>(value.Replace("_", "", StringComparison.Ordinal), ignoreCase: true);

    private sealed record Row(
        Guid LocationId, string Name, string Slug, string AddressLine, string? Neighbourhood,
        decimal Latitude, decimal Longitude, double DistanceMeters, string ParkingType, string InventoryMode,
        decimal? HourlyRate, decimal? DailyRate, string? Currency, bool? IsOpen, int? FreeCapacity,
        decimal? RatingAverage, int RatingCount);
}
