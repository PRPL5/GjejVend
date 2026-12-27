using GjejVend.Application.Listings;
using GjejVend.Domain.Common;
using GjejVend.Domain.Identity;
using GjejVend.Domain.Listings;
using GjejVend.Domain.Moderation;
using GjejVend.Domain.Pricing;
using GjejVend.Infrastructure.Identity;
using GjejVend.Infrastructure.Listings;
using GjejVend.Infrastructure.Persistence;
using System.Collections.Concurrent;

namespace GjejVend.Api.IntegrationTests;

public sealed class InMemoryStore : IUserRoleRepository, IProviderRepository, IListingRepository, IScheduleRepository, IRateRepository, ISearchRepository,
    ISpaceRepository, IFeatureRepository, IPhotoRepository, IReviewRepository,
    IAvailabilityRepository, IProfileRepository
{
    private readonly ConcurrentDictionary<Guid, Profile> _profiles = new();
    private readonly ConcurrentDictionary<Guid, Vehicle> _vehicles = new();

    private readonly ConcurrentDictionary<Guid, VerificationRequest> _requests = new();
    private readonly ConcurrentDictionary<Guid, ParkingPhoto> _photos = new();
    private static readonly Amenity[] Catalogue =
    [
        new() { Code = "cctv", Name = "CCTV", Icon = "cctv" },
        new() { Code = "guarded", Name = "Guarded", Icon = "shield-check" },
        new() { Code = "covered", Name = "Covered", Icon = "warehouse" },
        new() { Code = "ev_charging", Name = "EV charging", Icon = "plug-zap" },
        new() { Code = "open_24_7", Name = "Open 24/7", Icon = "clock" },
        new() { Code = "accessible", Name = "Accessible parking", Icon = "accessibility" },
        new() { Code = "gated", Name = "Gate access", Icon = "door-closed" },
    ];

    private readonly ConcurrentDictionary<Guid, ParkingSpace> _spaces = new();
    private readonly ConcurrentDictionary<Guid, IReadOnlyList<string>> _amenities = new();
    private readonly ConcurrentDictionary<Guid, IReadOnlyList<VehicleType>> _vehicleTypes = new();
    private readonly ConcurrentDictionary<Guid, ParkingRate> _rates = new();
    private readonly ConcurrentDictionary<Guid, ParkingProvider> _providers = new();
    private readonly ConcurrentDictionary<Guid, ParkingLocation> _locations = new();
    private readonly ConcurrentDictionary<(Guid LocationId, int Weekday), OperatingHours> _hours = new();
    private readonly ConcurrentDictionary<Guid, AvailabilityOverride> _overrides = new();
    private readonly ConcurrentDictionary<(Guid UserId, Role Role), UserRole> _roles = new();
    private readonly List<object> _pending = [];

    private static Task<PagedResult<T>> PageOf<T>(IEnumerable<T> source, PageRequest paging)
    {
        var all = source.ToList();
        return Task.FromResult(new PagedResult<T>(
            all.Skip(paging.GetOffset()).Take(paging.PageSize).ToList(), paging.Page, paging.PageSize, all.Count));
    }

    public Task<IReadOnlyList<Role>> GetRolesAsync(Guid userId, CancellationToken ct = default) =>
        Task.FromResult<IReadOnlyList<Role>>(_roles.Keys.Where(k => k.UserId == userId).Select(k => k.Role).ToList());

    public Task<PagedResult<RoleUser>> SearchUsersAsync(string? query, PageRequest paging, CancellationToken ct = default) =>
        PageOf<RoleUser>([], paging);

    public Task<RoleUser?> FindUserAsync(Guid userId, CancellationToken ct = default) =>
        Task.FromResult<RoleUser?>(null);

    public Task GrantAsync(Guid userId, Role role, Guid grantedBy, CancellationToken ct = default)
    {
        _roles[(userId, role)] = new UserRole { UserId = userId, Role = role, GrantedBy = grantedBy };
        return Task.CompletedTask;
    }

    public Task RevokeAsync(Guid userId, Role role, CancellationToken ct = default)
    {
        _roles.TryRemove((userId, role), out _);
        return Task.CompletedTask;
    }

    public Task SuspendAsync(Guid userId, CancellationToken ct = default) => Task.CompletedTask;

    public Task ReactivateAsync(Guid userId, CancellationToken ct = default) => Task.CompletedTask;

    public Task<ParkingProvider?> FindByOwnerAsync(Guid ownerId, CancellationToken ct = default) =>
        Task.FromResult(_providers.TryGetValue(ownerId, out var p) ? p : null);

    public Task<bool> ExistsForOwnerAsync(Guid ownerId, CancellationToken ct = default) =>
        Task.FromResult(_providers.ContainsKey(ownerId));

    public Task<bool> HasRoleAsync(Guid userId, Role role, CancellationToken ct = default) =>
        Task.FromResult(_roles.ContainsKey((userId, role)));

    public void Add(ParkingProvider provider)
    {
        lock (_pending) _pending.Add(provider);
    }

    public void AddRole(UserRole userRole)
    {
        lock (_pending) _pending.Add(userRole);
    }

    public Task<ParkingLocation?> FindByIdAsync(Guid id, CancellationToken ct = default) =>
        Task.FromResult(_locations.TryGetValue(id, out var l) && l.DeletedAt == null ? l : null);

    public Task<PagedResult<ParkingLocation>> ListByProviderAsync(Guid providerId, PageRequest paging, CancellationToken ct = default) =>
        PageOf(_locations.Values
            .Where(l => l.ProviderId == providerId && l.DeletedAt == null)
            .OrderByDescending(l => l.CreatedAt), paging);

    Task<bool> IListingRepository.HasOpenBookingsAsync(Guid locationId, DateTime now, CancellationToken ct) => Task.FromResult(false);

    public Task<bool> SlugExistsAsync(string slug, CancellationToken ct = default) =>
        Task.FromResult(_locations.Values.Any(l => l.Slug == slug));

    public void Add(ParkingLocation location)
    {
        lock (_pending) _pending.Add(location);
    }

    public Task<IReadOnlyList<OperatingHours>> GetHoursAsync(Guid locationId, CancellationToken ct = default) =>
        Task.FromResult<IReadOnlyList<OperatingHours>>(_hours.Values.Where(h => h.LocationId == locationId).OrderBy(h => h.Weekday).ToList());

    public Task ReplaceHoursAsync(Guid locationId, IReadOnlyList<DayHours> days, CancellationToken ct = default)
    {
        foreach (var key in _hours.Keys.Where(k => k.LocationId == locationId).ToList()) _hours.TryRemove(key, out _);
        foreach (var d in days)
            _hours[(locationId, d.Weekday)] = new OperatingHours
            {
                Id = Guid.NewGuid(), LocationId = locationId, Weekday = d.Weekday, OpensAt = d.OpensAt, ClosesAt = d.ClosesAt,
            };
        return Task.CompletedTask;
    }

    public Task<PagedResult<AvailabilityOverride>> ListOverridesAsync(Guid locationId, DateTime endingAfter, PageRequest paging, CancellationToken ct = default) =>
        PageOf(_overrides.Values
            .Where(o => o.LocationId == locationId && o.EndsAt > endingAfter)
            .OrderBy(o => o.StartsAt), paging);

    public Task<AvailabilityOverride?> FindOverrideAsync(Guid locationId, Guid overrideId, CancellationToken ct = default) =>
        Task.FromResult(_overrides.TryGetValue(overrideId, out var o) && o.LocationId == locationId ? o : null);

    public void AddOverride(AvailabilityOverride availabilityOverride)
    {
        lock (_pending) _pending.Add(availabilityOverride);
    }

    public void RemoveOverride(AvailabilityOverride availabilityOverride) => _overrides.TryRemove(availabilityOverride.Id, out _);

    public Task<PagedResult<ParkingRate>> ListLotRatesAsync(Guid locationId, PageRequest paging, CancellationToken ct = default) =>
        PageOf(_rates.Values
            .Where(r => r.LocationId == locationId && r.SpaceId == null)
            .OrderByDescending(r => r.ValidFrom), paging);

    public Task<bool> HasLotRateAsync(Guid locationId, CancellationToken ct = default) =>
        Task.FromResult(_rates.Values.Any(r => r.LocationId == locationId && r.SpaceId == null));

    public Task ScheduleLotRateAsync(ParkingRate rate, CancellationToken ct = default)
    {
        lock (_rates)
        {
            foreach (var old in _rates.Values.Where(r => r.LocationId == rate.LocationId && r.SpaceId == null).ToList())
            {
                if (old.ValidFrom >= rate.ValidFrom) _rates.TryRemove(old.Id, out _);
                else if (old.ValidTo is null || old.ValidTo > rate.ValidFrom) old.ValidTo = rate.ValidFrom;
            }
            if (rate.Id == Guid.Empty) rate.Id = Guid.NewGuid();
            _rates[rate.Id] = rate;
        }
        return Task.CompletedTask;
    }

    public Task<RateQuote> QuoteAsync(Guid locationId, Guid? spaceId, DateTime startsAt, DateTime endsAt, CancellationToken ct = default)
    {
        var rate = _rates.Values.FirstOrDefault(r => r.LocationId == locationId && r.SpaceId == null
            && r.ValidFrom <= startsAt && (r.ValidTo is null || startsAt < r.ValidTo))
            ?? throw new ConflictException("booking_no_rate", "This parking has no price for this period.");
        var minutes = (int)Math.Ceiling((endsAt - startsAt).TotalMinutes);
        if (minutes < rate.MinMinutes || minutes > (rate.MaxMinutes ?? minutes))
            throw new ConflictException("booking_duration_out_of_range", "This booking is too short or too long for this parking.");
        var total = rate.DailyRate is not { } daily
            ? (decimal)Math.Ceiling(minutes / 60.0) * rate.HourlyRate
            : minutes / 1440 * daily + Math.Min((decimal)Math.Ceiling(minutes % 1440 / 60.0) * rate.HourlyRate, daily);
        return Task.FromResult(new RateQuote(rate.Id, rate.Currency, minutes, total));
    }

    public Task<PagedResult<SearchHit>> SearchAsync(SearchCriteria criteria, CancellationToken ct = default)
    {
        var at = criteria.StartsAt ?? DateTime.UtcNow;
        var hits = _locations.Values
            .Where(l => l.DeletedAt == null && l.ListingStatus == ListingStatus.Published)
            .Select(l => (Lot: l,
                Distance: SearchService.DistanceMeters(criteria.Latitude, criteria.Longitude, (double)l.Latitude, (double)l.Longitude),
                Rate: _rates.Values.Where(r => r.LocationId == l.Id && r.SpaceId == null
                        && r.ValidFrom <= at && (r.ValidTo is null || at < r.ValidTo))
                    .OrderBy(r => r.HourlyRate).FirstOrDefault()))
            .Where(x => x.Distance <= criteria.RadiusMeters)
            .Where(x => criteria.MaxHourlyRate is null || x.Rate?.HourlyRate <= criteria.MaxHourlyRate)
            .Where(x => criteria.Bounds is not { } box
                || ((double)x.Lot.Latitude >= box.MinLatitude && (double)x.Lot.Latitude <= box.MaxLatitude
                    && (double)x.Lot.Longitude >= box.MinLongitude && (double)x.Lot.Longitude <= box.MaxLongitude))
            .OrderBy(x => x.Distance)
            .Select(x => new SearchHit(
                x.Lot.Id, x.Lot.Name, x.Lot.Slug, x.Lot.AddressLine, x.Lot.Neighbourhood, x.Lot.Latitude, x.Lot.Longitude,
                x.Distance, x.Lot.ParkingType, x.Lot.InventoryMode, x.Rate?.HourlyRate, x.Rate?.DailyRate, x.Rate?.Currency,
                null, null, x.Lot.RatingAverage, x.Lot.RatingCount));
        return PageOf(hits, criteria.Paging);
    }

    public Task<PagedResult<ParkingSpace>> ListAsync(Guid locationId, PageRequest paging, CancellationToken ct = default) =>
        PageOf(_spaces.Values
            .Where(s => s.LocationId == locationId && s.DeletedAt == null)
            .OrderBy(s => s.Label, StringComparer.Ordinal), paging);

    public Task<ParkingSpace?> FindAsync(Guid locationId, Guid spaceId, CancellationToken ct = default) =>
        Task.FromResult(_spaces.TryGetValue(spaceId, out var s) && s.LocationId == locationId && s.DeletedAt == null ? s : null);

    public Task<bool> LabelTakenAsync(Guid locationId, string label, Guid? exceptSpaceId, CancellationToken ct = default) =>
        Task.FromResult(_spaces.Values.Any(s =>
            s.LocationId == locationId && s.Label == label && s.DeletedAt == null && s.Id != exceptSpaceId));

    public void Add(ParkingSpace space)
    {
        lock (_pending) _pending.Add(space);
    }

    public Task<IReadOnlyList<Amenity>> ListAmenitiesAsync(CancellationToken ct = default) =>
        Task.FromResult<IReadOnlyList<Amenity>>(Catalogue.OrderBy(a => a.Name, StringComparer.Ordinal).ToList());

    public Task<IReadOnlyList<string>> GetAmenityCodesAsync(Guid locationId, CancellationToken ct = default) =>
        Task.FromResult(_amenities.GetValueOrDefault(locationId, []));

    public Task<IReadOnlyList<VehicleType>> GetVehicleTypesAsync(Guid locationId, CancellationToken ct = default) =>
        Task.FromResult(_vehicleTypes.GetValueOrDefault(locationId, []));

    public Task ReplaceAmenitiesAsync(Guid locationId, IReadOnlyCollection<string> codes, CancellationToken ct = default)
    {
        _amenities[locationId] = codes.Order(StringComparer.Ordinal).ToList();
        return Task.CompletedTask;
    }

    public Task ReplaceVehicleTypesAsync(Guid locationId, IReadOnlyCollection<VehicleType> types, CancellationToken ct = default)
    {
        _vehicleTypes[locationId] = types.Order().ToList();
        return Task.CompletedTask;
    }

    public Task<IReadOnlyList<ParkingPhoto>> ListPhotosAsync(Guid locationId, CancellationToken ct = default) =>
        Task.FromResult<IReadOnlyList<ParkingPhoto>>(_photos.Values
            .Where(p => p.LocationId == locationId)
            .OrderBy(p => p.SortOrder).ThenBy(p => p.CreatedAt)
            .ToList());

    public Task<ParkingPhoto?> FindPhotoAsync(Guid locationId, Guid photoId, CancellationToken ct = default) =>
        Task.FromResult(_photos.TryGetValue(photoId, out var p) && p.LocationId == locationId ? p : null);

    public Task<bool> PhotoPathExistsAsync(string storagePath, CancellationToken ct = default) =>
        Task.FromResult(_photos.Values.Any(p => p.StoragePath == storagePath));

    public void AddPhoto(ParkingPhoto photo)
    {
        lock (_pending) _pending.Add(photo);
    }

    public void RemovePhoto(ParkingPhoto photo) => _photos.TryRemove(photo.Id, out _);

    public Task SetPrimaryPhotoAsync(Guid locationId, Guid photoId, CancellationToken ct = default)
    {
        foreach (var p in _photos.Values.Where(p => p.LocationId == locationId)) p.IsPrimary = p.Id == photoId;
        return Task.CompletedTask;
    }

    public Task<bool> HasPendingRequestAsync(Guid locationId, CancellationToken ct = default) =>
        Task.FromResult(_requests.Values.Any(v => v.LocationId == locationId && v.Status == VerificationRequestStatus.Pending));

    public Task<VerificationRequest?> LatestRequestAsync(Guid locationId, CancellationToken ct = default) =>
        Task.FromResult(_requests.Values.Where(v => v.LocationId == locationId).OrderByDescending(v => v.CreatedAt).FirstOrDefault());

    public void AddRequest(VerificationRequest request)
    {
        lock (_pending) _pending.Add(request);
    }

    public Task<bool> IsOpenAsync(Guid locationId, DateTime startsAt, DateTime endsAt, CancellationToken ct = default) =>
        Task.FromResult(_hours.Keys.Any(k => k.LocationId == locationId));

    public Task<int> FreeCapacityAsync(Guid locationId, DateTime startsAt, DateTime endsAt, CancellationToken ct = default) =>
        Task.FromResult(_locations.TryGetValue(locationId, out var l) ? l.TotalCapacity - l.OfflineOccupied : 0);

    public Task<bool> IsSpaceFreeAsync(Guid spaceId, DateTime startsAt, DateTime endsAt, CancellationToken ct = default) =>
        Task.FromResult(true);

    public void Publish(Guid locationId) => _locations[locationId].ListingStatus = ListingStatus.Published;

    public Task<Profile?> FindProfileAsync(Guid userId, CancellationToken ct = default) =>
        Task.FromResult<Profile?>(_profiles.GetOrAdd(userId, id => new Profile { Id = id, Email = $"{id:N}@test.local" }));

    public Task<IReadOnlyList<Vehicle>> ListVehiclesAsync(Guid userId, CancellationToken ct = default) =>
        Task.FromResult<IReadOnlyList<Vehicle>>(_vehicles.Values.Where(v => v.UserId == userId)
            .OrderByDescending(v => v.IsDefault).ThenBy(v => v.CreatedAt).ToList());

    public async Task<PagedResult<Vehicle>> PageVehiclesAsync(Guid userId, PageRequest paging, CancellationToken ct = default) =>
        await PageOf(await ListVehiclesAsync(userId, ct), paging);

    public Task<Vehicle?> FindVehicleAsync(Guid userId, Guid vehicleId, CancellationToken ct = default) =>
        Task.FromResult(_vehicles.TryGetValue(vehicleId, out var v) && v.UserId == userId ? v : null);

    public Task<bool> PlateTakenAsync(Guid userId, string plate, Guid? exceptVehicleId, CancellationToken ct = default) =>
        Task.FromResult(_vehicles.Values.Any(v => v.UserId == userId && v.Plate == plate && v.Id != exceptVehicleId));

    public void AddVehicle(Vehicle vehicle)
    {
        lock (_pending) _pending.Add(vehicle);
    }

    public void RemoveVehicle(Vehicle vehicle) => _vehicles.TryRemove(vehicle.Id, out _);

    public Task<AccountStatus?> GetStatusAsync(Guid userId, CancellationToken ct = default) =>
        Task.FromResult(_profiles.TryGetValue(userId, out var p) ? p.Status : (AccountStatus?)null);

    public Task<bool> HasOpenBookingsAsync(Guid userId, DateTime now, CancellationToken ct = default) =>
        Task.FromResult(false);

    public Task<bool> HasLotsAsync(Guid userId, CancellationToken ct = default) =>
        Task.FromResult(_locations.Values.Any(l => l.DeletedAt == null && _providers.TryGetValue(userId, out var p) && p.Id == l.ProviderId));

    public Task DeleteAccountAsync(Profile profile, CancellationToken ct = default)
    {
        foreach (var v in _vehicles.Values.Where(v => v.UserId == profile.Id).ToList()) _vehicles.TryRemove(v.Id, out _);
        return Task.CompletedTask;
    }

    public Task SetDefaultVehicleAsync(Guid userId, Guid vehicleId, CancellationToken ct = default)
    {
        foreach (var v in _vehicles.Values.Where(v => v.UserId == userId)) v.IsDefault = v.Id == vehicleId;
        return Task.CompletedTask;
    }

    public Task SaveChangesAsync(CancellationToken ct = default)
    {
        lock (_pending)
        {
            foreach (var item in _pending)
            {
                switch (item)
                {
                    case ParkingProvider p:
                        if (p.Id == Guid.Empty) p.Id = Guid.NewGuid();
                        if (p.CreatedAt == default) p.CreatedAt = DateTime.UtcNow;
                        _providers[p.OwnerId] = p;
                        break;
                    case UserRole r:
                        _roles[(r.UserId, r.Role)] = r;
                        break;
                    case ParkingLocation l:
                        if (l.Id == Guid.Empty) l.Id = Guid.NewGuid();
                        if (l.CreatedAt == default) l.CreatedAt = l.UpdatedAt = DateTime.UtcNow;
                        _locations[l.Id] = l;
                        break;
                    case ParkingSpace s:
                        if (s.Id == Guid.Empty) s.Id = Guid.NewGuid();
                        if (s.CreatedAt == default) s.CreatedAt = s.UpdatedAt = DateTime.UtcNow;
                        _spaces[s.Id] = s;
                        break;
                    case ParkingPhoto ph:
                        if (ph.Id == Guid.Empty) ph.Id = Guid.NewGuid();
                        if (ph.CreatedAt == default) ph.CreatedAt = DateTime.UtcNow;
                        _photos[ph.Id] = ph;
                        break;
                    case VerificationRequest v:
                        if (v.Id == Guid.Empty) v.Id = Guid.NewGuid();
                        if (v.CreatedAt == default) v.CreatedAt = v.UpdatedAt = DateTime.UtcNow;
                        _requests[v.Id] = v;
                        break;
                    case Vehicle ve:
                        if (ve.CreatedAt == default) ve.CreatedAt = ve.UpdatedAt = DateTime.UtcNow;
                        _vehicles[ve.Id] = ve;
                        break;
                    case AvailabilityOverride o:
                        if (o.Id == Guid.Empty) o.Id = Guid.NewGuid();
                        if (o.CreatedAt == default) o.CreatedAt = DateTime.UtcNow;
                        _overrides[o.Id] = o;
                        break;
                }
            }
            _pending.Clear();
        }
        return Task.CompletedTask;
    }
}
