using GjejVend.Application.Common;
using GjejVend.Domain.Listings;
using GjejVend.Domain.Pricing;
using GjejVend.Infrastructure.Listings;

namespace GjejVend.Application.Listings;

/// <summary>A new lot-wide price. DailyRate caps one day; ValidFrom defaults to now.</summary>
public sealed record RateRequest(decimal HourlyRate, decimal? DailyRate, int? MinMinutes, int? MaxMinutes, DateTimeOffset? ValidFrom);

public sealed record RateResponse(
    Guid Id, decimal HourlyRate, decimal? DailyRate, string Currency, int MinMinutes, int? MaxMinutes,
    DateTime ValidFrom, DateTime? ValidTo);

/// <summary>The price of a stay: the rate used, the minutes charged and the total, in the lot's currency.</summary>
public sealed record QuoteResponse(Guid RateId, string Currency, int Minutes, decimal TotalAmount);

public interface IRateService
{
    /// <summary>The lot's prices, newest first (current, scheduled and past).</summary>
    Task<IReadOnlyList<RateResponse>> ListAsync(Guid locationId, CancellationToken ct = default);

    /// <summary>
    /// Sets the lot's price from ValidFrom on. Pre: hourly &gt; 0, daily &gt;= hourly when given, 0 &lt; min &lt;= max,
    /// ValidFrom not in the past. Post: this rate is the only lot-wide rate from ValidFrom on.
    /// </summary>
    Task<RateResponse> SetAsync(Guid locationId, RateRequest request, CancellationToken ct = default);
}

/// <summary>
/// The pricing service M1 provides to M2 (price preview at checkout) and M3. It wraps the database function
/// quote_booking, the same one create_booking uses, so a quote always matches the stored booking total.
/// </summary>
public interface IPricingQuery
{
    /// <summary>
    /// Pre: <paramref name="endsAt"/> after <paramref name="startsAt"/>; the lot is published, or the caller owns it.
    /// Post: the total create_booking would store for the same period. No rate or an out-of-range stay is a 409.
    /// </summary>
    Task<QuoteResponse> QuoteAsync(Guid locationId, DateTimeOffset startsAt, DateTimeOffset endsAt, Guid? spaceId = null, CancellationToken ct = default);
}

/// <summary>Owner side of parking prices (M1).</summary>
public sealed class RateService(IRateRepository rates, IListingOwnership ownership, TimeProvider clock) : IRateService
{
    public async Task<IReadOnlyList<RateResponse>> ListAsync(Guid locationId, CancellationToken ct = default)
    {
        await ownership.RequireOwnedLotAsync(locationId, ct);
        return (await rates.ListLotRatesAsync(locationId, ct)).Select(ToResponse).ToList();
    }

    public async Task<RateResponse> SetAsync(Guid locationId, RateRequest request, CancellationToken ct = default)
    {
        await ownership.RequireOwnedLotAsync(locationId, ct);
        var now = clock.GetUtcNow().UtcDateTime;
        var validFrom = request.ValidFrom?.UtcDateTime ?? now;
        var minMinutes = request.MinMinutes ?? 60;

        if (request.HourlyRate <= 0)
            throw new BusinessRuleException("The hourly rate must be above 0.");
        if (request.DailyRate is { } daily && daily < request.HourlyRate)
            throw new BusinessRuleException("The daily rate cannot be lower than the hourly rate.");
        if (minMinutes <= 0)
            throw new BusinessRuleException("The shortest stay must be at least 1 minute.");
        if (request.MaxMinutes is { } max && max < minMinutes)
            throw new BusinessRuleException("The longest stay cannot be shorter than the shortest stay.");
        if (validFrom < now.AddMinutes(-1))
            throw new BusinessRuleException("A new price cannot start in the past.");

        var rate = new ParkingRate
        {
            LocationId = locationId,
            HourlyRate = request.HourlyRate,
            DailyRate = request.DailyRate,
            Currency = "EUR",
            MinMinutes = minMinutes,
            MaxMinutes = request.MaxMinutes,
            ValidFrom = validFrom,
        };
        await rates.ScheduleLotRateAsync(rate, ct);
        return ToResponse(rate);
    }

    private static RateResponse ToResponse(ParkingRate r) =>
        new(r.Id, r.HourlyRate, r.DailyRate, r.Currency, r.MinMinutes, r.MaxMinutes, r.ValidFrom, r.ValidTo);
}

/// <summary>Implements <see cref="IPricingQuery"/> on top of quote_booking.</summary>
public sealed class PricingQuery(IRateRepository rates, IListingRepository listings, IListingOwnership ownership) : IPricingQuery
{
    public async Task<QuoteResponse> QuoteAsync(
        Guid locationId, DateTimeOffset startsAt, DateTimeOffset endsAt, Guid? spaceId = null, CancellationToken ct = default)
    {
        if (endsAt <= startsAt)
            throw new BusinessRuleException("The stay must end after it starts.");

        var location = await listings.FindByIdAsync(locationId, ct) ?? throw new NotFoundException("Parking lot not found.");
        if (location.ListingStatus != ListingStatus.Published)
            await ownership.RequireOwnedLotAsync(locationId, ct);

        var quote = await rates.QuoteAsync(locationId, spaceId, startsAt.UtcDateTime, endsAt.UtcDateTime, ct);
        return new QuoteResponse(quote.RateId, quote.Currency.Trim(), quote.Minutes, quote.TotalAmount);
    }
}
