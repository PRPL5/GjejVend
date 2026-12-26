using GjejVend.Application.Payments;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace GjejVend.Api.Controllers;

[ApiController]
[Authorize]
[Route("api/payments/test-checkout/{reference}")]
public sealed class TestCheckoutController(ITestCheckoutService checkout) : ControllerBase
{
    [HttpGet]
    public async Task<ActionResult<TestCheckoutDetails>> Get(string reference, CancellationToken ct)
        => Ok(await checkout.GetAsync(reference, ct));

    [HttpPost("pay")]
    public async Task<ActionResult<TestCheckoutDetails>> Pay(string reference, CancellationToken ct)
        => Ok(await checkout.PayAsync(reference, ct));
}
