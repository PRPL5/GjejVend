using GjejVend.Domain.Moderation;
using GjejVend.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace GjejVend.Infrastructure.Listings;

/// <summary>
/// The owner's side of verification_requests for lots: M1 creates the request when a lot is submitted,
/// the M3 admin queue (VerificationService) reviews it.
/// </summary>
public interface IReviewRepository
{
    Task<bool> HasPendingRequestAsync(Guid locationId, CancellationToken ct = default);

    /// <summary>The newest verification request of a lot, or null if it was never submitted.</summary>
    Task<VerificationRequest?> LatestRequestAsync(Guid locationId, CancellationToken ct = default);

    void AddRequest(VerificationRequest request);

    Task SaveChangesAsync(CancellationToken ct = default);
}

public sealed class ReviewRepository(GjejVendDbContext db) : IReviewRepository
{
    public Task<bool> HasPendingRequestAsync(Guid locationId, CancellationToken ct = default) =>
        db.Set<VerificationRequest>().AnyAsync(v => v.LocationId == locationId && v.Status == VerificationRequestStatus.Pending, ct);

    public Task<VerificationRequest?> LatestRequestAsync(Guid locationId, CancellationToken ct = default) =>
        db.Set<VerificationRequest>().AsNoTracking()
            .Where(v => v.LocationId == locationId)
            .OrderByDescending(v => v.CreatedAt)
            .FirstOrDefaultAsync(ct);

    public void AddRequest(VerificationRequest request) => db.Add(request);

    public Task SaveChangesAsync(CancellationToken ct = default) => db.SaveChangesAsync(ct);
}
