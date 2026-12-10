using GjejVend.Application.Listings;
using GjejVend.Domain.Identity;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace GjejVend.Api.Controllers.Listings;

[ApiController]
[Authorize]
[Route("api")]
public sealed class FeaturesController(IFeatureService features) : ControllerBase
{
    [HttpGet("amenities")]
    [AllowAnonymous]
    public async Task<ActionResult<IReadOnlyList<AmenityResponse>>> Amenities(CancellationToken ct) =>
        Ok(await features.ListAmenitiesAsync(ct));

    [HttpGet("listings/{locationId:guid}/features")]
    public async Task<ActionResult<LotFeaturesResponse>> Get(Guid locationId, CancellationToken ct) =>
        Ok(await features.GetAsync(locationId, ct));

    [HttpPut("listings/{locationId:guid}/amenities")]
    public async Task<ActionResult<LotFeaturesResponse>> SetAmenities(Guid locationId, IReadOnlyList<string> codes, CancellationToken ct) =>
        Ok(await features.SetAmenitiesAsync(locationId, codes, ct));

    [HttpPut("listings/{locationId:guid}/vehicle-types")]
    public async Task<ActionResult<LotFeaturesResponse>> SetVehicleTypes(Guid locationId, IReadOnlyList<VehicleType> types, CancellationToken ct) =>
        Ok(await features.SetVehicleTypesAsync(locationId, types, ct));
}
