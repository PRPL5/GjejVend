using GjejVend.Application.Listings;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace GjejVend.Api.Controllers.Listings;

[ApiController]
[Authorize]
[Route("api/listings/{locationId:guid}")]
public sealed class ReviewController(IListingReviewService reviews) : ControllerBase
{
    [HttpPost("submit")]
    public async Task<ActionResult<ReviewStatusResponse>> Submit(Guid locationId, SubmitRequest request, CancellationToken ct) =>
        Ok(await reviews.SubmitAsync(locationId, request, ct));

    [HttpGet("review")]
    public async Task<ActionResult<ReviewStatusResponse>> Status(Guid locationId, CancellationToken ct) =>
        Ok(await reviews.GetStatusAsync(locationId, ct));
}
