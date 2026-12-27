using GjejVend.Application.Payments;
using GjejVend.Domain.Payments;
using GjejVend.Infrastructure.Persistence;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace GjejVend.Api.Controllers;

public sealed record OnboardingRequest(Guid? ProviderId);

public sealed record RunPayoutsRequest(DateOnly PeriodStart, DateOnly PeriodEnd);

public sealed record RecordPayoutRequest(Guid ProviderId, DateOnly PeriodStart, DateOnly PeriodEnd, string Reference);

[ApiController]
[Authorize]
[Route("api/owner")]
public sealed class OwnerPayoutsController(IPayoutService payouts) : ControllerBase
{
    [HttpPost("stripe/onboarding")]
    public async Task<ActionResult<OnboardingLink>> StartOnboarding([FromBody] OnboardingRequest? request, CancellationToken ct)
        => Ok(await payouts.StartOnboardingAsync(request?.ProviderId, ct));

    [HttpGet("payouts")]
    public async Task<ActionResult<PagedResult<PayoutDto>>> List([FromQuery] PageRequest paging, CancellationToken ct)
        => Ok(await payouts.ListMineAsync(paging, ct));
}

[ApiController]
[Authorize]
[Route("api/admin/payouts")]
public sealed class AdminPayoutsController(IPayoutService payouts) : ControllerBase
{
    [HttpGet]
    public async Task<ActionResult<PagedResult<PayoutDto>>> List(
        [FromQuery] PayoutStatus? status, [FromQuery] PageRequest paging, CancellationToken ct)
        => Ok(await payouts.ListAsync(status, paging, ct));

    [HttpGet("balances")]
    public async Task<ActionResult<PagedResult<ProviderBalance>>> Balances([FromQuery] PageRequest paging, CancellationToken ct)
        => Ok(await payouts.BalancesAsync(paging, ct));

    [HttpPost("record")]
    public async Task<ActionResult<PayoutDto>> Record([FromBody] RecordPayoutRequest request, CancellationToken ct)
        => Ok(await payouts.RecordAsync(request.ProviderId, request.PeriodStart, request.PeriodEnd, request.Reference, ct));

    [HttpPost("run")]
    public async Task<ActionResult<IReadOnlyList<PayoutRunItem>>> Run([FromBody] RunPayoutsRequest request, CancellationToken ct)
        => Ok(await payouts.RunAsync(request.PeriodStart, request.PeriodEnd, ct));
}
