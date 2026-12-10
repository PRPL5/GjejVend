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
    /// <summary>Admin: what each provider is still owed, from the ledger.</summary>
    Task<IReadOnlyList<ProviderBalance>> BalancesAsync(CancellationToken ct = default);

    /// <summary>Admin: records a payout made outside Stripe (bank transfer, cash) for a finished period.</summary>
    Task<PayoutDto> RecordAsync(Guid providerId, DateOnly periodStart, DateOnly periodEnd, string reference, CancellationToken ct = default);

    /// <summary>Owner: creates the Stripe Connect account if needed and returns the onboarding link.</summary>
    Task<OnboardingLink> StartOnboardingAsync(Guid? providerId, CancellationToken ct = default);

    /// <summary>Owner: payouts made to the signed-in owner's providers.</summary>
    Task<IReadOnlyList<PayoutDto>> ListMineAsync(CancellationToken ct = default);

    /// <summary>Admin: pays every provider with net earnings in the period. Safe to run twice for the same period.</summary>
    Task<IReadOnlyList<PayoutRunItem>> RunAsync(DateOnly periodStart, DateOnly periodEnd, CancellationToken ct = default);

    /// <summary>Admin: all payouts, newest first.</summary>
    Task<IReadOnlyList<PayoutDto>> ListAsync(PayoutStatus? status, CancellationToken ct = default);
}

/// <summary>
/// Pays providers through Stripe Connect transfers. A payout row is created first, the transfer is sent with
/// the payout id as idempotency key, and only then is the row marked paid. The database writes the ledger
/// entry when the status becomes paid.
/// Limitation: a refund that lands after its period was paid out gives a negative net in a later period. Such
/// periods are skipped, so the provider is not charged back automatically.
/// </summary>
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

    public Task<IReadOnlyList<PayoutDto>> ListMineAsync(CancellationToken ct = default)
    {
        var userId = access.RequireUser();
        return LoadAsync(db.Set<ProviderPayout>(), db.Set<ParkingProvider>().Where(p => p.OwnerId == userId), ct);
    }

    public async Task<IReadOnlyList<PayoutDto>> ListAsync(PayoutStatus? status, CancellationToken ct = default)
    {
        await access.RequireAdminAsync(ct);
        var payouts = db.Set<ProviderPayout>().Where(p => status == null || p.Status == status);
        return await LoadAsync(payouts, db.Set<ParkingProvider>(), ct);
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
            results.Add(await PayProviderAsync(provider, periodStart, periodEnd, from, to, ct));
        return results;
    }

    public async Task<IReadOnlyList<ProviderBalance>> BalancesAsync(CancellationToken ct = default)
    {
        await access.RequireAdminAsync(ct);
        var ids = await db.Set<LedgerEntry>().AsNoTracking()
            .Where(l => l.ProviderId != null).Select(l => l.ProviderId!.Value).Distinct().ToListAsync(ct);
        var providers = await db.Set<ParkingProvider>().AsNoTracking()
            .Where(p => ids.Contains(p.Id)).OrderBy(p => p.DisplayName).ToListAsync(ct);

        var from = new DateTime(2000, 1, 1, 0, 0, 0, DateTimeKind.Utc);
        var to = clock.GetUtcNow().UtcDateTime.AddDays(1);
        var balances = new List<ProviderBalance>();
        foreach (var provider in providers)
        {
            var summary = await earnings.GetProviderEarningsAsync(provider.Id, from, to, ct);
            balances.Add(new ProviderBalance(provider.Id, provider.DisplayName, summary.Balance, summary.Currency));
        }
        return balances;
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
        if (await db.Set<ProviderPayout>().AnyAsync(p => p.ProviderId == providerId
                && p.Status != PayoutStatus.Failed && p.PeriodStart <= periodEnd && p.PeriodEnd >= periodStart, ct))
            throw new BusinessRuleException("A payout already covers this period.");

        var summary = await earnings.GetProviderEarningsAsync(providerId,
            periodStart.ToDateTime(TimeOnly.MinValue, DateTimeKind.Utc),
            periodEnd.AddDays(1).ToDateTime(TimeOnly.MinValue, DateTimeKind.Utc), ct);
        if (summary.Net <= 0) throw new BusinessRuleException("Nothing to pay out for this period.");

        var payout = new ProviderPayout
        {
            Id = Guid.NewGuid(),
            ProviderId = providerId,
            Amount = summary.Net,
            Currency = summary.Currency,
            PeriodStart = periodStart,
            PeriodEnd = periodEnd,
            Status = PayoutStatus.Pending,
        };
        db.Set<ProviderPayout>().Add(payout);
        await db.SaveChangesAsync(ct);

        payout.ProviderReference = reference.Trim();
        payout.Status = PayoutStatus.Paid; // the database writes the ledger entry
        payout.PaidAt = clock.GetUtcNow().UtcDateTime;
        await db.SaveChangesAsync(ct);
        return ToDto(payout, provider.DisplayName);
    }

    private async Task<PayoutRunItem> PayProviderAsync(
        ParkingProvider provider, DateOnly periodStart, DateOnly periodEnd, DateTime from, DateTime to, CancellationToken ct)
    {
        PayoutRunItem Result(string outcome, decimal amount = 0m, string? detail = null)
            => new(provider.Id, provider.DisplayName, outcome, amount, detail);

        var overlaps = await db.Set<ProviderPayout>().AnyAsync(p => p.ProviderId == provider.Id
            && p.Status != PayoutStatus.Failed && p.PeriodStart <= periodEnd && p.PeriodEnd >= periodStart, ct);
        if (overlaps) return Result("skipped", detail: "A payout already covers this period.");

        if (string.IsNullOrEmpty(provider.PaymentAccountId))
            return Result("skipped", detail: "The provider has not set up payouts yet.");

        var summary = await earnings.GetProviderEarningsAsync(provider.Id, from, to, ct);
        if (summary.Net <= 0) return Result("skipped", detail: "Nothing to pay out for this period.");

        var payout = new ProviderPayout
        {
            Id = Guid.NewGuid(),
            ProviderId = provider.Id,
            Amount = summary.Net,
            Currency = summary.Currency,
            PeriodStart = periodStart,
            PeriodEnd = periodEnd,
            Status = PayoutStatus.Pending,
        };
        db.Set<ProviderPayout>().Add(payout);
        await db.SaveChangesAsync(ct);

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

    /// <summary>Filter before calling: EF cannot translate a Where over the projected result.</summary>
    private static async Task<IReadOnlyList<PayoutDto>> LoadAsync(
        IQueryable<ProviderPayout> payouts, IQueryable<ParkingProvider> providers, CancellationToken ct)
    {
        var rows = await (
            from payout in payouts.AsNoTracking()
            join provider in providers.AsNoTracking() on payout.ProviderId equals provider.Id
            orderby payout.PeriodStart descending, payout.CreatedAt descending
            select new { payout, provider.DisplayName }).ToListAsync(ct);
        return rows.Select(x => ToDto(x.payout, x.DisplayName)).ToList();
    }

    private static PayoutDto ToDto(ProviderPayout p, string providerName)
        => new(p.Id, p.ProviderId, providerName, p.Amount, p.Currency, p.PeriodStart, p.PeriodEnd, p.Status.ToString(), p.PaidAt);
}
