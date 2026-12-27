using GjejVend.Application.Common;
using GjejVend.Domain.Listings;
using GjejVend.Domain.Payments;
using GjejVend.Infrastructure.Payments;
using GjejVend.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;

namespace GjejVend.Application.Payments;

public sealed record OnboardingLink(Guid ProviderId, string Url);

public sealed record PayoutDto(
    Guid Id, Guid ProviderId, string ProviderName, decimal Amount, string Currency,
    DateOnly PeriodStart, DateOnly PeriodEnd, string Status, DateTime? PaidAt);

public sealed record PayoutRunItem(Guid ProviderId, string ProviderName, string Outcome, decimal Amount, string? Detail);

public sealed record ProviderBalance(Guid ProviderId, string ProviderName, decimal Balance, string Currency);

public interface IPayoutService
{
    Task<PagedResult<ProviderBalance>> BalancesAsync(PageRequest paging, CancellationToken ct = default);

    Task<PayoutDto> RecordAsync(Guid providerId, DateOnly periodStart, DateOnly periodEnd, string reference, CancellationToken ct = default);

    Task<OnboardingLink> StartOnboardingAsync(Guid? providerId, CancellationToken ct = default);

    Task<PagedResult<PayoutDto>> ListMineAsync(PageRequest paging, CancellationToken ct = default);

    Task<IReadOnlyList<PayoutRunItem>> RunAsync(DateOnly periodStart, DateOnly periodEnd, CancellationToken ct = default);

    Task<PagedResult<PayoutDto>> ListAsync(PayoutStatus? status, PageRequest paging, CancellationToken ct = default);
}

