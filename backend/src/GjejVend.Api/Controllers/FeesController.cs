using GjejVend.Application.Common;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace GjejVend.Api.Controllers;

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
