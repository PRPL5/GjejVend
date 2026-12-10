using GjejVend.Application.Listings;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace GjejVend.Api.Controllers.Listings;

[ApiController]
[Authorize]
[Route("api/listings/{locationId:guid}/photos")]
public sealed class PhotosController(IPhotoService photos) : ControllerBase
{
    [HttpGet]
    [AllowAnonymous]
    public async Task<ActionResult<IReadOnlyList<PhotoResponse>>> List(Guid locationId, CancellationToken ct) =>
        Ok(await photos.ListAsync(locationId, ct));

    [HttpPost]
    public async Task<ActionResult<PhotoResponse>> Add(Guid locationId, PhotoRequest request, CancellationToken ct)
    {
        var photo = await photos.AddAsync(locationId, request, ct);
        return CreatedAtAction(nameof(List), new { locationId }, photo);
    }

    [HttpPut("order")]
    public async Task<ActionResult<IReadOnlyList<PhotoResponse>>> Reorder(Guid locationId, IReadOnlyList<Guid> photoIds, CancellationToken ct) =>
        Ok(await photos.ReorderAsync(locationId, photoIds, ct));

    [HttpPut("{photoId:guid}/primary")]
    public async Task<ActionResult<IReadOnlyList<PhotoResponse>>> SetPrimary(Guid locationId, Guid photoId, CancellationToken ct) =>
        Ok(await photos.SetPrimaryAsync(locationId, photoId, ct));

    [HttpDelete("{photoId:guid}")]
    public async Task<IActionResult> Delete(Guid locationId, Guid photoId, CancellationToken ct)
    {
        await photos.DeleteAsync(locationId, photoId, ct);
        return NoContent();
    }
}
