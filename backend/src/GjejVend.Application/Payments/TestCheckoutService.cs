using System.Text.Json;
using GjejVend.Application.Common;
using GjejVend.Domain.Bookings;
using GjejVend.Domain.Payments;
using GjejVend.Infrastructure.Payments;
using GjejVend.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace GjejVend.Application.Payments;

public sealed record TestCheckoutDetails(
    string Reference, string BookingReference, decimal Amount, string Currency, PaymentStatus Status, string ReturnPath);

public interface ITestCheckoutService
{
    Task<TestCheckoutDetails> GetAsync(string reference, CancellationToken ct = default);

    Task<TestCheckoutDetails> PayAsync(string reference, CancellationToken ct = default);
}

public sealed class TestCheckoutService(
    GjejVendDbContext db, IPaymentGateway gateway, IPaymentWebhookService webhook, AccessGuard access) : ITestCheckoutService
{
    public async Task<TestCheckoutDetails> GetAsync(string reference, CancellationToken ct = default)
    {
        if (gateway is not FakePaymentGateway) throw new NotFoundException("Test payments are only available without Stripe.");
        var userId = access.RequireUser();

        var found = await db.Set<Payment>().AsNoTracking()
            .Where(p => p.Provider == gateway.Name && p.ProviderReference == reference && p.CustomerId == userId)
            .Join(db.Set<Booking>(), p => p.BookingId, b => b.Id, (p, b) => new { Payment = p, b.Reference })
            .FirstOrDefaultAsync(ct)
            ?? throw new NotFoundException("Payment not found.");

        var returnPath = PaymentMetadata.ReadExtension(found.Payment) is null
            ? $"/bookings/{found.Payment.BookingId}/pay"
            : $"/bookings/{found.Payment.BookingId}";
        return new TestCheckoutDetails(
            reference, found.Reference, found.Payment.Amount, found.Payment.Currency, found.Payment.Status, returnPath);
    }

    public async Task<TestCheckoutDetails> PayAsync(string reference, CancellationToken ct = default)
    {
        var details = await GetAsync(reference, ct);
        if (details.Status is PaymentStatus.Succeeded) return details;
        if (details.Status is not (PaymentStatus.Pending or PaymentStatus.Authorized or PaymentStatus.Failed))
            throw new BusinessRuleException("This payment can no longer be paid.");

        var body = JsonSerializer.Serialize(new { type = "payment.succeeded", reference });
        await webhook.HandleAsync(body, ((FakePaymentGateway)gateway).Sign(body), ct);
        return await GetAsync(reference, ct);
    }
}
