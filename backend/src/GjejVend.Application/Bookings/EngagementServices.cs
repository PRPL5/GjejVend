using GjejVend.Domain.Common;
using GjejVend.Infrastructure.Bookings;
using GjejVend.Infrastructure.Persistence;

namespace GjejVend.Application.Bookings;

public sealed record NotificationView(
    Guid Id,
    string Type,
    string Title,
    string Body,
    string? EntityType,
    Guid? EntityId,
    DateTime? ReadAt,
    DateTime CreatedAt);

public sealed record UnreadNotifications(int Count);

public sealed record FavoriteStatus(bool Saved);

public sealed class FavoriteService(IFavoriteRepository favorites, ICurrentUser currentUser)
{
    public Task<PagedResult<FavoriteView>> ListAsync(PageRequest paging, CancellationToken cancellationToken) =>
        favorites.ListAsync(currentUser.RequireId(), paging, cancellationToken);

    public async Task<FavoriteStatus> GetStatusAsync(Guid locationId, CancellationToken cancellationToken) =>
        new(await favorites.IsSavedAsync(currentUser.RequireId(), locationId, cancellationToken));

    public async Task AddAsync(Guid locationId, CancellationToken cancellationToken)
    {
        if (!await favorites.LocationExistsAsync(locationId, cancellationToken))
        {
            throw new NotFoundException("location_not_found", "Parking not found.");
        }

        await favorites.AddAsync(currentUser.RequireId(), locationId, cancellationToken);
    }

    public Task RemoveAsync(Guid locationId, CancellationToken cancellationToken) =>
        favorites.RemoveAsync(currentUser.RequireId(), locationId, cancellationToken);
}

public sealed class NotificationService(INotificationRepository notifications, ICurrentUser currentUser, TimeProvider time)
{
    public async Task<PagedResult<NotificationView>> ListAsync(PageRequest paging, CancellationToken cancellationToken) =>
        (await notifications.ListAsync(currentUser.RequireId(), paging, cancellationToken))
            .Map(n => new NotificationView(n.Id, n.Type, n.Title, n.Body, n.EntityType, n.EntityId, n.ReadAt, n.CreatedAt));

    public async Task<UnreadNotifications> CountUnreadAsync(CancellationToken cancellationToken) =>
        new(await notifications.CountUnreadAsync(currentUser.RequireId(), cancellationToken));

    public async Task MarkReadAsync(Guid notificationId, CancellationToken cancellationToken)
    {
        if (await notifications.MarkReadAsync(currentUser.RequireId(), notificationId, time.GetUtcNow().UtcDateTime, cancellationToken) == 0)
        {
            throw new NotFoundException("notification_not_found", "Notification not found or already read.");
        }
    }

    public Task MarkAllReadAsync(CancellationToken cancellationToken) =>
        notifications.MarkReadAsync(currentUser.RequireId(), null, time.GetUtcNow().UtcDateTime, cancellationToken);
}
