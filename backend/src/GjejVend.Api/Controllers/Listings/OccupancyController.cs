using GjejVend.Application.Listings;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace GjejVend.Api.Controllers.Listings;

[ApiController]
[Authorize]
[Route("api/listings/{locationId:guid}/occupancy")]
public sealed class OccupancyController(IOccupancyService occupancy) : ControllerBase
{
    /// <summary>The live free-spot control of one of your lots.</summary>
    [HttpGet]
    public async Task<ActionResult<OccupancyResponse>> Get(Guid locationId, CancellationToken ct) =>
        Ok(await occupancy.GetAsync(locationId, ct));

    /// <summary>Set how many spots drive-in cars take right now. Search and booking see it at once.</summary>
    [HttpPatch]
    public async Task<ActionResult<OccupancyResponse>> Set(Guid locationId, OccupancyRequest request, CancellationToken ct) =>
        Ok(await occupancy.SetAsync(locationId, request, ct));
}
