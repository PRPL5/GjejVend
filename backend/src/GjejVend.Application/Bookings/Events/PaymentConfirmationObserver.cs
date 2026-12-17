using GjejVend.Application.Payments;
using GjejVend.Domain.Bookings;
using GjejVend.Domain.Common;
using GjejVend.Domain.Payments;
using GjejVend.Infrastructure.Bookings;
using Microsoft.Extensions.Logging;

namespace GjejVend.Application.Bookings.Events;

internal sealed class PaymentConfirmationObserver(
    IBookingRepository bookings,
    BookingEventPublisher events,
    IBookingExtension extensions,
    IRefundService refunds,
    ILogger<PaymentConfirmationObserver> logger) : IPaymentEventObserver
{
    public async Task OnPaymentSucceededAsync(PaymentSucceeded paymentEvent, CancellationToken cancellationToken)
    {
        var booking = await bookings.FindAsync(paymentEvent.BookingId, cancellationToken);
        if (booking is null) return;

        await events.PublishAsync(
            new BookingConfirmed(booking.Id, booking.CustomerId, booking.LocationId, booking.Reference), cancellationToken);
    }

    public async Task OnExtensionPaidAsync(ExtensionPaid paymentEvent, CancellationToken cancellationToken)
    {
        var target = new BookingExtensionTarget(paymentEvent.FromEndsAt, paymentEvent.ToEndsAt);
        try
        {
            await extensions.ExtendPaidAsync(paymentEvent.BookingId, target, cancellationToken);
        }
        catch (DomainException exception)
        {
            logger.LogWarning(exception, "Payment {PaymentId} paid an extension that booking {BookingId} can no longer take; refunding",
                paymentEvent.PaymentId, paymentEvent.BookingId);
            await refunds.RefundInFullAsync(paymentEvent.PaymentId, "The booking could not be extended", cancellationToken);
        }
    }
}
