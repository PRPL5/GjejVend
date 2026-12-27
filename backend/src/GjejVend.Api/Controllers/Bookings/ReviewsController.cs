using GjejVend.Application.Bookings;
using GjejVend.Infrastructure.Bookings;
using GjejVend.Infrastructure.Persistence;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace GjejVend.Api.Controllers.Bookings;

[ApiController]
[Route("reviews")]
public sealed class ReviewsController(ReviewService reviews) : ControllerBase
{
    [HttpGet]
    public Task<PagedResult<LocationReviewView>> ListForLocation(
        [FromQuery] Guid locationId, [FromQuery] PageRequest paging, CancellationToken cancellationToken) =>
        reviews.ListForLocationAsync(locationId, paging, cancellationToken);

    [Authorize]
    [HttpPost("{id:guid}/response")]
    public Task<LocationReviewView> Respond(Guid id, ReviewResponseRequest request, CancellationToken cancellationToken) =>
        reviews.RespondAsync(id, request, cancellationToken);
}
