using GjejVend.Application.Listings;
using GjejVend.Infrastructure.Persistence;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace GjejVend.Api.Controllers.Listings;

[ApiController]
[Authorize]
[Route("api/listings/{locationId:guid}/spaces")]
public sealed class SpacesController(ISpaceService spaces) : ControllerBase
{
    [HttpGet]
    public async Task<ActionResult<PagedResult<SpaceResponse>>> List(Guid locationId, [FromQuery] PageRequest paging, CancellationToken ct) =>
        Ok(await spaces.ListAsync(locationId, paging, ct));

    [HttpPost]
    public async Task<ActionResult<SpaceResponse>> Add(Guid locationId, SpaceRequest request, CancellationToken ct)
    {
        var space = await spaces.AddAsync(locationId, request, ct);
        return CreatedAtAction(nameof(List), new { locationId }, space);
    }

    [HttpPut("{spaceId:guid}")]
    public async Task<ActionResult<SpaceResponse>> Update(Guid locationId, Guid spaceId, SpaceRequest request, CancellationToken ct) =>
        Ok(await spaces.UpdateAsync(locationId, spaceId, request, ct));

    [HttpDelete("{spaceId:guid}")]
    public async Task<IActionResult> Delete(Guid locationId, Guid spaceId, CancellationToken ct)
    {
        await spaces.DeleteAsync(locationId, spaceId, ct);
        return NoContent();
    }
}
