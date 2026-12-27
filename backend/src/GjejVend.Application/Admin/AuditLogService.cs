using GjejVend.Application.Common;
using GjejVend.Domain.Moderation;
using GjejVend.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace GjejVend.Application.Admin;

public sealed record AuditLogQuery(
    Guid? ActorId, string? EntityType, Guid? EntityId, DateTime? From, DateTime? To, int Page = 1, int PageSize = 50);

public sealed record AuditLogItem(
    Guid Id, Guid? ActorId, string Action, string EntityType, Guid? EntityId, string Metadata, DateTime CreatedAt);

public interface IAuditLogService
{
    Task<PagedResult<AuditLogItem>> ListAsync(AuditLogQuery query, CancellationToken ct = default);
}

public sealed class AuditLogService(GjejVendDbContext db, AccessGuard access) : IAuditLogService
{
    public async Task<PagedResult<AuditLogItem>> ListAsync(AuditLogQuery query, CancellationToken ct = default)
    {
        await access.RequireAdminAsync(ct);

        var logs = db.Set<AuditLog>().AsNoTracking().AsQueryable();
        if (query.ActorId is { } actor) logs = logs.Where(l => l.ActorId == actor);
        if (!string.IsNullOrWhiteSpace(query.EntityType)) logs = logs.Where(l => l.EntityType == query.EntityType);
        if (query.EntityId is { } entity) logs = logs.Where(l => l.EntityId == entity);
        if (query.From is { } from) logs = logs.Where(l => l.CreatedAt >= from);
        if (query.To is { } to) logs = logs.Where(l => l.CreatedAt < to);

        return await logs.OrderByDescending(l => l.CreatedAt).ThenBy(l => l.Id).ToPageAsync(
            page => page.Select(l => new AuditLogItem(l.Id, l.ActorId, l.Action, l.EntityType, l.EntityId, l.Metadata, l.CreatedAt)),
            new PageRequest { Page = query.Page, PageSize = query.PageSize }, ct);
    }
}
