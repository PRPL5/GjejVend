using GjejVend.Application.Listings;
using GjejVend.Infrastructure.Listings;
using GjejVend.Infrastructure.Persistence;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace GjejVend.Api.Controllers.Listings;

[ApiController]
[AllowAnonymous]
[Route("api/search")]
public sealed class SearchController(ISearchService search) : ControllerBase
{
    [HttpGet]
    public async Task<ActionResult<PagedResult<SearchHit>>> Search([FromQuery] SearchQuery query, CancellationToken ct) =>
        Ok(await search.SearchAsync(query, ct));

    [HttpGet("area")]
    public async Task<ActionResult<PagedResult<SearchHit>>> Area([FromQuery] AreaQuery query, CancellationToken ct) =>
        Ok(await search.SearchAreaAsync(query, ct));
}
