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

public sealed record DailyEarnings(DateOnly Date, decimal Gross, decimal Commission, decimal Net, int PaidBookings);

public interface IEarningsService
{
    Task<EarningsSummary> GetOwnerEarningsAsync(DateTime from, DateTime to, CancellationToken ct = default);

    Task<EarningsSummary> GetPlatformSummaryAsync(DateTime from, DateTime to, CancellationToken ct = default);

    Task<IReadOnlyList<DailyEarnings>> GetOwnerDailyAsync(int days, CancellationToken ct = default);

    Task<IReadOnlyList<DailyEarnings>> GetPlatformDailyAsync(int days, CancellationToken ct = default);

    Task<EarningsSummary> GetProviderEarningsAsync(Guid providerId, DateTime from, DateTime to, CancellationToken ct = default);

    Task<IReadOnlyDictionary<Guid, decimal>> GetBalancesAsync(IReadOnlyList<Guid> providerIds, CancellationToken ct = default);
}

public sealed class EarningsService(GjejVendDbContext db, AccessGuard access, TimeProvider clock) : IEarningsService
{
    public const int MaxDays = 90;

    private sealed record Entry(LedgerEntryType EntryType, decimal Amount, Guid? BookingId, DateTime CreatedAt);

    public async Task<EarningsSummary> GetOwnerEarningsAsync(DateTime from, DateTime to, CancellationToken ct = default)
    {
        if (from >= to) throw new BusinessRuleException("'from' must be before 'to'.");
        return await ComputeAsync(await OwnedProvidersAsync(ct), from, to, ct);
    }

    public async Task<EarningsSummary> GetPlatformSummaryAsync(DateTime from, DateTime to, CancellationToken ct = default)
    {
        if (from >= to) throw new BusinessRuleException("'from' must be before 'to'.");
        await access.RequireAdminAsync(ct);
        return await ComputeAsync(null, from, to, ct);
    }

    public async Task<IReadOnlyList<DailyEarnings>> GetOwnerDailyAsync(int days, CancellationToken ct = default)
        => await ComputeDailyAsync(await OwnedProvidersAsync(ct), days, ct);

    public async Task<IReadOnlyList<DailyEarnings>> GetPlatformDailyAsync(int days, CancellationToken ct = default)
    {
        await access.RequireAdminAsync(ct);
        return await ComputeDailyAsync(null, days, ct);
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

    private async Task<IReadOnlyList<Guid>> OwnedProvidersAsync(CancellationToken ct)
    {
        var userId = access.RequireUser();
        var providerIds = await db.Set<ParkingProvider>().AsNoTracking()
            .Where(p => p.OwnerId == userId && p.DeletedAt == null)
            .Select(p => p.Id).ToListAsync(ct);
        return providerIds.Count > 0 ? providerIds : throw new ForbiddenException("Only parking providers have earnings.");
    }

    private async Task<EarningsSummary> ComputeAsync(IReadOnlyList<Guid>? providerIds, DateTime from, DateTime to, CancellationToken ct)
    {
        var (entries, rates) = await LoadAsync(providerIds, from, to, ct);
        return Summarize(entries, rates, from, to);
    }

    private async Task<IReadOnlyList<DailyEarnings>> ComputeDailyAsync(IReadOnlyList<Guid>? providerIds, int days, CancellationToken ct)
    {
        if (days is < 1 or > MaxDays) throw new BusinessRuleException($"Choose between 1 and {MaxDays} days.");

        var today = DateOnly.FromDateTime(PrishtinaTime.ToLocal(clock.GetUtcNow().UtcDateTime));
        var first = today.AddDays(1 - days);
        var (entries, rates) = await LoadAsync(
            providerIds, PrishtinaTime.StartOfDayUtc(first), PrishtinaTime.StartOfDayUtc(today.AddDays(1)), ct);
        var byDay = entries.ToLookup(e => DateOnly.FromDateTime(PrishtinaTime.ToLocal(e.CreatedAt)));

        return Enumerable.Range(0, days).Select(offset =>
        {
            var day = first.AddDays(offset);
            var summary = Summarize(byDay[day].ToList(), rates, default, default);
            return new DailyEarnings(day, summary.Gross, summary.Commission, summary.Net, summary.PaidBookings);
        }).ToList();
    }

    private async Task<(IReadOnlyList<Entry> Entries, IReadOnlyDictionary<Guid, decimal> Rates)> LoadAsync(
        IReadOnlyList<Guid>? providerIds, DateTime from, DateTime to, CancellationToken ct)
    {
        var entries = await db.Set<LedgerEntry>().AsNoTracking()
            .Where(l => l.ProviderId != null && (providerIds == null || providerIds.Contains(l.ProviderId.Value))
                        && l.CreatedAt >= from && l.CreatedAt < to)
            .Select(l => new Entry(l.EntryType, l.Amount, l.BookingId, l.CreatedAt))
            .ToListAsync(ct);

        var refundedBookingIds = entries.Where(e => e.EntryType == LedgerEntryType.Refund && e.BookingId != null)
            .Select(e => e.BookingId!.Value).Distinct().ToList();
        var rates = await db.Set<Booking>().AsNoTracking()
            .Where(b => refundedBookingIds.Contains(b.Id))
            .Select(b => new { b.Id, b.CommissionRate })
            .ToDictionaryAsync(b => b.Id, b => b.CommissionRate, ct);
        return (entries, rates);
    }

    private static EarningsSummary Summarize(
        IReadOnlyList<Entry> rows, IReadOnlyDictionary<Guid, decimal> rates, DateTime from, DateTime to)
    {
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
