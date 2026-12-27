using GjejVend.Domain.Listings;
using GjejVend.Domain.Reviews;
using GjejVend.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace GjejVend.Infrastructure.Bookings;

public interface IReviewRepository
{
    Task<Review> AddAsync(Review review, CancellationToken cancellationToken);

    Task<Review?> FindAsync(Guid reviewId, CancellationToken cancellationToken);

    Task SaveAsync(CancellationToken cancellationToken);

    Task<PagedResult<OwnerReviewView>> ListForOwnerAsync(Guid ownerId, PageRequest paging, CancellationToken cancellationToken);

    Task<PagedResult<LocationReviewView>> ListForLocationAsync(Guid locationId, PageRequest paging, CancellationToken cancellationToken);
}

public sealed record OwnerReviewView(
    Guid Id,
    Guid LocationId,
    string LocationName,
    int Rating,
    string? Comment,
    string? ProviderResponse,
    DateTime? RespondedAt,
    DateTime CreatedAt);

public sealed record LocationReviewView(
    Guid Id,
    int Rating,
    string? Comment,
    string? ProviderResponse,
    DateTime CreatedAt);

internal sealed class ReviewRepository(GjejVendDbContext context) : IReviewRepository
{
    private IQueryable<Review> Reviews => context.Set<Review>();

    public async Task<Review> AddAsync(Review review, CancellationToken cancellationToken)
    {
        context.Add(review);
        try
        {
            await DatabaseErrors.GuardAsync(() => context.SaveChangesAsync(cancellationToken));
            return review;
        }
        catch
        {
            context.Entry(review).State = EntityState.Detached;
            throw;
        }
    }

    public Task<Review?> FindAsync(Guid reviewId, CancellationToken cancellationToken) =>
        Reviews.SingleOrDefaultAsync(r => r.Id == reviewId, cancellationToken);

    public Task SaveAsync(CancellationToken cancellationToken) =>
        DatabaseErrors.GuardAsync(() => context.SaveChangesAsync(cancellationToken));

    public Task<PagedResult<OwnerReviewView>> ListForOwnerAsync(Guid ownerId, PageRequest paging, CancellationToken cancellationToken) =>
        Reviews
            .Join(context.Set<ParkingLocation>(), r => r.LocationId, l => l.Id, (r, l) => new { Review = r, Location = l })
            .Join(context.Set<ParkingProvider>().Where(p => p.OwnerId == ownerId), x => x.Location.ProviderId, p => p.Id, (x, _) => x)
            .OrderByDescending(x => x.Review.CreatedAt).ThenBy(x => x.Review.Id)
            .ToPageAsync(
                page => page.Select(x => new OwnerReviewView(
                    x.Review.Id,
                    x.Location.Id,
                    x.Location.Name,
                    x.Review.Rating,
                    x.Review.Comment,
                    x.Review.ProviderResponse,
                    x.Review.RespondedAt,
                    x.Review.CreatedAt)),
                paging,
                cancellationToken);

    public Task<PagedResult<LocationReviewView>> ListForLocationAsync(Guid locationId, PageRequest paging, CancellationToken cancellationToken) =>
        Reviews
            .Where(r => r.LocationId == locationId && r.Status == ReviewStatus.Published)
            .OrderByDescending(r => r.CreatedAt).ThenBy(r => r.Id)
            .ToPageAsync(
                page => page.Select(r => new LocationReviewView(r.Id, r.Rating, r.Comment, r.ProviderResponse, r.CreatedAt)),
                paging,
                cancellationToken);
}
