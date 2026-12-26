using GjejVend.Domain.Bookings;
using GjejVend.Domain.Engagement;
using GjejVend.Domain.Listings;
using GjejVend.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace GjejVend.Infrastructure.Bookings;

public static class BookingNotificationTypes
{
    public const string Reminder = "booking_reminder";
}

public sealed record DueReminder(Guid BookingId, Guid CustomerId, string Reference, DateTime StartsAt, string LocationName);

public interface IBookingReminderRepository
{
    Task<IReadOnlyList<DueReminder>> ListDueAsync(DateTime from, DateTime until, CancellationToken cancellationToken);
}

internal sealed class BookingReminderRepository(GjejVendDbContext context) : IBookingReminderRepository
{
    public async Task<IReadOnlyList<DueReminder>> ListDueAsync(DateTime from, DateTime until, CancellationToken cancellationToken) =>
        await context.Set<Booking>()
            .AsNoTracking()
            .Where(b => b.Status == BookingStatus.Confirmed && b.StartsAt > from && b.StartsAt <= until)
            .Where(b => !context.Set<Notification>().Any(n => n.EntityId == b.Id && n.Type == BookingNotificationTypes.Reminder))
            .Join(
                context.Set<ParkingLocation>(),
                b => b.LocationId,
                l => l.Id,
                (b, l) => new DueReminder(b.Id, b.CustomerId, b.Reference, b.StartsAt, l.Name))
            .ToListAsync(cancellationToken);
}
