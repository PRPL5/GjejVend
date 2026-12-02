using GjejVend.Application.Listings;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace GjejVend.Api.Controllers.Listings;

/// <summary>
/// Lot photos. The browser uploads the image to the parking-photos bucket first, then registers it here.
/// </summary>
[ApiController]
[Authorize]
[Route("api/listings/{locationId:guid}/photos")]
public sealed class PhotosController(IPhotoService photos) : ControllerBase
{
    /// <summary>Photos in display order. Public for published lots, so the parking page can show them.</summary>
    [HttpGet]
    [AllowAnonymous]
    public async Task<ActionResult<IReadOnlyList<PhotoResponse>>> List(Guid locationId, CancellationToken ct) =>
        Ok(await photos.ListAsync(locationId, ct));

    /// <summary>Register a photo you uploaded to parking-photos/&lt;lotId&gt;/….</summary>
    [HttpPost]
    public async Task<ActionResult<PhotoResponse>> Add(Guid locationId, PhotoRequest request, CancellationToken ct)
    {
        var photo = await photos.AddAsync(locationId, request, ct);
        return CreatedAtAction(nameof(List), new { locationId }, photo);
    }

    /// <summary>Set the display order: every photo id of the lot, first to last.</summary>
    [HttpPut("order")]
    public async Task<ActionResult<IReadOnlyList<PhotoResponse>>> Reorder(Guid locationId, IReadOnlyList<Guid> photoIds, CancellationToken ct) =>
        Ok(await photos.ReorderAsync(locationId, photoIds, ct));

    /// <summary>Make this photo the cover photo of the lot.</summary>
    [HttpPut("{photoId:guid}/primary")]
    public async Task<ActionResult<IReadOnlyList<PhotoResponse>>> SetPrimary(Guid locationId, Guid photoId, CancellationToken ct) =>
        Ok(await photos.SetPrimaryAsync(locationId, photoId, ct));

    /// <summary>Remove a photo. Delete the file from the bucket in the browser as well.</summary>
    [HttpDelete("{photoId:guid}")]
    public async Task<IActionResult> Delete(Guid locationId, Guid photoId, CancellationToken ct)
    {
        await photos.DeleteAsync(locationId, photoId, ct);
        return NoContent();
    }
}
