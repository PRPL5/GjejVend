using GjejVend.Domain.Identity;
using GjejVend.Domain.Listings;
using GjejVend.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace GjejVend.Infrastructure.Identity;

public sealed record RoleUser(Guid Id, string? Email, string? FirstName, string? LastName, AccountStatus Status, IReadOnlyList<Role> Roles);

public interface IUserRoleRepository
{
    Task<IReadOnlyList<Role>> GetRolesAsync(Guid userId, CancellationToken ct = default);

    Task<IReadOnlyList<RoleUser>> SearchUsersAsync(string? query, int limit, CancellationToken ct = default);

    Task<RoleUser?> FindUserAsync(Guid userId, CancellationToken ct = default);

    Task GrantAsync(Guid userId, Role role, Guid grantedBy, CancellationToken ct = default);

    Task RevokeAsync(Guid userId, Role role, CancellationToken ct = default);

    Task SuspendAsync(Guid userId, CancellationToken ct = default);

    Task ReactivateAsync(Guid userId, CancellationToken ct = default);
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
            .Select(p => new { p.Id, p.Email, p.FirstName, p.LastName, p.Status })
            .ToListAsync(ct);
        var ids = found.Select(p => p.Id).ToList();
        var roles = await db.Set<UserRole>().AsNoTracking()
            .Where(r => ids.Contains(r.UserId))
            .Select(r => new { r.UserId, r.Role })
            .ToListAsync(ct);

        return found
            .Select(p => new RoleUser(p.Id, p.Email, p.FirstName, p.LastName, p.Status,
                roles.Where(r => r.UserId == p.Id).Select(r => r.Role).Order().ToList()))
            .ToList();
    }

    public async Task<RoleUser?> FindUserAsync(Guid userId, CancellationToken ct = default)
    {
        var profile = await db.Set<Profile>().AsNoTracking()
            .Where(p => p.Id == userId && p.Status != AccountStatus.Deleted)
            .Select(p => new { p.Id, p.Email, p.FirstName, p.LastName, p.Status })
            .FirstOrDefaultAsync(ct);
        if (profile is null) return null;
        var roles = await GetRolesAsync(userId, ct);
        return new RoleUser(profile.Id, profile.Email, profile.FirstName, profile.LastName, profile.Status, roles.Order().ToList());
    }

    public async Task GrantAsync(Guid userId, Role role, Guid grantedBy, CancellationToken ct = default)
    {
        if (await db.Set<UserRole>().AnyAsync(r => r.UserId == userId && r.Role == role, ct)) return;
        db.Add(new UserRole { UserId = userId, Role = role, GrantedBy = grantedBy });
        await db.SaveChangesAsync(ct);
    }

    public Task RevokeAsync(Guid userId, Role role, CancellationToken ct = default) =>
        InTransactionAsync(async () =>
        {
            await db.Set<UserRole>().Where(r => r.UserId == userId && r.Role == role).ExecuteDeleteAsync(ct);
            if (role == Role.Provider) await UnpublishLotsAsync(userId, ct);
        }, ct);

    public Task SuspendAsync(Guid userId, CancellationToken ct = default) =>
        InTransactionAsync(async () =>
        {
            await SetStatusAsync(userId, AccountStatus.Suspended, ct);
            await UnpublishLotsAsync(userId, ct);
        }, ct);

    public Task ReactivateAsync(Guid userId, CancellationToken ct = default) =>
        SetStatusAsync(userId, AccountStatus.Active, ct);

    private Task<int> SetStatusAsync(Guid userId, AccountStatus status, CancellationToken ct) =>
        db.Set<Profile>()
            .Where(p => p.Id == userId && p.Status != AccountStatus.Deleted)
            .ExecuteUpdateAsync(s => s.SetProperty(p => p.Status, status), ct);

    private Task<int> UnpublishLotsAsync(Guid ownerId, CancellationToken ct) =>
        db.Set<ParkingLocation>()
            .Where(l => l.ListingStatus == ListingStatus.Published
                && db.Set<ParkingProvider>().Any(p => p.Id == l.ProviderId && p.OwnerId == ownerId))
            .ExecuteUpdateAsync(s => s.SetProperty(l => l.ListingStatus, ListingStatus.Draft), ct);

    private Task InTransactionAsync(Func<Task> change, CancellationToken ct) =>
        db.Database.CreateExecutionStrategy().ExecuteAsync(async () =>
        {
            await using var transaction = await db.Database.BeginTransactionAsync(ct);
            await change();
            await transaction.CommitAsync(ct);
        });
}
