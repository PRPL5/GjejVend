using GjejVend.Application.Listings;
using GjejVend.Infrastructure.Persistence;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace GjejVend.Api.Controllers.Listings;

[ApiController]
[Authorize]
[Route("api/listings/{locationId:guid}")]
public sealed class RatesController(IRateService rates, IPricingQuery pricing) : ControllerBase
{
    [HttpGet("rates")]
    public async Task<ActionResult<PagedResult<RateResponse>>> List(Guid locationId, [FromQuery] PageRequest paging, CancellationToken ct) =>
        Ok(await rates.ListAsync(locationId, paging, ct));

    [HttpPost("rates")]
    public async Task<ActionResult<RateResponse>> Set(Guid locationId, RateRequest request, CancellationToken ct)
    {
        var rate = await rates.SetAsync(locationId, request, ct);
        return CreatedAtAction(nameof(List), new { locationId }, rate);
    }

    [AllowAnonymous]
    [HttpGet("quote")]
    public async Task<ActionResult<QuoteResponse>> Quote(
        Guid locationId, [FromQuery] DateTimeOffset from, [FromQuery] DateTimeOffset to, CancellationToken ct) =>
        Ok(await pricing.QuoteAsync(locationId, from, to, ct: ct));
}
