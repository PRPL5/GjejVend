using GjejVend.Application.Listings;
using GjejVend.Infrastructure.Persistence;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace GjejVend.Api.Controllers.Listings;

[ApiController]
[Authorize]
[Route("api/listings")]
public sealed class ListingsController(IListingService listings) : ControllerBase
{
    [HttpPost]
    public async Task<ActionResult<ListingResponse>> Create(ListingRequest request, CancellationToken ct)
    {
        var lot = await listings.CreateAsync(request, ct);
        return CreatedAtAction(nameof(GetMine), new { id = lot.Id }, lot);
    }

    [HttpGet("mine")]
    public async Task<ActionResult<PagedResult<ListingResponse>>> ListMine([FromQuery] PageRequest paging, CancellationToken ct) =>
        Ok(await listings.ListMineAsync(paging, ct));

    [AllowAnonymous]
    [HttpGet("{id:guid}/public")]
    public async Task<ActionResult<PublicListingResponse>> GetPublic(Guid id, CancellationToken ct) =>
        Ok(await listings.GetPublicAsync(id, ct));

    [HttpGet("{id:guid}")]
    public async Task<ActionResult<ListingResponse>> GetMine(Guid id, CancellationToken ct) =>
        Ok(await listings.GetMineAsync(id, ct));

    [HttpPut("{id:guid}")]
    public async Task<ActionResult<ListingResponse>> Update(Guid id, ListingRequest request, CancellationToken ct) =>
        Ok(await listings.UpdateAsync(id, request, ct));

    [HttpDelete("{id:guid}")]
    public async Task<IActionResult> Delete(Guid id, CancellationToken ct)
    {
        await listings.DeleteAsync(id, ct);
        return NoContent();
    }
}
