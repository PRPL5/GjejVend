using GjejVend.Application.Listings;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace GjejVend.Api.Controllers.Listings;

[ApiController]
[Authorize]
[Route("api/listings/{locationId:guid}")]
public sealed class RatesController(IRateService rates, IPricingQuery pricing) : ControllerBase
{
    /// <summary>The prices of one of your lots, newest first.</summary>
    [HttpGet("rates")]
    public async Task<ActionResult<IReadOnlyList<RateResponse>>> List(Guid locationId, CancellationToken ct) =>
        Ok(await rates.ListAsync(locationId, ct));

    /// <summary>Set a new price for one of your lots, from now or from a later moment. Returns 201.</summary>
    [HttpPost("rates")]
    public async Task<ActionResult<RateResponse>> Set(Guid locationId, RateRequest request, CancellationToken ct)
    {
        var rate = await rates.SetAsync(locationId, request, ct);
        return CreatedAtAction(nameof(List), new { locationId }, rate);
    }

    /// <summary>
    /// The price of a stay from <paramref name="from"/> to <paramref name="to"/>, the same total a booking stores.
    /// Anyone for a published lot (the public parking page shows it); only the owner for a draft.
    /// </summary>
    [AllowAnonymous]
    [HttpGet("quote")]
    public async Task<ActionResult<QuoteResponse>> Quote(
        Guid locationId, [FromQuery] DateTimeOffset from, [FromQuery] DateTimeOffset to, CancellationToken ct) =>
        Ok(await pricing.QuoteAsync(locationId, from, to, ct: ct));
}
