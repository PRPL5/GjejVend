using GjejVend.Application.Common;
using GjejVend.Application.Listings;
using GjejVend.Domain.Common;
using GjejVend.Domain.Listings;
using GjejVend.Infrastructure.Listings;
using GjejVend.Infrastructure.Persistence;

namespace GjejVend.Infrastructure.IntegrationTests;

/// <summary>
/// Prices set through the M1 services against a real database: the no-overlap constraint on parking_rates,
/// and IPricingQuery giving exactly the total that create_booking stores.
/// </summary>
[Collection(DatabaseGroup.Name)]
public sealed class RateFlowTests(DatabaseFixture database)
{
    private sealed record TestUser(Guid? Id) : ICurrentUser;

    private sealed record Services(RateService Rates, PricingQuery Pricing);

    private static Services Build(GjejVendDbContext db, Guid user)
    {
        var access = new AccessGuard(new TestUser(user), db);
        var listings = new ListingRepository(db);
        var ownership = new ListingOwnership(listings, new ProviderRepository(db), access);
        var rates = new RateRepository(db);
        return new Services(new RateService(rates, ownership, TimeProvider.System), new PricingQuery(rates, listings, ownership));
    }

    /// <summary>An owner with one published lot that is open around the clock and has no price yet.</summary>
    private async Task<(Guid Owner, Guid Lot)> OpenLotAsync()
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
            "INSERT INTO parking_operating_hours (location_id, weekday, opens_at, closes_at) SELECT $1, d, '00:00', '00:00' FROM generate_series(1, 7) d",
            lot.Id);
        return (owner, lot.Id);
    }

    [Fact]
    public async Task Quote_matches_the_total_create_booking_stores()
    {
        var (owner, lot) = await OpenLotAsync();
        await using var db = database.CreateContext(new TestUser(owner));
        var services = Build(db, owner);
        await services.Rates.SetAsync(lot, new RateRequest(1.50m, 10m, null, null, null));

        await using var connection = await database.OpenAsync();
        var customer = await connection.CreateUserAsync();
        var startsAt = await connection.ScalarAsync<DateTime>("SELECT date_trunc('hour', now()) + interval '1 day'");
        var endsAt = startsAt.AddMinutes(200);

        var quote = await services.Pricing.QuoteAsync(lot, new DateTimeOffset(startsAt, TimeSpan.Zero), new DateTimeOffset(endsAt, TimeSpan.Zero));
        var stored = await connection.ScalarAsync<decimal>(
            "SELECT total_amount FROM create_booking($1, $2, $3, $4, 'AB123CD', 'car')", customer, lot, startsAt, endsAt);

        Assert.Equal(stored, quote.TotalAmount);
        Assert.Equal(6.00m, quote.TotalAmount);
        Assert.Equal(200, quote.Minutes);
    }

    [Fact]
    public async Task A_new_price_closes_the_running_one_without_overlap()
    {
        var (owner, lot) = await OpenLotAsync();
        await using var db = database.CreateContext(new TestUser(owner));
        var services = Build(db, owner);

        await services.Rates.SetAsync(lot, new RateRequest(1.00m, null, null, null, null));
        await services.Rates.SetAsync(lot, new RateRequest(2.00m, null, null, null, DateTimeOffset.UtcNow.AddDays(2)));
        await services.Rates.SetAsync(lot, new RateRequest(3.00m, null, null, null, DateTimeOffset.UtcNow.AddDays(1)));

        await using var connection = await database.OpenAsync();
        Assert.Equal("1.00,3.00", await connection.ScalarAsync<string>(
            "SELECT string_agg(hourly_rate::text, ',' ORDER BY valid_from) FROM parking_rates WHERE location_id = $1", lot));
        Assert.Equal(1L, await connection.ScalarAsync<long>(
            "SELECT count(*) FROM parking_rates WHERE location_id = $1 AND valid_to IS NULL", lot));
    }

    [Fact]
    public async Task A_stay_shorter_than_the_minimum_is_a_conflict()
    {
        var (owner, lot) = await OpenLotAsync();
        await using var db = database.CreateContext(new TestUser(owner));
        var services = Build(db, owner);
        await services.Rates.SetAsync(lot, new RateRequest(1.50m, null, 120, null, null));

        var startsAt = DateTimeOffset.UtcNow.AddDays(1);
        var error = await Assert.ThrowsAsync<ConflictException>(() => services.Pricing.QuoteAsync(lot, startsAt, startsAt.AddMinutes(60)));

        Assert.Equal("booking_duration_out_of_range", error.Code);
    }
}
