using GjejVend.Application.Identity;
using GjejVend.Domain.Identity;
using GjejVend.Infrastructure.Persistence;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace GjejVend.Api.Controllers;

[ApiController]
[Authorize]
[Route("api/admin/users")]
public sealed class AdminUsersController(IRoleAdminService users) : ControllerBase
{
    [HttpGet]
    public Task<PagedResult<AdminUserResponse>> Search([FromQuery] string? q, [FromQuery] PageRequest paging, CancellationToken ct) =>
        users.SearchAsync(q, paging, ct);

    [HttpPut("{userId:guid}/roles/{role}")]
    public Task<AdminUserResponse> Grant(Guid userId, Role role, CancellationToken ct) =>
        users.GrantAsync(userId, role, ct);

    [HttpDelete("{userId:guid}/roles/{role}")]
    public Task<AdminUserResponse> Revoke(Guid userId, Role role, CancellationToken ct) =>
        users.RevokeAsync(userId, role, ct);

    [HttpPut("{userId:guid}/suspension")]
    public Task<AdminUserResponse> Suspend(Guid userId, CancellationToken ct) =>
        users.SuspendAsync(userId, ct);

    [HttpDelete("{userId:guid}/suspension")]
    public Task<AdminUserResponse> Reactivate(Guid userId, CancellationToken ct) =>
        users.ReactivateAsync(userId, ct);
}
