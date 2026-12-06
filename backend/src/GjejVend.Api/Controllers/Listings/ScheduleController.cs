using GjejVend.Application.Listings;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace GjejVend.Api.Controllers.Listings;

[ApiController]
[Authorize]
[Route("api/listings/{locationId:guid}")]
public sealed class ScheduleController(IScheduleService schedule) : ControllerBase
{
    /// <summary>The weekly opening hours. Public for published lots, otherwise only for the owner. Missing weekdays are closed.</summary>
    [AllowAnonymous]
    [HttpGet("hours")]
    public async Task<ActionResult<IReadOnlyList<DayHoursDto>>> GetHours(Guid locationId, CancellationToken ct) =>
        Ok(await schedule.GetHoursAsync(locationId, ct));

    /// <summary>Replace the whole week. Send only the open days; leaving a day out closes it.</summary>
    [HttpPut("hours")]
    public async Task<ActionResult<IReadOnlyList<DayHoursDto>>> SetHours(
        Guid locationId, IReadOnlyList<DayHoursDto> days, CancellationToken ct) =>
        Ok(await schedule.SetHoursAsync(locationId, days, ct));

    /// <summary>Exceptions (closed, reduced capacity, extra hours) that have not ended yet.</summary>
    [HttpGet("overrides")]
    public async Task<ActionResult<IReadOnlyList<OverrideResponse>>> ListOverrides(Guid locationId, CancellationToken ct) =>
        Ok(await schedule.ListOverridesAsync(locationId, ct));

    /// <summary>Add an exception. Returns 201 with the new exception.</summary>
    [HttpPost("overrides")]
    public async Task<ActionResult<OverrideResponse>> AddOverride(Guid locationId, OverrideRequest request, CancellationToken ct)
    {
        var created = await schedule.AddOverrideAsync(locationId, request, ct);
        return CreatedAtAction(nameof(ListOverrides), new { locationId }, created);
    }

    /// <summary>Remove an exception. Returns 204.</summary>
    [HttpDelete("overrides/{overrideId:guid}")]
    public async Task<IActionResult> DeleteOverride(Guid locationId, Guid overrideId, CancellationToken ct)
    {
        await schedule.DeleteOverrideAsync(locationId, overrideId, ct);
        return NoContent();
    }
}
