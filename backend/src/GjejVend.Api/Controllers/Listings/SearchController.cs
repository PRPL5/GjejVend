using GjejVend.Application.Listings;
using GjejVend.Infrastructure.Listings;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace GjejVend.Api.Controllers.Listings;

/// <summary>Public geo search for the map. Anyone may browse lots before signing in; booking still needs an account.</summary>
[ApiController]
[AllowAnonymous]
[Route("api/search")]
public sealed class SearchController(ISearchService search) : ControllerBase
{
    /// <summary>Published lots around a point, nearest first.</summary>
    [HttpGet]
    public async Task<ActionResult<IReadOnlyList<SearchHit>>> Search([FromQuery] SearchQuery query, CancellationToken ct) =>
        Ok(await search.SearchAsync(query, ct));

    /// <summary>Published lots inside the visible map rectangle, for panning.</summary>
    [HttpGet("area")]
    public async Task<ActionResult<IReadOnlyList<SearchHit>>> Area([FromQuery] AreaQuery query, CancellationToken ct) =>
        Ok(await search.SearchAreaAsync(query, ct));
}
