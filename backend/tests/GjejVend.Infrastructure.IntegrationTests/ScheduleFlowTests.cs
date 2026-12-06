using GjejVend.Application.Common;
using GjejVend.Application.Listings;
using GjejVend.Domain.Listings;
using GjejVend.Domain.Pricing;
using GjejVend.Infrastructure.Listings;
using GjejVend.Infrastructure.Persistence;
using Npgsql;

namespace GjejVend.Infrastructure.IntegrationTests;

/// <summary>
/// Hours and exceptions set through the M1 services, checked against the database functions that M2 uses
/// (location_is_open, create_booking). Times are next week's Monday and Sunday at 10:00 UTC.
/// </summary>
[Collection(DatabaseGroup.Name)]
public sealed class ScheduleFlowTests(DatabaseFixture database)
{
    private const string NextMonday = "date_trunc('week', now()) + interval '7 days 10 hours'";
    private const string NextSunday = "date_trunc('week', now()) + interval '13 days 10 hours'";

    private sealed record TestUser(Guid? Id) : ICurrentUser;

    private static readonly IReadOnlyList<DayHoursDto> MondayToSaturday =
        Enumerable.Range(1, 6).Select(day => new DayHoursDto(day, new TimeOnly(0, 0), new TimeOnly(0, 0))).ToList();

    private static ScheduleService Schedule(GjejVendDbContext db, Guid user)
    {
        var access = new AccessGuard(new TestUser(user), db);
        var ownership = new ListingOwnership(new ListingRepository(db), new ProviderRepository(db), access);
        return new ScheduleService(new ScheduleRepository(db), new ListingRepository(db), ownership, access, TimeProvider.System);
    }

    /// <summary>An owner with one published lot (published so create_booking accepts it) and a rate of 1.50 per hour.</summary>
    private async Task<(Guid Owner, Guid Lot)> PublishedLotAsync()
    {
        await using var connection = await database.OpenAsync();
        var owner = await connection.CreateUserAsync();
        await using var db = database.CreateContext(new TestUser(owner));
        var access = new AccessGuard(new TestUser(owner), db);
        await new ProviderService(new ProviderRepository(db), access)
            .CreateAsync(new ProviderRequest(ProviderType.Individual, "Owner", null, null, null, null, null));
        var listings = new ListingRepository(db);
        var lot = await new ListingService(listings, new ListingOwnership(listings, new ProviderRepository(db), access),
                new ParkingLocationFactory(listings), TimeProvider.System)
            .CreateAsync(new ListingRequest($"Lot {Guid.NewGuid():N}", null, "Street 1", null, null, null, 42.6629m, 21.1655m,
                ParkingType.OutdoorLot, InventoryMode.Capacity, 5, null, null, null));

        await connection.ExecuteAsync("UPDATE parking_locations SET listing_status = 'published' WHERE id = $1", lot.Id);
        await connection.ExecuteAsync(
            "INSERT INTO parking_rates (location_id, hourly_rate, daily_rate, valid_from) VALUES ($1, 1.50, 10.00, now() - interval '1 day')",
            lot.Id);
        return (owner, lot.Id);
    }

    /// <summary>Books two hours with create_booking. Returns the database error, or an empty string when the booking was made.</summary>
    private async Task<string> BookAsync(Guid lot, string day)
    {
        await using var connection = await database.OpenAsync();
        var customer = await connection.CreateUserAsync();
        try
        {
            await connection.ExecuteAsync(
                $"SELECT id FROM create_booking($1, $2, {day}, {day} + interval '2 hours', 'AB123CD', 'car')", customer, lot);
            return string.Empty;
        }
        catch (PostgresException ex)
        {
            return ex.MessageText;
        }
    }

    [Fact]
    public async Task A_lot_closed_on_sunday_rejects_a_sunday_booking()
    {
        var (owner, lot) = await PublishedLotAsync();
        await using (var db = database.CreateContext(new TestUser(owner)))
            await Schedule(db, owner).SetHoursAsync(lot, MondayToSaturday);

        Assert.Contains("booking_outside_opening_hours", await BookAsync(lot, NextSunday));
        Assert.Equal(string.Empty, await BookAsync(lot, NextMonday));
    }

    [Fact]
    public async Task Hours_saved_twice_keep_one_row_per_weekday()
    {
        var (owner, lot) = await PublishedLotAsync();
        await using var db = database.CreateContext(new TestUser(owner));
        var schedule = Schedule(db, owner);

        await schedule.SetHoursAsync(lot, MondayToSaturday);
        await schedule.SetHoursAsync(lot, [new DayHoursDto(1, new TimeOnly(8, 0), new TimeOnly(20, 0)), new DayHoursDto(7, new TimeOnly(9, 0), new TimeOnly(17, 0))]);

        await using var connection = await database.OpenAsync();
        Assert.Equal("1,7", await connection.ScalarAsync<string>(
            "SELECT string_agg(weekday::text, ',' ORDER BY weekday) FROM parking_operating_hours WHERE location_id = $1", lot));
        Assert.Equal(new TimeSpan(8, 0, 0), await connection.ScalarAsync<TimeSpan>(
            "SELECT opens_at FROM parking_operating_hours WHERE location_id = $1 AND weekday = 1", lot));
    }

    [Fact]
    public async Task A_closed_exception_closes_an_otherwise_open_day()
    {
        var (owner, lot) = await PublishedLotAsync();
        await using var db = database.CreateContext(new TestUser(owner));
        var schedule = Schedule(db, owner);
        await schedule.SetHoursAsync(lot, MondayToSaturday);

        await using var connection = await database.OpenAsync();
        var monday = await connection.ScalarAsync<DateTime>($"SELECT {NextMonday}");
        await schedule.AddOverrideAsync(lot, new OverrideRequest(
            new DateTimeOffset(monday.AddHours(-1), TimeSpan.Zero), new DateTimeOffset(monday.AddHours(4), TimeSpan.Zero),
            OverrideKind.Closed, null, "Repairs"));

        Assert.Contains("booking_outside_opening_hours", await BookAsync(lot, NextMonday));
    }

    [Fact]
    public async Task Reduced_capacity_is_stored_with_its_spot_count()
    {
        var (owner, lot) = await PublishedLotAsync();
        await using var db = database.CreateContext(new TestUser(owner));

        var created = await Schedule(db, owner).AddOverrideAsync(lot, new OverrideRequest(
            DateTimeOffset.UtcNow.AddDays(1), DateTimeOffset.UtcNow.AddDays(2), OverrideKind.ReducedCapacity, 2, "Half the floor is closed"));

        await using var connection = await database.OpenAsync();
        Assert.Equal("reduced_capacity", await connection.ScalarAsync<string>("SELECT kind FROM availability_overrides WHERE id = $1", created.Id));
        Assert.Equal(2, await connection.ScalarAsync<int>("SELECT capacity FROM availability_overrides WHERE id = $1", created.Id));
        Assert.Equal(owner, await connection.ScalarAsync<Guid>("SELECT created_by FROM availability_overrides WHERE id = $1", created.Id));
    }
}
