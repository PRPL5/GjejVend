using GjejVend.Application.Payments;
using GjejVend.Domain.Bookings;
using GjejVend.Domain.Payments;

namespace GjejVend.Application.Bookings.Events;

internal sealed class RefundObserver(IRefundService refunds, BookingEmailSender emails) : IBookingEventObserver
{
    public async Task OnEventAsync(BookingEvent bookingEvent, CancellationToken cancellationToken)
    {
        if (bookingEvent is not BookingCancelled cancelled)
        {
            return;
        }

        var issued = await refunds.RefundCancelledBookingAsync(cancelled.BookingId, cancelled.CancelledAt, cancellationToken);
        var amount = issued.Where(r => r.Status != RefundStatus.Failed).Sum(r => r.Amount);
        if (amount > 0)
        {
            await emails.SendAsync(
                cancelled.CustomerId,
                new BookingEmail(BookingEmailKind.Refunded, cancelled.BookingId, cancelled.Reference, Amount: amount),
                cancellationToken);
        }
    }
}
