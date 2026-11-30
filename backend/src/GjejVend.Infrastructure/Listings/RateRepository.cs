using GjejVend.Domain.Pricing;
using GjejVend.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace GjejVend.Infrastructure.Listings;

/// <summary>The price of a period as the database computes it (quote_booking), the same figure create_booking stores.</summary>
public sealed record RateQuote(Guid RateId, string Currency, int Minutes, decimal TotalAmount);

/// <summary>Data access for parking_rates and the quote_booking database function.</summary>
public interface IRateRepository
{
    /// <summary>All lot-wide rates of a lot (not per space), newest first.</summary>
    Task<IReadOnlyList<ParkingRate>> ListLotRatesAsync(Guid locationId, CancellationToken ct = default);

    /// <summary>
    /// Makes <paramref name="rate"/> the lot-wide price from its ValidFrom on, in one transaction: a rate still
    /// running at that moment ends there, and rates that would only start later are replaced. Lot-wide rates
    /// never overlap afterwards (the database also refuses overlaps).
    /// </summary>
    Task ScheduleLotRateAsync(ParkingRate rate, CancellationToken ct = default);

    /// <summary>Prices a period with quote_booking. Missing rate or a too short/long stay become a 409 Conflict.</summary>
    Task<RateQuote> QuoteAsync(Guid locationId, Guid? spaceId, DateTime startsAt, DateTime endsAt, CancellationToken ct = default);
}

public sealed class RateRepository(GjejVendDbContext db) : IRateRepository
{
    public async Task<IReadOnlyList<ParkingRate>> ListLotRatesAsync(Guid locationId, CancellationToken ct = default) =>
        await db.Set<ParkingRate>().AsNoTracking()
            .Where(r => r.LocationId == locationId && r.SpaceId == null)
            .OrderByDescending(r => r.ValidFrom)
            .ToListAsync(ct);

    public Task ScheduleLotRateAsync(ParkingRate rate, CancellationToken ct = default) =>
        db.Database.CreateExecutionStrategy().ExecuteAsync(async () =>
        {
            await using var transaction = await db.Database.BeginTransactionAsync(ct);

            var existing = await db.Set<ParkingRate>()
                .Where(r => r.LocationId == rate.LocationId && r.SpaceId == null)
                .ToListAsync(ct);
            foreach (var old in existing)
            {
                if (old.ValidFrom >= rate.ValidFrom) db.Remove(old);
                else if (old.ValidTo is null || old.ValidTo > rate.ValidFrom) old.ValidTo = rate.ValidFrom;
            }

            // Close the old rates first: the no-overlap constraint is checked row by row.
            await db.SaveChangesAsync(ct);
            db.Add(rate);
            await db.SaveChangesAsync(ct);
            await transaction.CommitAsync(ct);
        });

    public Task<RateQuote> QuoteAsync(Guid locationId, Guid? spaceId, DateTime startsAt, DateTime endsAt, CancellationToken ct = default) =>
        DatabaseErrors.GuardAsync(async () => (await db.Database
            .SqlQuery<RateQuote>($"""
                SELECT rate_id AS "RateId", currency::text AS "Currency", minutes AS "Minutes", total_amount AS "TotalAmount"
                FROM public.quote_booking({locationId}, {spaceId}::uuid, {startsAt}, {endsAt})
                """)
            .ToListAsync(ct)).Single());
}
