using GjejVend.Application.Identity;
using GjejVend.Infrastructure.Persistence;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace GjejVend.Api.Controllers;

[ApiController]
[Authorize]
[Route("me")]
public sealed class ProfileController(IProfileService profiles) : ControllerBase
{
    [HttpGet("profile")]
    public async Task<ActionResult<ProfileResponse>> GetProfile(CancellationToken ct) =>
        Ok(await profiles.GetProfileAsync(ct));

    [HttpPut("profile")]
    public async Task<ActionResult<ProfileResponse>> UpdateProfile(ProfileRequest request, CancellationToken ct) =>
        Ok(await profiles.UpdateProfileAsync(request, ct));

    [HttpDelete]
    public async Task<IActionResult> DeleteAccount(CancellationToken ct)
    {
        await profiles.DeleteAccountAsync(ct);
        return NoContent();
    }

    [HttpGet("vehicles")]
    public async Task<ActionResult<PagedResult<VehicleResponse>>> ListVehicles([FromQuery] PageRequest paging, CancellationToken ct) =>
        Ok(await profiles.ListVehiclesAsync(paging, ct));

    [HttpPost("vehicles")]
    public async Task<ActionResult<VehicleResponse>> AddVehicle(VehicleRequest request, CancellationToken ct)
    {
        var vehicle = await profiles.AddVehicleAsync(request, ct);
        return CreatedAtAction(nameof(ListVehicles), null, vehicle);
    }

    [HttpPut("vehicles/{vehicleId:guid}")]
    public async Task<ActionResult<VehicleResponse>> UpdateVehicle(Guid vehicleId, VehicleRequest request, CancellationToken ct) =>
        Ok(await profiles.UpdateVehicleAsync(vehicleId, request, ct));

    [HttpDelete("vehicles/{vehicleId:guid}")]
    public async Task<IActionResult> DeleteVehicle(Guid vehicleId, CancellationToken ct)
    {
        await profiles.DeleteVehicleAsync(vehicleId, ct);
        return NoContent();
    }
}
