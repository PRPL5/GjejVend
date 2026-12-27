using GjejVend.Application.Common;
using GjejVend.Domain.Common;
using GjejVend.Domain.Identity;
using GjejVend.Infrastructure.Identity;

namespace GjejVend.Application.Identity;

public sealed record AdminUserResponse(Guid Id, string? Email, string? FirstName, string? LastName, AccountStatus Status, IReadOnlyList<Role> Roles);

public interface IRoleAdminService
{
    Task<IReadOnlyList<AdminUserResponse>> SearchAsync(string? query, CancellationToken ct = default);

    Task<AdminUserResponse> GrantAsync(Guid userId, Role role, CancellationToken ct = default);

    Task<AdminUserResponse> RevokeAsync(Guid userId, Role role, CancellationToken ct = default);

    Task<AdminUserResponse> SuspendAsync(Guid userId, CancellationToken ct = default);

    Task<AdminUserResponse> ReactivateAsync(Guid userId, CancellationToken ct = default);
}

public sealed class RoleAdminService(IUserRoleRepository roles, AccessGuard access) : IRoleAdminService
{
    private const int Limit = 50;

    public async Task<IReadOnlyList<AdminUserResponse>> SearchAsync(string? query, CancellationToken ct = default)
    {
        await access.RequireAdminAsync(ct);
        var users = await roles.SearchUsersAsync(query, Limit, ct);
        return users.Select(ToResponse).ToList();
    }

    public async Task<AdminUserResponse> GrantAsync(Guid userId, Role role, CancellationToken ct = default)
    {
        var adminId = await access.RequireAdminAsync(ct);
        RequireManagedRole(role);
        await RequireUserAsync(userId, ct);
        await roles.GrantAsync(userId, role, adminId, ct);
        return ToResponse((await roles.FindUserAsync(userId, ct))!);
    }

    public async Task<AdminUserResponse> RevokeAsync(Guid userId, Role role, CancellationToken ct = default)
    {
        var adminId = await access.RequireAdminAsync(ct);
        RequireManagedRole(role);
        if (role == Role.Admin && userId == adminId)
            throw new ConflictException("cannot_remove_own_admin", "You cannot remove your own admin role.");
        await RequireUserAsync(userId, ct);
        await roles.RevokeAsync(userId, role, ct);
        return ToResponse((await roles.FindUserAsync(userId, ct))!);
    }

    public async Task<AdminUserResponse> SuspendAsync(Guid userId, CancellationToken ct = default)
    {
        if (await access.RequireAdminAsync(ct) == userId)
            throw new ConflictException("cannot_suspend_self", "You cannot suspend your own account.");
        await RequireUserAsync(userId, ct);
        await roles.SuspendAsync(userId, ct);
        return ToResponse((await roles.FindUserAsync(userId, ct))!);
    }

    public async Task<AdminUserResponse> ReactivateAsync(Guid userId, CancellationToken ct = default)
    {
        await access.RequireAdminAsync(ct);
        await RequireUserAsync(userId, ct);
        await roles.ReactivateAsync(userId, ct);
        return ToResponse((await roles.FindUserAsync(userId, ct))!);
    }

    private static void RequireManagedRole(Role role)
    {
        if (role is not (Role.Admin or Role.Provider))
            throw new BusinessRuleException("Only the admin and provider roles can be changed.");
    }

    private async Task RequireUserAsync(Guid userId, CancellationToken ct)
    {
        if (await roles.FindUserAsync(userId, ct) is null)
            throw new Common.NotFoundException("User not found.");
    }

    private static AdminUserResponse ToResponse(RoleUser user) =>
        new(user.Id, user.Email, user.FirstName, user.LastName, user.Status, user.Roles);
}
