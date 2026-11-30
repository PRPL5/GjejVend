using System.Collections.Concurrent;
using GjejVend.Domain.Identity;
using GjejVend.Domain.Listings;
using GjejVend.Domain.Pricing;
using GjejVend.Infrastructure.Identity;
using GjejVend.Infrastructure.Listings;

namespace GjejVend.Api.IntegrationTests;

/// <summary>In-memory stand-in for the database, so API tests run without Postgres.</summary>
public sealed class InMemoryStore : IUserRoleRepository, IProviderRepository, IListingRepository, IScheduleRepository
{
    private readonly ConcurrentDictionary<Guid, ParkingProvider> _providers = new();
    private readonly ConcurrentDictionary<Guid, ParkingLocation> _locations = new();
    private readonly ConcurrentDictionary<(Guid LocationId, int Weekday), OperatingHours> _hours = new();
    private readonly ConcurrentDictionary<Guid, AvailabilityOverride> _overrides = new();
    private readonly ConcurrentDictionary<(Guid UserId, Role Role), UserRole> _roles = new();
    private readonly List<object> _pending = [];

    public Task<IReadOnlyList<Role>> GetRolesAsync(Guid userId, CancellationToken ct = default) =>
        Task.FromResult<IReadOnlyList<Role>>(_roles.Keys.Where(k => k.UserId == userId).Select(k => k.Role).ToList());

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

    public Task<IReadOnlyList<ParkingLocation>> ListByProviderAsync(Guid providerId, CancellationToken ct = default) =>
        Task.FromResult<IReadOnlyList<ParkingLocation>>(_locations.Values
            .Where(l => l.ProviderId == providerId && l.DeletedAt == null)
            .OrderByDescending(l => l.CreatedAt)
            .ToList());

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

    public Task<IReadOnlyList<AvailabilityOverride>> ListOverridesAsync(Guid locationId, DateTime endingAfter, CancellationToken ct = default) =>
        Task.FromResult<IReadOnlyList<AvailabilityOverride>>(_overrides.Values
            .Where(o => o.LocationId == locationId && o.EndsAt > endingAfter)
            .OrderBy(o => o.StartsAt)
            .ToList());

    public Task<AvailabilityOverride?> FindOverrideAsync(Guid locationId, Guid overrideId, CancellationToken ct = default) =>
        Task.FromResult(_overrides.TryGetValue(overrideId, out var o) && o.LocationId == locationId ? o : null);

    public void AddOverride(AvailabilityOverride availabilityOverride)
    {
        lock (_pending) _pending.Add(availabilityOverride);
    }

    public void RemoveOverride(AvailabilityOverride availabilityOverride) => _overrides.TryRemove(availabilityOverride.Id, out _);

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
