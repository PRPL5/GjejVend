using GjejVend.Application.Common;
using GjejVend.Domain.Listings;
using GjejVend.Domain.Pricing;
using GjejVend.Infrastructure.Listings;
using GjejVend.Infrastructure.Persistence;

namespace GjejVend.Application.Listings;

public sealed record RateRequest(decimal HourlyRate, decimal? DailyRate, int? MinMinutes, int? MaxMinutes, DateTimeOffset? ValidFrom);

public sealed record RateResponse(
    Guid Id, decimal HourlyRate, decimal? DailyRate, string Currency, int MinMinutes, int? MaxMinutes,
    DateTime ValidFrom, DateTime? ValidTo);

public sealed record QuoteResponse(Guid RateId, string Currency, int Minutes, decimal TotalAmount);

public interface IRateService
{
    Task<PagedResult<RateResponse>> ListAsync(Guid locationId, PageRequest paging, CancellationToken ct = default);

    Task<RateResponse> SetAsync(Guid locationId, RateRequest request, CancellationToken ct = default);
}

public interface IPricingQuery
{
    Task<QuoteResponse> QuoteAsync(Guid locationId, DateTimeOffset startsAt, DateTimeOffset endsAt, Guid? spaceId = null, CancellationToken ct = default);
}

public sealed class RateService(IRateRepository rates, IListingOwnership ownership, TimeProvider clock) : IRateService
{
    public async Task<PagedResult<RateResponse>> ListAsync(Guid locationId, PageRequest paging, CancellationToken ct = default)
    {
        await ownership.RequireOwnedLotAsync(locationId, ct);
        return (await rates.ListLotRatesAsync(locationId, paging, ct)).Map(ToResponse);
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

public sealed class PricingQuery(IRateRepository rates, IListingRepository listings, IListingOwnership ownership) : IPricingQuery
{
    public async Task<QuoteResponse> QuoteAsync(
        Guid locationId, DateTimeOffset startsAt, DateTimeOffset endsAt, Guid? spaceId = null, CancellationToken ct = default)
    {
        StayPeriod.Require(startsAt, endsAt);

        var location = await listings.FindByIdAsync(locationId, ct) ?? throw new NotFoundException("Parking lot not found.");
        if (location.ListingStatus != ListingStatus.Published)
            await ownership.RequireOwnedLotAsync(locationId, ct);

        var quote = await rates.QuoteAsync(locationId, spaceId, startsAt.UtcDateTime, endsAt.UtcDateTime, ct);
        return new QuoteResponse(quote.RateId, quote.Currency.Trim(), quote.Minutes, quote.TotalAmount);
    }
}