public sealed class PayoutService(
    GjejVendDbContext db,
    IPayoutGateway gateway,
    IEarningsService earnings,
    AccessGuard access,
    PaymentsSettings settings,
    TimeProvider clock,
    ILogger<PayoutService> logger) : IPayoutService
{
    public async Task<OnboardingLink> StartOnboardingAsync(Guid? providerId, CancellationToken ct = default)
    {
        var userId = access.RequireUser();
        var owned = await db.Set<ParkingProvider>().Where(p => p.OwnerId == userId && p.DeletedAt == null).ToListAsync(ct);
        if (owned.Count == 0) throw new ForbiddenException("Only parking providers can set up payouts.");

        var provider = providerId is { } id
            ? owned.FirstOrDefault(p => p.Id == id) ?? throw new NotFoundException("Provider not found.")
            : owned.Count == 1 ? owned[0] : throw new BusinessRuleException("Choose which provider to set up.");

        if (string.IsNullOrEmpty(provider.PaymentAccountId))
        {
            provider.PaymentAccountId = await gateway.CreateConnectedAccountAsync(provider.Id, provider.ContactEmail, ct);
            await db.SaveChangesAsync(ct);
        }

        var baseUrl = settings.FrontendBaseUrl.TrimEnd('/');
        var url = await gateway.CreateOnboardingLinkAsync(provider.PaymentAccountId,
            returnUrl: $"{baseUrl}/owner?payouts=ready", refreshUrl: $"{baseUrl}/owner?payouts=refresh", ct);
        return new OnboardingLink(provider.Id, url);
    }

    public Task<PagedResult<PayoutDto>> ListMineAsync(PageRequest paging, CancellationToken ct = default)
    {
        var userId = access.RequireUser();
        return LoadAsync(db.Set<ProviderPayout>(), db.Set<ParkingProvider>().Where(p => p.OwnerId == userId), paging, ct);
    }

    public async Task<PagedResult<PayoutDto>> ListAsync(PayoutStatus? status, PageRequest paging, CancellationToken ct = default)
    {
        await access.RequireAdminAsync(ct);
        var payouts = db.Set<ProviderPayout>().Where(p => status == null || p.Status == status);
        return await LoadAsync(payouts, db.Set<ParkingProvider>(), paging, ct);
    }

    public async Task<IReadOnlyList<PayoutRunItem>> RunAsync(DateOnly periodStart, DateOnly periodEnd, CancellationToken ct = default)
    {
        await access.RequireAdminAsync(ct);
        if (periodEnd < periodStart) throw new BusinessRuleException("The period end must not be before its start.");
        if (periodEnd >= DateOnly.FromDateTime(clock.GetUtcNow().UtcDateTime))
            throw new BusinessRuleException("Only finished days can be paid out. Choose a period that ended before today.");

        var from = periodStart.ToDateTime(TimeOnly.MinValue, DateTimeKind.Utc);
        var to = periodEnd.AddDays(1).ToDateTime(TimeOnly.MinValue, DateTimeKind.Utc);

        var providerIds = await db.Set<LedgerEntry>().AsNoTracking()
            .Where(l => l.ProviderId != null && l.CreatedAt >= from && l.CreatedAt < to)
            .Select(l => l.ProviderId!.Value).Distinct().ToListAsync(ct);
        var providers = await db.Set<ParkingProvider>().Where(p => providerIds.Contains(p.Id)).ToListAsync(ct);

        var results = new List<PayoutRunItem>();
        foreach (var provider in providers.OrderBy(p => p.DisplayName))
            results.Add(await PayProviderAsync(provider, periodStart, periodEnd, ct));
        return results;
    }

    public async Task<PagedResult<ProviderBalance>> BalancesAsync(PageRequest paging, CancellationToken ct = default)
    {
        await access.RequireAdminAsync(ct);
        var providers = await db.Set<ParkingProvider>().AsNoTracking()
            .Where(p => db.Set<LedgerEntry>().Any(l => l.ProviderId == p.Id))
            .OrderBy(p => p.DisplayName).ThenBy(p => p.Id)
            .ToPageAsync(page => page.Select(p => new { p.Id, p.DisplayName }), paging, ct);
        var balances = await earnings.GetBalancesAsync(providers.Items.Select(p => p.Id).ToList(), ct);
        return providers.Map(p => new ProviderBalance(p.Id, p.DisplayName, balances.GetValueOrDefault(p.Id), "EUR"));
    }

    public async Task<PayoutDto> RecordAsync(
        Guid providerId, DateOnly periodStart, DateOnly periodEnd, string reference, CancellationToken ct = default)
    {
        await access.RequireAdminAsync(ct);
        if (string.IsNullOrWhiteSpace(reference)) throw new BusinessRuleException("Enter the payment reference.");
        if (periodEnd < periodStart) throw new BusinessRuleException("The period end must not be before its start.");
        if (periodEnd >= DateOnly.FromDateTime(clock.GetUtcNow().UtcDateTime))
            throw new BusinessRuleException("Only finished days can be paid out. Choose a period that ended before today.");

        var provider = await db.Set<ParkingProvider>().FirstOrDefaultAsync(p => p.Id == providerId, ct)
                       ?? throw new NotFoundException("Provider not found.");
        var payout = NewPayout(providerId, periodStart, periodEnd);
        payout.ProviderReference = reference.Trim();
        payout.Status = PayoutStatus.Paid;
        payout.PaidAt = clock.GetUtcNow().UtcDateTime;
        if (await ReserveAsync(payout, ct) is { } refusal) throw new BusinessRuleException(refusal);
        return ToDto(payout, provider.DisplayName);
    }

    private async Task<PayoutRunItem> PayProviderAsync(
        ParkingProvider provider, DateOnly periodStart, DateOnly periodEnd, CancellationToken ct)
    {
        PayoutRunItem Result(string outcome, decimal amount = 0m, string? detail = null)
            => new(provider.Id, provider.DisplayName, outcome, amount, detail);

        if (string.IsNullOrEmpty(provider.PaymentAccountId))
            return Result("skipped", detail: "The provider has not set up payouts yet.");

        var payout = NewPayout(provider.Id, periodStart, periodEnd);
        if (await ReserveAsync(payout, ct) is { } refusal) return Result("skipped", detail: refusal);

        try
        {
            payout.ProviderReference = await gateway.TransferAsync(provider.PaymentAccountId, payout.Amount, payout.Currency,
                $"GjejVend payout {periodStart:yyyy-MM-dd} to {periodEnd:yyyy-MM-dd}", payout.Id.ToString(), ct);
            payout.Status = PayoutStatus.Paid;
            payout.PaidAt = clock.GetUtcNow().UtcDateTime;
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            logger.LogError(ex, "Transfer failed for provider {ProviderId}", provider.Id);
            payout.Status = PayoutStatus.Failed;
            await db.SaveChangesAsync(ct);
            return Result("failed", payout.Amount, "The transfer was rejected. Try again later.");
        }

        await db.SaveChangesAsync(ct);
        return Result("paid", payout.Amount);
    }

    private static ProviderPayout NewPayout(Guid providerId, DateOnly periodStart, DateOnly periodEnd) => new()
    {
        Id = Guid.NewGuid(),
        ProviderId = providerId,
        PeriodStart = periodStart,
        PeriodEnd = periodEnd,
        Status = PayoutStatus.Pending,
    };

    private Task<string?> ReserveAsync(ProviderPayout payout, CancellationToken ct)
        => db.Database.CreateExecutionStrategy().ExecuteAsync(async () =>
        {
            await using var transaction = await db.Database.BeginTransactionAsync(ct);
            await db.Database.ExecuteSqlAsync(
                $"SELECT 1 FROM public.parking_providers WHERE id = {payout.ProviderId} FOR NO KEY UPDATE", ct);

            var overlaps = await db.Set<ProviderPayout>().AnyAsync(p => p.ProviderId == payout.ProviderId
                && p.Status != PayoutStatus.Failed && p.PeriodStart <= payout.PeriodEnd && p.PeriodEnd >= payout.PeriodStart, ct);
            if (overlaps) return "A payout already covers this period.";

            var period = await earnings.GetProviderEarningsAsync(payout.ProviderId,
                payout.PeriodStart.ToDateTime(TimeOnly.MinValue, DateTimeKind.Utc),
                payout.PeriodEnd.AddDays(1).ToDateTime(TimeOnly.MinValue, DateTimeKind.Utc), ct);
            var allTime = await GetAllTimeEarningsAsync(payout.ProviderId, ct);
            var inTransfer = await db.Set<ProviderPayout>()
                .Where(p => p.ProviderId == payout.ProviderId
                    && (p.Status == PayoutStatus.Pending || p.Status == PayoutStatus.Processing))
                .SumAsync(p => p.Amount, ct);
            payout.Amount = Math.Min(period.Net, allTime.Balance - inTransfer);
            payout.Currency = period.Currency;
            if (payout.Amount <= 0) return "Nothing to pay out for this period.";

            db.Set<ProviderPayout>().Add(payout);
            await db.SaveChangesAsync(ct);
            await transaction.CommitAsync(ct);
            return null;
        });

    private Task<EarningsSummary> GetAllTimeEarningsAsync(Guid providerId, CancellationToken ct)
        => earnings.GetProviderEarningsAsync(
            providerId, new DateTime(2000, 1, 1, 0, 0, 0, DateTimeKind.Utc), clock.GetUtcNow().UtcDateTime.AddDays(1), ct);

    private static async Task<PagedResult<PayoutDto>> LoadAsync(
        IQueryable<ProviderPayout> payouts, IQueryable<ParkingProvider> providers, PageRequest paging, CancellationToken ct)
    {
        var rows = await payouts.AsNoTracking()
            .Join(providers.AsNoTracking(), payout => payout.ProviderId, provider => provider.Id,
                (payout, provider) => new { Payout = payout, provider.DisplayName })
            .OrderByDescending(x => x.Payout.PeriodStart).ThenByDescending(x => x.Payout.CreatedAt).ThenBy(x => x.Payout.Id)
            .ToPageAsync(paging, ct);
        return rows.Map(x => ToDto(x.Payout, x.DisplayName));
    }

    private static PayoutDto ToDto(ProviderPayout p, string providerName)
        => new(p.Id, p.ProviderId, providerName, p.Amount, p.Currency, p.PeriodStart, p.PeriodEnd, p.Status.ToString(), p.PaidAt);
}
