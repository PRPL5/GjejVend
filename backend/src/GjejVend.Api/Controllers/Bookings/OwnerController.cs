using GjejVend.Application.Bookings;
using GjejVend.Infrastructure.Bookings;
using GjejVend.Infrastructure.Persistence;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace GjejVend.Api.Controllers.Bookings;

[ApiController]
[Authorize]
[Route("owner")]
public sealed class OwnerController(BookingDeskService desk, ReviewService reviews) : ControllerBase
{
    [HttpGet("arrivals")]
    public Task<PagedResult<ArrivalView>> Arrivals(
        [FromQuery] ArrivalsQuery query, [FromQuery] PageRequest paging, CancellationToken cancellationToken) =>
        desk.ListArrivalsAsync(query, paging, cancellationToken);

    [HttpGet("reviews")]
    public Task<PagedResult<OwnerReviewView>> Reviews([FromQuery] PageRequest paging, CancellationToken cancellationToken) =>
        reviews.ListForOwnerAsync(paging, cancellationToken);
}
