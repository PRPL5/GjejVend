using FluentValidation;
using GjejVend.Application.Common;
using GjejVend.Domain.Common;
using GjejVend.Domain.Identity;
using GjejVend.Infrastructure.Identity;
using GjejVend.Infrastructure.Persistence;
using NotFoundException = GjejVend.Application.Common.NotFoundException;
using System.Text.RegularExpressions;

namespace GjejVend.Application.Identity;

public sealed record ProfileRequest(
    string? FirstName,
    string? LastName,
    string? Phone,
    string? AvatarPath,
    Language PreferredLanguage,
    bool NotifyEmail,
    bool NotifyPush,
    bool NotifyBooking,
    bool NotifyMarketing);

public sealed record ProfileResponse(
    Guid Id,
    string? FirstName,
    string? LastName,
    string? Email,
    string? Phone,
    string? AvatarPath,
    Language PreferredLanguage,
    bool NotifyEmail,
    bool NotifyPush,
    bool NotifyBooking,
    bool NotifyMarketing);

public sealed record VehicleRequest(string Plate, VehicleType VehicleType, string? Label = null, bool IsDefault = false);

public sealed record VehicleResponse(Guid Id, string Plate, VehicleType VehicleType, string? Label, bool IsDefault);

internal sealed partial class ProfileRequestValidator : AbstractValidator<ProfileRequest>
{
    public ProfileRequestValidator()
    {
        RuleFor(r => r.FirstName).MaximumLength(80);
        RuleFor(r => r.LastName).MaximumLength(80);
        RuleFor(r => r.Phone).Matches(PhonePattern()).When(r => !string.IsNullOrWhiteSpace(r.Phone));
        RuleFor(r => r.PreferredLanguage).IsInEnum();
    }

    [GeneratedRegex(@"^\+?[0-9 ]{6,20}$")]
    private static partial Regex PhonePattern();
}

internal sealed partial class VehicleRequestValidator : AbstractValidator<VehicleRequest>
{
    public VehicleRequestValidator()
    {
        RuleFor(r => r.Plate).NotEmpty().Matches(PlatePattern());
        RuleFor(r => r.VehicleType).IsInEnum();
        RuleFor(r => r.Label).MaximumLength(40);
    }

    [GeneratedRegex("^[A-Za-z0-9][A-Za-z0-9 -]{1,14}$")]
    private static partial Regex PlatePattern();
}

public interface IProfileService
{
    Task<ProfileResponse> GetProfileAsync(CancellationToken ct = default);

    Task<ProfileResponse> UpdateProfileAsync(ProfileRequest request, CancellationToken ct = default);

    Task<PagedResult<VehicleResponse>> ListVehiclesAsync(PageRequest paging, CancellationToken ct = default);

    Task<VehicleResponse> AddVehicleAsync(VehicleRequest request, CancellationToken ct = default);

    Task<VehicleResponse> UpdateVehicleAsync(Guid vehicleId, VehicleRequest request, CancellationToken ct = default);

    Task DeleteVehicleAsync(Guid vehicleId, CancellationToken ct = default);

    Task DeleteAccountAsync(CancellationToken ct = default);

    Task<AccountStatus?> GetStatusAsync(Guid userId, CancellationToken ct = default);
}

