using GjejVend.Application.Bookings.Events;
using GjejVend.Domain.Engagement;
using GjejVend.Infrastructure.Bookings;
using Microsoft.Extensions.Logging;

namespace GjejVend.Application.Bookings;

public sealed partial class BookingReminderService(
    IBookingReminderRepository reminders,
    INotificationRepository notifications,
    BookingEmailSender emails,
    TimeProvider clock,
    ILogger<BookingReminderService> logger)
{
    public static readonly TimeSpan Lead = TimeSpan.FromHours(1);

    public async Task<int> SendDueAsync(CancellationToken cancellationToken)
    {
        var now = clock.GetUtcNow().UtcDateTime;
        var due = await reminders.ListDueAsync(now, now + Lead, cancellationToken);
        foreach (var reminder in due)
        {
            await notifications.AddAsync(
                [
                    new Notification
                    {
                        UserId = reminder.CustomerId,
                        Type = BookingNotificationTypes.Reminder,
                        Title = "Your parking starts soon",
                        Body = $"Booking {reminder.Reference}",
                        EntityType = "booking",
                        EntityId = reminder.BookingId,
                    },
                ],
                cancellationToken);

            try
            {
                await emails.SendAsync(
                    reminder.CustomerId,
                    new BookingEmail(BookingEmailKind.Reminder, reminder.BookingId, reminder.Reference, reminder.StartsAt, reminder.LocationName),
                    cancellationToken);
            }
            catch (Exception exception) when (exception is not OperationCanceledException)
            {
                LogEmailFailed(logger, exception, reminder.BookingId);
            }
        }

        return due.Count;
    }

    [LoggerMessage(Level = LogLevel.Error, Message = "The reminder email for booking {BookingId} could not be sent")]
    private static partial void LogEmailFailed(ILogger logger, Exception exception, Guid bookingId);
}
