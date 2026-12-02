using GjejVend.Application.Listings;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace GjejVend.Api.Controllers.Listings;

/// <summary>The owner's side of publishing: submit a lot for review and follow its status.</summary>
[ApiController]
[Authorize]
[Route("api/listings/{locationId:guid}")]
public sealed class ReviewController(IListingReviewService reviews) : ControllerBase
{
    /// <summary>Send a draft lot to the admins with the documents you uploaded to verification-documents/&lt;yourId&gt;/….</summary>
    [HttpPost("submit")]
    public async Task<ActionResult<ReviewStatusResponse>> Submit(Guid locationId, SubmitRequest request, CancellationToken ct) =>
        Ok(await reviews.SubmitAsync(locationId, request, ct));

    /// <summary>The publishing status of your lot and the admin's notes.</summary>
    [HttpGet("review")]
    public async Task<ActionResult<ReviewStatusResponse>> Status(Guid locationId, CancellationToken ct) =>
        Ok(await reviews.GetStatusAsync(locationId, ct));
}
