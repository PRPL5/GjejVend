using GjejVend.Application.Listings;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace GjejVend.Api.Controllers.Listings;

/// <summary>Availability of a lot for a period, for the parking page and checkout ("X free").</summary>
[ApiController]
[Authorize]
[Route("api/listings/{locationId:guid}")]
public sealed class AvailabilityController(IAvailabilityService availability) : ControllerBase
{
    /// <summary>Is the lot open and how many spots are free from <paramref name="from"/> to <paramref name="to"/>. Public for published lots.</summary>
    [HttpGet("availability")]
    [AllowAnonymous]
    public async Task<ActionResult<AvailabilityResponse>> Get(
        Guid locationId, [FromQuery] DateTimeOffset from, [FromQuery] DateTimeOffset to, CancellationToken ct) =>
        Ok(await availability.GetAsync(locationId, from, to, ct));
}
