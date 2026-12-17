using GjejVend.Application.Common;
using GjejVend.Domain.Bookings;
using GjejVend.Domain.Payments;
using GjejVend.Infrastructure.Payments;
using GjejVend.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace GjejVend.Application.Payments;

public sealed record PayBookingResult(Guid PaymentId, string Reference, string CheckoutUrl, decimal Amount, string Currency);

public interface IPaymentService
{
    Task<PayBookingResult> PayBookingAsync(Guid bookingId, CancellationToken ct = default);

    Task<PayBookingResult> PayExtensionAsync(Guid bookingId, BookingExtensionTarget extension, decimal amount, CancellationToken ct = default);
}

public sealed class PaymentService(
    GjejVendDbContext db,
    IPaymentGateway gateway,
    AccessGuard access,
    TimeProvider clock) : IPaymentService
{
    public async Task<PayBookingResult> PayBookingAsync(Guid bookingId, CancellationToken ct = default)
    {
        var userId = access.RequireUser();
        var booking = await db.Set<Booking>().AsNoTracking().FirstOrDefaultAsync(b => b.Id == bookingId, ct)
                      ?? throw new NotFoundException("Booking not found.");

        if (booking.CustomerId != userId) throw new ForbiddenException("This booking belongs to another user.");
        if (booking.Status != BookingStatus.Pending)
            throw new BusinessRuleException($"The booking is {booking.Status}, so it can no longer be paid.");
        if (booking.ExpiresAt is { } expiresAt && expiresAt <= clock.GetUtcNow().UtcDateTime)
            throw new BusinessRuleException("The payment window for this booking has expired.");

        var payments = await db.Set<Payment>().Where(p => p.BookingId == bookingId).ToListAsync(ct);
        if (payments.Any(p => p.Status is PaymentStatus.Succeeded or PaymentStatus.PartiallyRefunded or PaymentStatus.Refunded))
            throw new BusinessRuleException("This booking is already paid.");

        var open = payments.FirstOrDefault(p => p.Status == PaymentStatus.Pending && p.ProviderReference is not null);
        if (open is not null) return ToResult(open);

        return await StartPaymentAsync(booking, booking.TotalAmount, null, ct);
    }

    public async Task<PayBookingResult> PayExtensionAsync(
        Guid bookingId, BookingExtensionTarget extension, decimal amount, CancellationToken ct = default)
    {
        var userId = access.RequireUser();
        var booking = await db.Set<Booking>().AsNoTracking().FirstOrDefaultAsync(b => b.Id == bookingId, ct)
                      ?? throw new NotFoundException("Booking not found.");
        if (booking.CustomerId != userId) throw new ForbiddenException("This booking belongs to another user.");

        var open = (await db.Set<Payment>()
                .Where(p => p.BookingId == bookingId && p.Status == PaymentStatus.Pending && p.ProviderReference != null)
                .ToListAsync(ct))
            .FirstOrDefault(p => PaymentMetadata.ReadExtension(p) == extension && p.Amount == amount);
        if (open is not null) return ToResult(open);

        return await StartPaymentAsync(booking, amount, extension, ct);
    }

    private async Task<PayBookingResult> StartPaymentAsync(
        Booking booking, decimal amount, BookingExtensionTarget? extension, CancellationToken ct)
    {
        var payment = new Payment
        {
            Id = Guid.NewGuid(),
            BookingId = booking.Id,
            CustomerId = booking.CustomerId,
            Amount = amount,
            Currency = booking.Currency,
            Provider = gateway.Name,
            Status = PaymentStatus.Pending,
        };

        var description = extension is null
            ? $"GjejVend booking {booking.Reference}"
            : $"GjejVend booking {booking.Reference} extension";
        var returnPath = extension is null ? $"/bookings/{booking.Id}/pay" : $"/bookings/{booking.Id}";

        var checkout = await gateway.CreatePaymentAsync(
            new GatewayPaymentRequest(payment.Id, booking.Id, payment.Amount, payment.Currency, description, returnPath), ct);

        payment.ProviderReference = checkout.Reference;
        payment.Metadata = PaymentMetadata.Write(checkout.CheckoutUrl, extension);

        db.Set<Payment>().Add(payment);
        await db.SaveChangesAsync(ct);
        return ToResult(payment);
    }

    private static PayBookingResult ToResult(Payment payment) =>
        new(payment.Id, payment.ProviderReference!, PaymentMetadata.ReadCheckoutUrl(payment), payment.Amount, payment.Currency);
}
