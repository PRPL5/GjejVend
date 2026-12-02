using GjejVend.Application.Common;
using ConflictException = GjejVend.Domain.Common.ConflictException;
using GjejVend.Domain.Identity;
using GjejVend.Domain.Listings;
using GjejVend.Infrastructure.Listings;

namespace GjejVend.Application.Listings;

/// <summary>A single numbered space in a lot sold per space. Sizes are in centimetres and optional.</summary>
public sealed record SpaceRequest(
    string Label,
    VehicleType VehicleType = VehicleType.Car,
    bool IsCovered = false,
    bool IsAccessible = false,
    bool HasEvCharger = false,
    int? LengthCm = null,
    int? WidthCm = null,
    int? HeightLimitCm = null,
    SpaceStatus Status = SpaceStatus.Active);

public sealed record SpaceResponse(
    Guid Id,
    string Label,
    VehicleType VehicleType,
    bool IsCovered,
    bool IsAccessible,
    bool HasEvCharger,
    int? LengthCm,
    int? WidthCm,
    int? HeightLimitCm,
    SpaceStatus Status);

/// <summary>The owner's numbered spaces (M1). Only for lots with inventory mode Spaces.</summary>
public interface ISpaceService
{
    Task<IReadOnlyList<SpaceResponse>> ListAsync(Guid locationId, CancellationToken ct = default);

    /// <summary>
    /// Adds a space. Pre: own lot sold per space, label 1-20 characters and unique in the lot, sizes &gt; 0.
    /// Post: an active space counts towards free capacity (location_free_capacity) straight away.
    /// </summary>
    Task<SpaceResponse> AddAsync(Guid locationId, SpaceRequest request, CancellationToken ct = default);

    /// <summary>Changes a space. Setting Status to OutOfService takes it out of search and booking.</summary>
    Task<SpaceResponse> UpdateAsync(Guid locationId, Guid spaceId, SpaceRequest request, CancellationToken ct = default);

    /// <summary>Soft deletes a space; past bookings keep pointing to it.</summary>
    Task DeleteAsync(Guid locationId, Guid spaceId, CancellationToken ct = default);
}

public sealed class SpaceService(ISpaceRepository spaces, IListingOwnership ownership, TimeProvider clock) : ISpaceService
{
    public const int MaxLabelLength = 20;

    public async Task<IReadOnlyList<SpaceResponse>> ListAsync(Guid locationId, CancellationToken ct = default)
    {
        await ownership.RequireOwnedLotAsync(locationId, ct);
        return (await spaces.ListAsync(locationId, ct)).Select(ToResponse).ToList();
    }

    public async Task<SpaceResponse> AddAsync(Guid locationId, SpaceRequest request, CancellationToken ct = default)
    {
        await RequireSpacesLotAsync(locationId, ct);
        var label = await ValidateAsync(locationId, request, null, ct);

        var space = new ParkingSpace { LocationId = locationId, Label = label };
        Apply(space, request, label);
        spaces.Add(space);
        await spaces.SaveChangesAsync(ct);
        return ToResponse(space);
    }

    public async Task<SpaceResponse> UpdateAsync(Guid locationId, Guid spaceId, SpaceRequest request, CancellationToken ct = default)
    {
        await RequireSpacesLotAsync(locationId, ct);
        var space = await spaces.FindAsync(locationId, spaceId, ct) ?? throw new NotFoundException("Space not found.");
        var label = await ValidateAsync(locationId, request, spaceId, ct);

        Apply(space, request, label);
        await spaces.SaveChangesAsync(ct);
        return ToResponse(space);
    }

    public async Task DeleteAsync(Guid locationId, Guid spaceId, CancellationToken ct = default)
    {
        await ownership.RequireOwnedLotAsync(locationId, ct);
        var space = await spaces.FindAsync(locationId, spaceId, ct) ?? throw new NotFoundException("Space not found.");
        space.DeletedAt = clock.GetUtcNow().UtcDateTime;
        await spaces.SaveChangesAsync(ct);
    }

    private async Task RequireSpacesLotAsync(Guid locationId, CancellationToken ct)
    {
        var lot = await ownership.RequireOwnedLotAsync(locationId, ct);
        if (lot.InventoryMode != InventoryMode.Spaces)
            throw new BusinessRuleException("This lot is sold by capacity. Switch it to per-space inventory to add spaces.");
    }

    private async Task<string> ValidateAsync(Guid locationId, SpaceRequest request, Guid? spaceId, CancellationToken ct)
    {
        var label = request.Label?.Trim() ?? "";
        if (label.Length is 0 or > MaxLabelLength)
            throw new BusinessRuleException($"The label must have 1 to {MaxLabelLength} characters.");
        if (!Enum.IsDefined(request.VehicleType) || !Enum.IsDefined(request.Status))
            throw new BusinessRuleException("Unknown vehicle type or status.");
        if (request.LengthCm <= 0 || request.WidthCm <= 0 || request.HeightLimitCm <= 0)
            throw new BusinessRuleException("Sizes must be greater than 0.");
        if (await spaces.LabelTakenAsync(locationId, label, spaceId, ct))
            throw new ConflictException("space_label_taken", $"This lot already has a space labelled '{label}'.");
        return label;
    }

    private static void Apply(ParkingSpace space, SpaceRequest request, string label)
    {
        space.Label = label;
        space.VehicleType = request.VehicleType;
        space.IsCovered = request.IsCovered;
        space.IsAccessible = request.IsAccessible;
        space.HasEvCharger = request.HasEvCharger;
        space.LengthCm = request.LengthCm;
        space.WidthCm = request.WidthCm;
        space.HeightLimitCm = request.HeightLimitCm;
        space.Status = request.Status;
    }

    private static SpaceResponse ToResponse(ParkingSpace s) =>
        new(s.Id, s.Label, s.VehicleType, s.IsCovered, s.IsAccessible, s.HasEvCharger, s.LengthCm, s.WidthCm, s.HeightLimitCm, s.Status);
}
