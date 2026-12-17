using GjejVend.Application.Identity;
using GjejVend.Domain.Identity;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace GjejVend.Api.Controllers;

[ApiController]
[Authorize]
[Route("api/admin/users")]
public sealed class AdminUsersController(IRoleAdminService users) : ControllerBase
{
    [HttpGet]
    public Task<IReadOnlyList<AdminUserResponse>> Search([FromQuery] string? q, CancellationToken ct) =>
        users.SearchAsync(q, ct);

    [HttpPut("{userId:guid}/roles/{role}")]
    public Task<AdminUserResponse> Grant(Guid userId, Role role, CancellationToken ct) =>
        users.GrantAsync(userId, role, ct);

    [HttpDelete("{userId:guid}/roles/{role}")]
    public Task<AdminUserResponse> Revoke(Guid userId, Role role, CancellationToken ct) =>
        users.RevokeAsync(userId, role, ct);
}
