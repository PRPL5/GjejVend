using GjejVend.Application.Listings;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace GjejVend.Api.Controllers.Listings;

[ApiController]
[Authorize]
[Route("api/listings/{locationId:guid}/occupancy")]
public sealed class OccupancyController(IOccupancyService occupancy) : ControllerBase
{
    [HttpGet]
    public async Task<ActionResult<OccupancyResponse>> Get(Guid locationId, CancellationToken ct) =>
        Ok(await occupancy.GetAsync(locationId, ct));

    [HttpPatch]
    public async Task<ActionResult<OccupancyResponse>> Set(Guid locationId, OccupancyRequest request, CancellationToken ct) =>
        Ok(await occupancy.SetAsync(locationId, request, ct));
}
