using ConflictException = GjejVend.Domain.Common.ConflictException;
using GjejVend.Application.Common;
using GjejVend.Domain.Listings;
using GjejVend.Infrastructure.Listings;
using GjejVend.Infrastructure.Persistence;

namespace GjejVend.Application.Listings;

public sealed record ListingResponse(
    Guid Id,
    string Name,
    string Slug,
    string? Description,
    string AddressLine,
    string? Neighbourhood,
    string City,
    string? PostalCode,
    decimal Latitude,
    decimal Longitude,
    ParkingType ParkingType,
    InventoryMode InventoryMode,
    int TotalCapacity,
    string? ArrivalInstructions,
    string? AccessInstructions,
    string? ContactPhone,
    ListingStatus ListingStatus,
    VerificationStatus VerificationStatus,
    DateTime CreatedAt,
    DateTime UpdatedAt);

public sealed record PublicListingResponse(
    Guid Id,
    string Name,
    string? Description,
    string AddressLine,
    string? Neighbourhood,
    string City,
    decimal Latitude,
    decimal Longitude,
    ParkingType ParkingType,
    int TotalCapacity,
    string? ArrivalInstructions);

public interface IListingService
{
    Task<PublicListingResponse> GetPublicAsync(Guid id, CancellationToken ct = default);

    Task<ListingResponse> CreateAsync(ListingRequest request, CancellationToken ct = default);

    Task<ListingResponse> GetMineAsync(Guid id, CancellationToken ct = default);

    Task<PagedResult<ListingResponse>> ListMineAsync(PageRequest paging, CancellationToken ct = default);

    Task<ListingResponse> UpdateAsync(Guid id, ListingRequest request, CancellationToken ct = default);

    Task DeleteAsync(Guid id, CancellationToken ct = default);
}

public sealed class ListingService(
    IListingRepository listings,
    IListingOwnership ownership,
    IParkingLocationFactory factory,
    TimeProvider clock) : IListingService
{
    public async Task<ListingResponse> CreateAsync(ListingRequest request, CancellationToken ct = default)
    {
        var provider = await ownership.RequireProviderAsync(ct);
        var location = await factory.CreateAsync(provider.Id, request, ct);
        listings.Add(location);
        await listings.SaveChangesAsync(ct);
        return ToResponse(location);
    }

    public async Task<PublicListingResponse> GetPublicAsync(Guid id, CancellationToken ct = default)
    {
        var l = await listings.FindByIdAsync(id, ct);
        if (l is null || l.ListingStatus != ListingStatus.Published)
            throw new NotFoundException("Parking lot not found.");
        return new PublicListingResponse(
            l.Id, l.Name, l.Description, l.AddressLine, l.Neighbourhood, l.City,
            l.Latitude, l.Longitude, l.ParkingType, l.TotalCapacity, l.ArrivalInstructions);
    }

    public async Task<ListingResponse> GetMineAsync(Guid id, CancellationToken ct = default)
        => ToResponse(await ownership.RequireOwnedLotAsync(id, ct));

    public async Task<PagedResult<ListingResponse>> ListMineAsync(PageRequest paging, CancellationToken ct = default)
    {
        var provider = await ownership.RequireProviderAsync(ct);
        return (await listings.ListByProviderAsync(provider.Id, paging, ct)).Map(ToResponse);
    }

    public async Task<ListingResponse> UpdateAsync(Guid id, ListingRequest request, CancellationToken ct = default)
    {
        var location = await ownership.RequireOwnedLotAsync(id, ct);
        if (request.InventoryMode != location.InventoryMode)
            await RequireNoOpenBookingsAsync(id, ct);
        factory.Apply(location, request);
        await listings.SaveChangesAsync(ct);
        return ToResponse(location);
    }

    public async Task DeleteAsync(Guid id, CancellationToken ct = default)
    {
        var location = await ownership.RequireOwnedLotAsync(id, ct);
        await RequireNoOpenBookingsAsync(id, ct);
        location.DeletedAt = clock.GetUtcNow().UtcDateTime;
        await listings.SaveChangesAsync(ct);
    }

    private async Task RequireNoOpenBookingsAsync(Guid id, CancellationToken ct)
    {
        if (await listings.HasOpenBookingsAsync(id, clock.GetUtcNow().UtcDateTime, ct))
            throw new ConflictException("lot_has_open_bookings", "This lot still has current or upcoming bookings.");
    }

    private static ListingResponse ToResponse(ParkingLocation l) => new(
        l.Id, l.Name, l.Slug, l.Description, l.AddressLine, l.Neighbourhood, l.City, l.PostalCode,
        l.Latitude, l.Longitude, l.ParkingType, l.InventoryMode, l.TotalCapacity,
        l.ArrivalInstructions, l.AccessInstructions, l.ContactPhone,
        l.ListingStatus, l.VerificationStatus, l.CreatedAt, l.UpdatedAt);
}
