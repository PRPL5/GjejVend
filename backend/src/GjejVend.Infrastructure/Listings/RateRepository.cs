using GjejVend.Domain.Pricing;
using GjejVend.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace GjejVend.Infrastructure.Listings;

public sealed record RateQuote(Guid RateId, string Currency, int Minutes, decimal TotalAmount);

public interface IRateRepository
{
    Task<PagedResult<ParkingRate>> ListLotRatesAsync(Guid locationId, PageRequest paging, CancellationToken ct = default);

    Task<bool> HasLotRateAsync(Guid locationId, CancellationToken ct = default);

    Task ScheduleLotRateAsync(ParkingRate rate, CancellationToken ct = default);

    Task<RateQuote> QuoteAsync(Guid locationId, Guid? spaceId, DateTime startsAt, DateTime endsAt, CancellationToken ct = default);
}

public sealed class RateRepository(GjejVendDbContext db) : IRateRepository
{
    public Task<PagedResult<ParkingRate>> ListLotRatesAsync(Guid locationId, PageRequest paging, CancellationToken ct = default) =>
        db.Set<ParkingRate>().AsNoTracking()
            .Where(r => r.LocationId == locationId && r.SpaceId == null)
            .OrderByDescending(r => r.ValidFrom).ThenBy(r => r.Id)
            .ToPageAsync(paging, ct);

    public Task<bool> HasLotRateAsync(Guid locationId, CancellationToken ct = default) =>
        db.Set<ParkingRate>().AnyAsync(r => r.LocationId == locationId && r.SpaceId == null, ct);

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
