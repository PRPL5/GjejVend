using GjejVend.Application.Common;
using GjejVend.Domain.Bookings;
using GjejVend.Domain.Listings;
using GjejVend.Domain.Payments;
using GjejVend.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace GjejVend.Application.Payments;

public sealed record EarningsSummary(
    DateTime From,
    DateTime To,
    string Currency,
    decimal Gross,
    decimal Refunded,
    decimal Commission,
    decimal Net,
    decimal PaidOut,
    decimal Balance,
    int PaidBookings);

public interface IEarningsService
{
    Task<EarningsSummary> GetOwnerEarningsAsync(DateTime from, DateTime to, CancellationToken ct = default);

    Task<EarningsSummary> GetPlatformSummaryAsync(DateTime from, DateTime to, CancellationToken ct = default);

    Task<EarningsSummary> GetProviderEarningsAsync(Guid providerId, DateTime from, DateTime to, CancellationToken ct = default);

    Task<IReadOnlyDictionary<Guid, decimal>> GetBalancesAsync(IReadOnlyList<Guid> providerIds, CancellationToken ct = default);
}

public sealed class EarningsService(GjejVendDbContext db, AccessGuard access) : IEarningsService
{
    public async Task<EarningsSummary> GetOwnerEarningsAsync(DateTime from, DateTime to, CancellationToken ct = default)
    {
        if (from >= to) throw new BusinessRuleException("'from' must be before 'to'.");
        var userId = access.RequireUser();

        var providerIds = await db.Set<ParkingProvider>().AsNoTracking()
            .Where(p => p.OwnerId == userId && p.DeletedAt == null)
            .Select(p => p.Id).ToListAsync(ct);
        if (providerIds.Count == 0) throw new ForbiddenException("Only parking providers have earnings.");

        return await ComputeAsync(providerIds, from, to, ct);
    }

    public async Task<EarningsSummary> GetPlatformSummaryAsync(DateTime from, DateTime to, CancellationToken ct = default)
    {
        if (from >= to) throw new BusinessRuleException("'from' must be before 'to'.");
        await access.RequireAdminAsync(ct);
        return await ComputeAsync(null, from, to, ct);
    }

    public Task<EarningsSummary> GetProviderEarningsAsync(Guid providerId, DateTime from, DateTime to, CancellationToken ct = default)
        => ComputeAsync([providerId], from, to, ct);

    public async Task<IReadOnlyDictionary<Guid, decimal>> GetBalancesAsync(IReadOnlyList<Guid> providerIds, CancellationToken ct = default)
    {
        var entries = db.Set<LedgerEntry>().AsNoTracking()
            .Where(l => l.ProviderId != null && providerIds.Contains(l.ProviderId.Value));

        var earned = await entries
            .Where(l => l.EntryType == LedgerEntryType.ProviderEarning || l.EntryType == LedgerEntryType.Payout)
            .GroupBy(l => l.ProviderId!.Value)
            .Select(g => new { ProviderId = g.Key, Amount = g.Sum(l => l.EntryType == LedgerEntryType.Payout ? -l.Amount : l.Amount) })
            .ToDictionaryAsync(x => x.ProviderId, x => x.Amount, ct);

        var refunds = await entries
            .Where(l => l.EntryType == LedgerEntryType.Refund)
            .Select(l => new
            {
                ProviderId = l.ProviderId!.Value,
                l.Amount,
                Rate = db.Set<Booking>().Where(b => b.Id == l.BookingId).Select(b => b.CommissionRate).FirstOrDefault(),
            })
            .ToListAsync(ct);
        var givenBack = refunds.ToLookup(r => r.ProviderId, r => r.Amount - CommissionOf(r.Amount, r.Rate));

        return providerIds.ToDictionary(id => id, id => earned.GetValueOrDefault(id) - givenBack[id].Sum());
    }

    private static decimal CommissionOf(decimal amount, decimal rate) => Math.Round(amount * rate, 2, MidpointRounding.AwayFromZero);

    private async Task<EarningsSummary> ComputeAsync(IReadOnlyList<Guid>? providerIds, DateTime from, DateTime to, CancellationToken ct)
    {
        var rows = await db.Set<LedgerEntry>().AsNoTracking()
            .Where(l => l.ProviderId != null && (providerIds == null || providerIds.Contains(l.ProviderId.Value))
                        && l.CreatedAt >= from && l.CreatedAt < to)
            .Select(l => new { l.EntryType, l.Amount, l.BookingId })
            .ToListAsync(ct);

        var refundedBookingIds = rows.Where(r => r.EntryType == LedgerEntryType.Refund && r.BookingId != null)
            .Select(r => r.BookingId!.Value).Distinct().ToList();
        var rates = await db.Set<Booking>().AsNoTracking()
            .Where(b => refundedBookingIds.Contains(b.Id))
            .ToDictionaryAsync(b => b.Id, b => b.CommissionRate, ct);

        decimal Sum(LedgerEntryType type) => rows.Where(r => r.EntryType == type).Sum(r => r.Amount);

        var refundRows = rows.Where(r => r.EntryType == LedgerEntryType.Refund).ToList();
        var commissionGivenBack = refundRows.Sum(r => CommissionOf(r.Amount, RateFor(r.BookingId)));
        var refunded = refundRows.Sum(r => r.Amount);
        var providerShareGivenBack = refunded - commissionGivenBack;

        var net = Sum(LedgerEntryType.ProviderEarning) - providerShareGivenBack;
        var paidOut = Sum(LedgerEntryType.Payout);
        var paidBookings = rows.Where(r => r.EntryType == LedgerEntryType.Charge && r.BookingId != null)
            .Select(r => r.BookingId).Distinct().Count();

        return new EarningsSummary(from, to, "EUR",
            Gross: Sum(LedgerEntryType.Charge),
            Refunded: refunded,
            Commission: Sum(LedgerEntryType.Commission) - commissionGivenBack,
            Net: net,
            PaidOut: paidOut,
            Balance: net - paidOut,
            PaidBookings: paidBookings);

        decimal RateFor(Guid? bookingId) => bookingId is { } id && rates.TryGetValue(id, out var rate) ? rate : 0m;
    }
}