public sealed partial class ProfileService(
    IProfileRepository profiles,
    AccessGuard access,
    IValidator<ProfileRequest> profileValidator,
    IValidator<VehicleRequest> vehicleValidator,
    TimeProvider clock) : IProfileService
{
    public async Task<ProfileResponse> GetProfileAsync(CancellationToken ct = default) =>
        ToResponse(await RequireProfileAsync(access.RequireUser(), ct));

    public async Task<ProfileResponse> UpdateProfileAsync(ProfileRequest request, CancellationToken ct = default)
    {
        await profileValidator.ValidateAndThrowAsync(request, ct);
        var userId = access.RequireUser();
        var profile = await RequireProfileAsync(userId, ct);

        var avatar = Clean(request.AvatarPath);
        if (avatar is not null && (!avatar.StartsWith($"{userId}/", StringComparison.Ordinal) || !AvatarPattern().IsMatch(avatar[36..])))
            throw new BusinessRuleException($"The avatar path must look like '{userId}/name.jpg' (jpg, jpeg, png or webp).");

        profile.FirstName = Clean(request.FirstName);
        profile.LastName = Clean(request.LastName);
        profile.Phone = Clean(request.Phone);
        profile.AvatarPath = avatar;
        profile.PreferredLanguage = request.PreferredLanguage;
        profile.NotifyEmail = request.NotifyEmail;
        profile.NotifyPush = request.NotifyPush;
        profile.NotifyBooking = request.NotifyBooking;
        profile.NotifyMarketing = request.NotifyMarketing;
        await profiles.SaveChangesAsync(ct);
        return ToResponse(profile);
    }

    public async Task<PagedResult<VehicleResponse>> ListVehiclesAsync(PageRequest paging, CancellationToken ct = default) =>
        (await profiles.PageVehiclesAsync(access.RequireUser(), paging, ct)).Map(ToResponse);

    public async Task<VehicleResponse> AddVehicleAsync(VehicleRequest request, CancellationToken ct = default)
    {
        await vehicleValidator.ValidateAndThrowAsync(request, ct);
        var userId = access.RequireUser();
        await RequireProfileAsync(userId, ct);
        var plate = NormalizePlate(request.Plate);
        await EnsurePlateFreeAsync(userId, plate, null, ct);

        var first = (await profiles.ListVehiclesAsync(userId, ct)).Count == 0;
        var vehicle = new Vehicle
        {
            Id = Guid.NewGuid(),
            UserId = userId,
            Plate = plate,
            VehicleType = request.VehicleType,
            Label = Clean(request.Label),
        };
        profiles.AddVehicle(vehicle);
        await profiles.SaveChangesAsync(ct);

        if (first || request.IsDefault) await profiles.SetDefaultVehicleAsync(userId, vehicle.Id, ct);
        return await ReloadAsync(userId, vehicle.Id, ct);
    }

    public async Task<VehicleResponse> UpdateVehicleAsync(Guid vehicleId, VehicleRequest request, CancellationToken ct = default)
    {
        await vehicleValidator.ValidateAndThrowAsync(request, ct);
        var userId = access.RequireUser();
        var vehicle = await RequireVehicleAsync(userId, vehicleId, ct);
        var plate = NormalizePlate(request.Plate);
        await EnsurePlateFreeAsync(userId, plate, vehicleId, ct);

        vehicle.Plate = plate;
        vehicle.VehicleType = request.VehicleType;
        vehicle.Label = Clean(request.Label);
        await profiles.SaveChangesAsync(ct);

        if (request.IsDefault && !vehicle.IsDefault) await profiles.SetDefaultVehicleAsync(userId, vehicleId, ct);
        return await ReloadAsync(userId, vehicleId, ct);
    }

    public async Task DeleteVehicleAsync(Guid vehicleId, CancellationToken ct = default)
    {
        var userId = access.RequireUser();
        var vehicle = await RequireVehicleAsync(userId, vehicleId, ct);
        var wasDefault = vehicle.IsDefault;
        profiles.RemoveVehicle(vehicle);
        await profiles.SaveChangesAsync(ct);

        if (!wasDefault) return;
        var rest = await profiles.ListVehiclesAsync(userId, ct);
        if (rest.Count > 0) await profiles.SetDefaultVehicleAsync(userId, rest[0].Id, ct);
    }

    public async Task DeleteAccountAsync(CancellationToken ct = default)
    {
        var userId = access.RequireUser();
        var profile = await RequireProfileAsync(userId, ct);
        var now = clock.GetUtcNow().UtcDateTime;
        if (await profiles.HasOpenBookingsAsync(userId, now, ct))
            throw new ConflictException("account_has_open_bookings", "Cancel or finish your current bookings before you delete the account.");
        if (await profiles.HasLotsAsync(userId, ct))
            throw new ConflictException("account_has_lots", "Remove your car parks before you delete the account.");

        profile.FirstName = null;
        profile.LastName = null;
        profile.Email = null;
        profile.Phone = null;
        profile.AvatarPath = null;
        profile.NotifyEmail = false;
        profile.NotifyPush = false;
        profile.NotifyBooking = false;
        profile.NotifyMarketing = false;
        profile.Status = AccountStatus.Deleted;
        profile.DeletedAt = now;
        await profiles.DeleteAccountAsync(profile, ct);
    }

    public Task<AccountStatus?> GetStatusAsync(Guid userId, CancellationToken ct = default) =>
        profiles.GetStatusAsync(userId, ct);

    private async Task<Profile> RequireProfileAsync(Guid userId, CancellationToken ct) =>
        await profiles.FindProfileAsync(userId, ct) ?? throw new NotFoundException("Profile not found.");

    private async Task<Vehicle> RequireVehicleAsync(Guid userId, Guid vehicleId, CancellationToken ct) =>
        await profiles.FindVehicleAsync(userId, vehicleId, ct) ?? throw new NotFoundException("Vehicle not found.");

    private async Task EnsurePlateFreeAsync(Guid userId, string plate, Guid? exceptVehicleId, CancellationToken ct)
    {
        if (await profiles.PlateTakenAsync(userId, plate, exceptVehicleId, ct))
            throw new ConflictException("vehicle_plate_taken", $"You already saved the plate {plate}.");
    }

    private async Task<VehicleResponse> ReloadAsync(Guid userId, Guid vehicleId, CancellationToken ct) =>
        ToResponse((await profiles.ListVehiclesAsync(userId, ct)).Single(v => v.Id == vehicleId));

    private static string NormalizePlate(string plate) => string.Join(' ', plate.Trim().ToUpperInvariant().Split(' ', StringSplitOptions.RemoveEmptyEntries));

    private static string? Clean(string? value) => string.IsNullOrWhiteSpace(value) ? null : value.Trim();

    private static ProfileResponse ToResponse(Profile p) => new(
        p.Id, p.FirstName, p.LastName, p.Email, p.Phone, p.AvatarPath, p.PreferredLanguage,
        p.NotifyEmail, p.NotifyPush, p.NotifyBooking, p.NotifyMarketing);

    private static VehicleResponse ToResponse(Vehicle v) => new(v.Id, v.Plate, v.VehicleType, v.Label, v.IsDefault);

    [GeneratedRegex(@"^/[A-Za-z0-9][A-Za-z0-9._-]{0,99}\.(jpe?g|png|webp)$", RegexOptions.IgnoreCase)]
    private static partial Regex AvatarPattern();
}
