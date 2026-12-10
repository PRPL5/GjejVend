using System.Text.RegularExpressions;
using GjejVend.Application.Common;
using GjejVend.Domain.Listings;
using GjejVend.Domain.Moderation;
using GjejVend.Infrastructure.Listings;
using ConflictException = GjejVend.Domain.Common.ConflictException;

namespace GjejVend.Application.Listings;

public sealed record SubmitRequest(IReadOnlyList<string> DocumentPaths);

public sealed record ReviewStatusResponse(
    Guid LocationId,
    ListingStatus ListingStatus,
    VerificationStatus VerificationStatus,
    VerificationRequestStatus? RequestStatus,
    string? ReviewNotes,
    DateTime? SubmittedAt,
    DateTime? ReviewedAt,
    IReadOnlyList<string> DocumentPaths);

public interface IListingReviewService
{
    Task<ReviewStatusResponse> SubmitAsync(Guid locationId, SubmitRequest request, CancellationToken ct = default);

    Task<ReviewStatusResponse> GetStatusAsync(Guid locationId, CancellationToken ct = default);
}

public sealed partial class ListingReviewService(
    IReviewRepository reviews,
    IScheduleRepository schedule,
    IRateRepository rates,
    IListingOwnership ownership,
    AccessGuard access) : IListingReviewService
{
    public const int MaxDocuments = 5;

    public async Task<ReviewStatusResponse> SubmitAsync(Guid locationId, SubmitRequest request, CancellationToken ct = default)
    {
        var location = await ownership.RequireOwnedLotAsync(locationId, ct);
        var userId = access.RequireUser();

        switch (location.ListingStatus)
        {
            case ListingStatus.PendingReview:
                throw new ConflictException("listing_already_submitted", "This lot is already waiting for review.");
            case ListingStatus.Published:
                throw new BusinessRuleException("This lot is already published.");
            case ListingStatus.Suspended:
                throw new BusinessRuleException("This lot is suspended. An admin has to reopen it.");
        }
        if (await reviews.HasPendingRequestAsync(locationId, ct))
            throw new ConflictException("listing_already_submitted", "This lot is already waiting for review.");

        if ((await schedule.GetHoursAsync(locationId, ct)).Count == 0)
            throw new BusinessRuleException("Set the opening hours before submitting the lot.");
        if ((await rates.ListLotRatesAsync(locationId, ct)).Count == 0)
            throw new BusinessRuleException("Set a price before submitting the lot.");

        var documents = ValidateDocuments(request.DocumentPaths ?? [], userId);

        location.ListingStatus = ListingStatus.PendingReview;
        location.VerificationStatus = VerificationStatus.Pending;
        var verification = new VerificationRequest { LocationId = locationId, SubmittedBy = userId, DocumentPaths = documents };
        reviews.AddRequest(verification);
        await reviews.SaveChangesAsync(ct);

        return ToResponse(location, verification);
    }

    public async Task<ReviewStatusResponse> GetStatusAsync(Guid locationId, CancellationToken ct = default)
    {
        var location = await ownership.RequireOwnedLotAsync(locationId, ct);
        return ToResponse(location, await reviews.LatestRequestAsync(locationId, ct));
    }

    private static List<string> ValidateDocuments(IReadOnlyList<string> paths, Guid userId)
    {
        var documents = paths.Select(p => p?.Trim() ?? "").Distinct().ToList();
        if (documents.Count is 0 or > MaxDocuments)
            throw new BusinessRuleException($"Add 1 to {MaxDocuments} documents that prove you may rent out this lot.");

        var folder = $"{userId}/";
        foreach (var path in documents)
        {
            if (!path.StartsWith(folder, StringComparison.OrdinalIgnoreCase) || !DocumentName().IsMatch(path[folder.Length..]))
                throw new BusinessRuleException($"Each document must be in your folder, like '{folder}ownership.pdf' (pdf, jpg or png).");
        }
        return documents;
    }

    private static ReviewStatusResponse ToResponse(ParkingLocation location, VerificationRequest? request) =>
        new(location.Id, location.ListingStatus, location.VerificationStatus, request?.Status, request?.ReviewNotes,
            request?.CreatedAt, request?.ReviewedAt, request?.DocumentPaths.ToList() ?? []);

    [GeneratedRegex(@"^[A-Za-z0-9][A-Za-z0-9._-]{0,99}\.(pdf|jpe?g|png)$", RegexOptions.IgnoreCase)]
    private static partial Regex DocumentName();
}
