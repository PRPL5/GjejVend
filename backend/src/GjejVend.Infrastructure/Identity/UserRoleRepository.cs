using GjejVend.Domain.Identity;
using GjejVend.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace GjejVend.Infrastructure.Identity;

public sealed record RoleUser(Guid Id, string? Email, string? FirstName, string? LastName, IReadOnlyList<Role> Roles);

public interface IUserRoleRepository
{
    Task<IReadOnlyList<Role>> GetRolesAsync(Guid userId, CancellationToken ct = default);

    Task<IReadOnlyList<RoleUser>> SearchUsersAsync(string? query, int limit, CancellationToken ct = default);

    Task<RoleUser?> FindUserAsync(Guid userId, CancellationToken ct = default);

    Task GrantAsync(Guid userId, Role role, Guid grantedBy, CancellationToken ct = default);

    Task RevokeAsync(Guid userId, Role role, CancellationToken ct = default);
}

public sealed class UserRoleRepository(GjejVendDbContext db) : IUserRoleRepository
{
    public async Task<IReadOnlyList<Role>> GetRolesAsync(Guid userId, CancellationToken ct = default) =>
        await db.Set<UserRole>()
            .Where(r => r.UserId == userId)
            .Select(r => r.Role)
            .ToListAsync(ct);

    public async Task<IReadOnlyList<RoleUser>> SearchUsersAsync(string? query, int limit, CancellationToken ct = default)
    {
        var profiles = db.Set<Profile>().AsNoTracking().Where(p => p.Status != AccountStatus.Deleted);
        if (!string.IsNullOrWhiteSpace(query))
        {
            var pattern = $"%{query.Trim()}%";
            profiles = profiles.Where(p => EF.Functions.ILike(p.Email ?? "", pattern)
                || EF.Functions.ILike(p.FirstName ?? "", pattern)
                || EF.Functions.ILike(p.LastName ?? "", pattern));
        }

        var found = await profiles
            .OrderBy(p => p.Email)
            .Take(limit)
            .Select(p => new { p.Id, p.Email, p.FirstName, p.LastName })
            .ToListAsync(ct);
        var ids = found.Select(p => p.Id).ToList();
        var roles = await db.Set<UserRole>().AsNoTracking()
            .Where(r => ids.Contains(r.UserId))
            .Select(r => new { r.UserId, r.Role })
            .ToListAsync(ct);

        return found
            .Select(p => new RoleUser(p.Id, p.Email, p.FirstName, p.LastName,
                roles.Where(r => r.UserId == p.Id).Select(r => r.Role).Order().ToList()))
            .ToList();
    }

    public async Task<RoleUser?> FindUserAsync(Guid userId, CancellationToken ct = default)
    {
        var profile = await db.Set<Profile>().AsNoTracking()
            .Where(p => p.Id == userId && p.Status != AccountStatus.Deleted)
            .Select(p => new { p.Id, p.Email, p.FirstName, p.LastName })
            .FirstOrDefaultAsync(ct);
        if (profile is null) return null;
        var roles = await GetRolesAsync(userId, ct);
        return new RoleUser(profile.Id, profile.Email, profile.FirstName, profile.LastName, roles.Order().ToList());
    }

    public async Task GrantAsync(Guid userId, Role role, Guid grantedBy, CancellationToken ct = default)
    {
        if (await db.Set<UserRole>().AnyAsync(r => r.UserId == userId && r.Role == role, ct)) return;
        db.Add(new UserRole { UserId = userId, Role = role, GrantedBy = grantedBy });
        await db.SaveChangesAsync(ct);
    }

    public Task RevokeAsync(Guid userId, Role role, CancellationToken ct = default) =>
        db.Set<UserRole>().Where(r => r.UserId == userId && r.Role == role).ExecuteDeleteAsync(ct);
}
