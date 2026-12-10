using GjejVend.Application.Common;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace GjejVend.Api.Controllers;

/// <summary>The platform fee as a fraction (0.10 = 10%), shown to owners before they list a lot.</summary>
public sealed record FeesResponse(decimal? CommissionRate);

[ApiController]
[AllowAnonymous]
[Route("api/fees")]
public sealed class FeesController(IPlatformSettingsReader settings) : ControllerBase
{
    [HttpGet]
    public async Task<ActionResult<FeesResponse>> Get(CancellationToken ct)
        => Ok(new FeesResponse(await settings.GetDecimalAsync(SettingKeys.CommissionRate, ct)));
}
