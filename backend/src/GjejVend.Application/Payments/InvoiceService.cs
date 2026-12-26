using GjejVend.Domain.Listings;
using GjejVend.Domain.Bookings;
using GjejVend.Application.Common;
using GjejVend.Domain.Payments;
using GjejVend.Infrastructure.Payments;
using GjejVend.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace GjejVend.Application.Payments;

public sealed record PaidBookingSummary(
    Guid BookingId, Guid PaymentId, decimal Amount, string Currency, DateTime? PaidAt, string Status);

public sealed record BookingInvoice(
    Guid BookingId, Guid PaymentId, decimal Amount, string Currency, DateTime? PaidAt,
    string? Number, string? HostedUrl, string? PdfUrl);

public sealed record BookingReceipt(
    string Reference, string LotName, string Address, DateTime StartsAt, DateTime EndsAt, string VehiclePlate,
    decimal Total, string Currency, DateTime? PaidAt, decimal? Commission);

public interface IInvoiceService
{
    Task<BookingReceipt> GetReceiptAsync(Guid bookingId, CancellationToken ct = default);

    Task<IReadOnlyList<PaidBookingSummary>> ListMineAsync(CancellationToken ct = default);

    Task<BookingInvoice> GetForBookingAsync(Guid bookingId, Guid? paymentId = null, CancellationToken ct = default);
}

public sealed class InvoiceService(GjejVendDbContext db, IPaymentGateway gateway, AccessGuard access) : IInvoiceService
{
    private static readonly PaymentStatus[] PaidStatuses =
        [PaymentStatus.Succeeded, PaymentStatus.PartiallyRefunded, PaymentStatus.Refunded];

    public async Task<BookingReceipt> GetReceiptAsync(Guid bookingId, CancellationToken ct = default)
    {
        var userId = access.RequireUser();
        var row = await (
            from b in db.Set<Booking>().AsNoTracking()
            join l in db.Set<ParkingLocation>().AsNoTracking() on b.LocationId equals l.Id
            join p in db.Set<ParkingProvider>().AsNoTracking() on l.ProviderId equals p.Id
            where b.Id == bookingId
            select new { Booking = b, Lot = l, p.OwnerId }).FirstOrDefaultAsync(ct)
            ?? throw new NotFoundException("Booking not found.");

        var isOwner = row.OwnerId == userId;
        if (!isOwner && row.Booking.CustomerId != userId) throw new ForbiddenException("This receipt belongs to another user.");

        var paid = await db.Set<Payment>().AsNoTracking()
            .Where(x => x.BookingId == bookingId && PaidStatuses.Contains(x.Status))
            .OrderByDescending(x => x.PaidAt)
            .ToListAsync(ct);
        if (paid.Count == 0) throw new NotFoundException("No paid payment was found for this booking.");
        var kept = paid.Where(x => x.Status != PaymentStatus.Refunded).ToList();
        var total = (kept.Count > 0 ? kept : paid).Sum(x => x.Amount);

        var booking = row.Booking;
        return new BookingReceipt(booking.Reference, row.Lot.Name, row.Lot.AddressLine, booking.StartsAt, booking.EndsAt,
            booking.VehiclePlate, total, booking.Currency, paid[0].PaidAt,
            isOwner ? booking.CommissionAmount : null);
    }

    public async Task<IReadOnlyList<PaidBookingSummary>> ListMineAsync(CancellationToken ct = default)
    {
        var userId = access.RequireUser();
        var rows = await db.Set<Payment>().AsNoTracking()
            .Where(p => p.CustomerId == userId && PaidStatuses.Contains(p.Status))
            .OrderByDescending(p => p.PaidAt)
            .Select(p => new { p.BookingId, p.Id, p.Amount, p.Currency, p.PaidAt, p.Status })
            .ToListAsync(ct);
        return rows.Select(p => new PaidBookingSummary(p.BookingId, p.Id, p.Amount, p.Currency, p.PaidAt, p.Status.ToString())).ToList();
    }

    public async Task<BookingInvoice> GetForBookingAsync(Guid bookingId, Guid? paymentId = null, CancellationToken ct = default)
    {
        var userId = access.RequireUser();
        var payment = await db.Set<Payment>().AsNoTracking()
            .Where(p => p.BookingId == bookingId && (paymentId == null || p.Id == paymentId) && PaidStatuses.Contains(p.Status))
            .OrderByDescending(p => p.PaidAt)
            .FirstOrDefaultAsync(ct)
            ?? throw new NotFoundException("No paid payment was found for this booking.");

        if (payment.CustomerId != userId) throw new ForbiddenException("This invoice belongs to another user.");
        if (payment.ProviderReference is null) throw new BusinessRuleException("The payment has no provider reference.");

        var invoice = await gateway.GetInvoiceAsync(payment.ProviderReference, ct)
                      ?? throw new BusinessRuleException("The invoice is not ready yet. Try again in a moment.");

        return new BookingInvoice(bookingId, payment.Id, payment.Amount, payment.Currency, payment.PaidAt,
            invoice.Number, invoice.HostedUrl, invoice.PdfUrl);
    }
}
