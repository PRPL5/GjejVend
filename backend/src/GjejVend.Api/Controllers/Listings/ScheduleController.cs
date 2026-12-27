using GjejVend.Application.Listings;
using GjejVend.Infrastructure.Persistence;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace GjejVend.Api.Controllers.Listings;

[ApiController]
[Authorize]
[Route("api/listings/{locationId:guid}")]
public sealed class ScheduleController(IScheduleService schedule) : ControllerBase
{
    [AllowAnonymous]
    [HttpGet("hours")]
    public async Task<ActionResult<IReadOnlyList<DayHoursDto>>> GetHours(Guid locationId, CancellationToken ct) =>
        Ok(await schedule.GetHoursAsync(locationId, ct));

    [HttpPut("hours")]
    public async Task<ActionResult<IReadOnlyList<DayHoursDto>>> SetHours(
        Guid locationId, IReadOnlyList<DayHoursDto> days, CancellationToken ct) =>
        Ok(await schedule.SetHoursAsync(locationId, days, ct));

    [HttpGet("overrides")]
    public async Task<ActionResult<PagedResult<OverrideResponse>>> ListOverrides(
        Guid locationId, [FromQuery] PageRequest paging, CancellationToken ct) =>
        Ok(await schedule.ListOverridesAsync(locationId, paging, ct));

    [HttpPost("overrides")]
    public async Task<ActionResult<OverrideResponse>> AddOverride(Guid locationId, OverrideRequest request, CancellationToken ct)
    {
        var created = await schedule.AddOverrideAsync(locationId, request, ct);
        return CreatedAtAction(nameof(ListOverrides), new { locationId }, created);
    }

    [HttpDelete("overrides/{overrideId:guid}")]
    public async Task<IActionResult> DeleteOverride(Guid locationId, Guid overrideId, CancellationToken ct)
    {
        await schedule.DeleteOverrideAsync(locationId, overrideId, ct);
        return NoContent();
    }
}
