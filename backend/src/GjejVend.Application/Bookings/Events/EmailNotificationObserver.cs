using GjejVend.Domain.Bookings;

namespace GjejVend.Application.Bookings.Events;

internal sealed class EmailNotificationObserver(BookingEmailSender emails) : IBookingEventObserver
{
    public Task OnEventAsync(BookingEvent bookingEvent, CancellationToken cancellationToken) => bookingEvent switch
    {
        BookingConfirmed => emails.SendAsync(
            bookingEvent.CustomerId, new BookingEmail(BookingEmailKind.Confirmed, bookingEvent.BookingId, bookingEvent.Reference), cancellationToken),
        BookingCancelled => emails.SendAsync(
            bookingEvent.CustomerId, new BookingEmail(BookingEmailKind.Cancelled, bookingEvent.BookingId, bookingEvent.Reference), cancellationToken),
        _ => Task.CompletedTask,
    };
}
