using GjejVend.Application.Common;
using GjejVend.Application.Listings;
using GjejVend.Domain.Engagement;
using GjejVend.Domain.Identity;
using GjejVend.Domain.Listings;
using GjejVend.Domain.Moderation;
using GjejVend.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using ListingVerification = GjejVend.Domain.Listings.VerificationStatus;

namespace GjejVend.Application.Admin;

public sealed record VerificationItem(
    Guid Id, string TargetType, Guid TargetId, string TargetName, Guid SubmittedBy,
    IReadOnlyList<string> DocumentPaths, string Status, string? ReviewNotes, DateTime CreatedAt, DateTime? ReviewedAt);

public interface IVerificationService
{
    Task<PagedResult<VerificationItem>> ListAsync(VerificationRequestStatus? status, PageRequest paging, CancellationToken ct = default);

    Task<VerificationItem> ReviewAsync(Guid requestId, bool approve, string? notes, CancellationToken ct = default);
}

public sealed class VerificationService(GjejVendDbContext db, AccessGuard access, IListingModeration moderation, TimeProvider clock) : IVerificationService
{
    public async Task<PagedResult<VerificationItem>> ListAsync(VerificationRequestStatus? status, PageRequest paging, CancellationToken ct = default)
    {
        await access.RequireAdminAsync(ct);
        var requests = await db.Set<VerificationRequest>().AsNoTracking()
            .Where(v => status == null || v.Status == status)
            .OrderBy(v => v.CreatedAt).ThenBy(v => v.Id)
            .ToPageAsync(paging, ct);
        return new PagedResult<VerificationItem>(
            await ToItemsAsync(requests.Items, ct), requests.Page, requests.PageSize, requests.Total);
    }

    public async Task<VerificationItem> ReviewAsync(Guid requestId, bool approve, string? notes, CancellationToken ct = default)
    {
        var adminId = await access.RequireAdminAsync(ct);
        var request = await db.Set<VerificationRequest>().FirstOrDefaultAsync(v => v.Id == requestId, ct)
                      ?? throw new NotFoundException("Verification request not found.");

        if (request.Status != VerificationRequestStatus.Pending)
            throw new BusinessRuleException("This request was already reviewed.");
        if (!approve && string.IsNullOrWhiteSpace(notes))
            throw new BusinessRuleException("Tell the owner why the request was rejected.");
        if (approve && !await IsActiveOwnerAsync(request.SubmittedBy, ct))
            throw new BusinessRuleException("This owner is suspended or no longer an owner, so the request cannot be approved.");

        request.Status = approve ? VerificationRequestStatus.Approved : VerificationRequestStatus.Rejected;
        request.ReviewerId = adminId;
        request.ReviewNotes = notes?.Trim();
        request.ReviewedAt = clock.GetUtcNow().UtcDateTime;

        var targetName = await ApplyDecisionAsync(request, approve, ct);

        db.Set<Notification>().Add(new Notification
        {
            Id = Guid.NewGuid(),
            UserId = request.SubmittedBy,
            Type = approve ? "verification_approved" : "verification_rejected",
            Title = approve ? $"{targetName} was approved" : $"{targetName} was not approved",
            Body = approve ? "Your verification request was approved." : request.ReviewNotes!,
            EntityType = "verification_request",
            EntityId = request.Id,
        });

        if (request.LocationId is { } locationId)
        {
            if (approve) await moderation.PublishAsync(locationId, ct);
            else await moderation.RejectAsync(locationId, ct);
        }
        else
        {
            await db.SaveChangesAsync(ct);
        }

        return (await ToItemsAsync([request], ct))[0];
    }

    private Task<bool> IsActiveOwnerAsync(Guid userId, CancellationToken ct) =>
        db.Set<UserRole>().AnyAsync(r => r.UserId == userId && r.Role == Role.Provider
            && db.Set<Profile>().Any(p => p.Id == userId && p.Status == AccountStatus.Active), ct);

    private async Task<string> ApplyDecisionAsync(VerificationRequest request, bool approve, CancellationToken ct)
    {
        var decision = approve ? ListingVerification.Verified : ListingVerification.Rejected;

        if (request.ProviderId is { } providerId)
        {
            var provider = await db.Set<ParkingProvider>().FirstOrDefaultAsync(p => p.Id == providerId, ct)
                           ?? throw new NotFoundException("Provider not found.");
            provider.VerificationStatus = decision;
            return provider.DisplayName;
        }

        var locationId = request.LocationId ?? throw new BusinessRuleException("The request has no target.");
        return await db.Set<ParkingLocation>().AsNoTracking()
                   .Where(l => l.Id == locationId)
                   .Select(l => l.Name)
                   .FirstOrDefaultAsync(ct)
               ?? throw new NotFoundException("Parking lot not found.");
    }

    private async Task<IReadOnlyList<VerificationItem>> ToItemsAsync(IReadOnlyList<VerificationRequest> requests, CancellationToken ct)
    {
        var providerIds = requests.Where(r => r.ProviderId != null).Select(r => r.ProviderId!.Value).ToList();
        var locationIds = requests.Where(r => r.LocationId != null).Select(r => r.LocationId!.Value).ToList();

        var providers = await db.Set<ParkingProvider>().AsNoTracking().Where(p => providerIds.Contains(p.Id))
            .Select(p => new { p.Id, p.DisplayName })
            .ToDictionaryAsync(p => p.Id, p => p.DisplayName, ct);
        var locations = await db.Set<ParkingLocation>().AsNoTracking().Where(l => locationIds.Contains(l.Id))
            .Select(l => new { l.Id, l.Name })
            .ToDictionaryAsync(l => l.Id, l => l.Name, ct);

        return requests.Select(r => r.ProviderId is { } providerId
                ? ToItem(r, "provider", providerId, providers.GetValueOrDefault(providerId, "Unknown provider"))
                : ToItem(r, "lot", r.LocationId!.Value, locations.GetValueOrDefault(r.LocationId!.Value, "Unknown lot")))
            .ToList();
    }

    private static VerificationItem ToItem(VerificationRequest r, string type, Guid targetId, string name)
        => new(r.Id, type, targetId, name, r.SubmittedBy, r.DocumentPaths.ToList(), r.Status.ToString(),
            r.ReviewNotes, r.CreatedAt, r.ReviewedAt);
}
