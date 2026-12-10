using System.Text.RegularExpressions;
using GjejVend.Application.Common;
using GjejVend.Domain.Listings;
using GjejVend.Infrastructure.Listings;
using ConflictException = GjejVend.Domain.Common.ConflictException;

namespace GjejVend.Application.Listings;

public sealed record PhotoRequest(string StoragePath);

public sealed record PhotoResponse(Guid Id, string StoragePath, int SortOrder, bool IsPrimary);

public interface IPhotoService
{
    Task<IReadOnlyList<PhotoResponse>> ListAsync(Guid locationId, CancellationToken ct = default);

    Task<PhotoResponse> AddAsync(Guid locationId, PhotoRequest request, CancellationToken ct = default);

    Task<IReadOnlyList<PhotoResponse>> ReorderAsync(Guid locationId, IReadOnlyList<Guid> photoIds, CancellationToken ct = default);

    Task<IReadOnlyList<PhotoResponse>> SetPrimaryAsync(Guid locationId, Guid photoId, CancellationToken ct = default);

    Task DeleteAsync(Guid locationId, Guid photoId, CancellationToken ct = default);
}

public sealed partial class PhotoService(IPhotoRepository photos, IListingRepository listings, IListingOwnership ownership) : IPhotoService
{
    public const int MaxPhotos = 10;

    public async Task<IReadOnlyList<PhotoResponse>> ListAsync(Guid locationId, CancellationToken ct = default)
    {
        var location = await listings.FindByIdAsync(locationId, ct) ?? throw new NotFoundException("Parking lot not found.");
        if (location.ListingStatus != ListingStatus.Published)
            await ownership.RequireOwnedLotAsync(locationId, ct);
        return await ReadAsync(locationId, ct);
    }

    public async Task<PhotoResponse> AddAsync(Guid locationId, PhotoRequest request, CancellationToken ct = default)
    {
        await ownership.RequireOwnedLotAsync(locationId, ct);
        var path = request.StoragePath?.Trim() ?? "";
        var folder = path.Split('/')[0];
        if (!string.Equals(folder, locationId.ToString(), StringComparison.OrdinalIgnoreCase) || !FileName().IsMatch(path[(folder.Length)..]))
            throw new BusinessRuleException($"The photo path must look like '{locationId}/name.jpg' (jpg, jpeg, png or webp).");

        var existing = await photos.ListPhotosAsync(locationId, ct);
        if (existing.Count >= MaxPhotos)
            throw new BusinessRuleException($"A lot can have at most {MaxPhotos} photos.");
        if (await photos.PhotoPathExistsAsync(path, ct))
            throw new ConflictException("photo_already_added", "This photo is already added.");

        var photo = new ParkingPhoto
        {
            LocationId = locationId,
            StoragePath = path,
            SortOrder = existing.Count == 0 ? 0 : existing.Max(p => p.SortOrder) + 1,
            IsPrimary = existing.Count == 0,
        };
        photos.AddPhoto(photo);
        await photos.SaveChangesAsync(ct);
        return ToResponse(photo);
    }

    public async Task<IReadOnlyList<PhotoResponse>> ReorderAsync(Guid locationId, IReadOnlyList<Guid> photoIds, CancellationToken ct = default)
    {
        await ownership.RequireOwnedLotAsync(locationId, ct);
        var current = await photos.ListPhotosAsync(locationId, ct);
        if (photoIds.Count != current.Count || photoIds.Distinct().Count() != current.Count || current.Any(p => !photoIds.Contains(p.Id)))
            throw new BusinessRuleException("Send every photo of the lot exactly once, in the new order.");

        for (var i = 0; i < photoIds.Count; i++)
        {
            var photo = await photos.FindPhotoAsync(locationId, photoIds[i], ct);
            photo!.SortOrder = i;
        }
        await photos.SaveChangesAsync(ct);
        return await ReadAsync(locationId, ct);
    }

    public async Task<IReadOnlyList<PhotoResponse>> SetPrimaryAsync(Guid locationId, Guid photoId, CancellationToken ct = default)
    {
        await ownership.RequireOwnedLotAsync(locationId, ct);
        _ = await photos.FindPhotoAsync(locationId, photoId, ct) ?? throw new NotFoundException("Photo not found.");
        await photos.SetPrimaryPhotoAsync(locationId, photoId, ct);
        return await ReadAsync(locationId, ct);
    }

    public async Task DeleteAsync(Guid locationId, Guid photoId, CancellationToken ct = default)
    {
        await ownership.RequireOwnedLotAsync(locationId, ct);
        var photo = await photos.FindPhotoAsync(locationId, photoId, ct) ?? throw new NotFoundException("Photo not found.");
        photos.RemovePhoto(photo);
        await photos.SaveChangesAsync(ct);

        if (photo.IsPrimary && (await photos.ListPhotosAsync(locationId, ct)) is [var next, ..])
            await photos.SetPrimaryPhotoAsync(locationId, next.Id, ct);
    }

    private async Task<IReadOnlyList<PhotoResponse>> ReadAsync(Guid locationId, CancellationToken ct) =>
        (await photos.ListPhotosAsync(locationId, ct)).Select(ToResponse).ToList();

    private static PhotoResponse ToResponse(ParkingPhoto p) => new(p.Id, p.StoragePath, p.SortOrder, p.IsPrimary);

    [GeneratedRegex(@"^/[A-Za-z0-9][A-Za-z0-9._-]{0,99}\.(jpe?g|png|webp)$", RegexOptions.IgnoreCase)]
    private static partial Regex FileName();
}
