using GjejVend.Application.Payments;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace GjejVend.Api.Controllers;

[ApiController]
[Authorize]
[Route("api/owner/earnings")]
public sealed class OwnerEarningsController(IEarningsService earnings, TimeProvider clock) : ControllerBase
{
    [HttpGet]
    public async Task<ActionResult<EarningsSummary>> Get(
        [FromQuery] DateTimeOffset? from, [FromQuery] DateTimeOffset? to, CancellationToken ct)
    {
        var end = (to ?? clock.GetUtcNow()).UtcDateTime;
        var start = from?.UtcDateTime ?? end.AddDays(-7);
        return Ok(await earnings.GetOwnerEarningsAsync(start, end, ct));
    }

    [HttpGet("daily")]
    public async Task<ActionResult<IReadOnlyList<DailyEarnings>>> Daily([FromQuery] int days = 30, CancellationToken ct = default)
        => Ok(await earnings.GetOwnerDailyAsync(days, ct));
}
