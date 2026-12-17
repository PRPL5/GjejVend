using GjejVend.Domain.Bookings;
using GjejVend.Domain.Payments;
using GjejVend.Infrastructure.Payments;
using GjejVend.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;

namespace GjejVend.Application.Payments;

public interface IPaymentWebhookService
{
    Task<bool> HandleAsync(string body, string? signature, CancellationToken ct = default);
}

public sealed class PaymentWebhookService(
    GjejVendDbContext db,
    IPaymentGateway gateway,
    IRefundService refunds,
    IEnumerable<IPaymentEventObserver> observers,
    TimeProvider clock,
    ILogger<PaymentWebhookService> logger) : IPaymentWebhookService
{
    public async Task<bool> HandleAsync(string body, string? signature, CancellationToken ct = default)
    {
        var webhookEvent = gateway.ParseWebhook(body, signature);
        if (webhookEvent is null) return false;

        if (webhookEvent.Type == GatewayEventType.Ignored) return true;

        var payments = db.Set<Payment>().AsNoTracking().Where(p => p.Provider == gateway.Name);
        var payment = webhookEvent.PaymentId is { } paymentId
            ? await payments.FirstOrDefaultAsync(p => p.Id == paymentId, ct)
            : await payments.FirstOrDefaultAsync(p => p.ProviderReference == webhookEvent.Reference, ct);
        if (payment is null)
        {
            logger.LogWarning("Webhook for unknown payment {Reference}", webhookEvent.Reference);
            return true;
        }

        if (webhookEvent.Type == GatewayEventType.PaymentSucceeded) await ConfirmAsync(payment, ct);
        else await FailAsync(payment, ct);
        return true;
    }

    private async Task ConfirmAsync(Payment payment, CancellationToken ct)
    {
        var extension = PaymentMetadata.ReadExtension(payment);
        var strategy = db.Database.CreateExecutionStrategy();
        var outcome = await strategy.ExecuteAsync(async () =>
        {
            await using var transaction = await db.Database.BeginTransactionAsync(ct);
            var now = clock.GetUtcNow().UtcDateTime;

            var updated = await db.Set<Payment>()
                .Where(p => p.Id == payment.Id
                            && (p.Status == PaymentStatus.Pending || p.Status == PaymentStatus.Authorized || p.Status == PaymentStatus.Failed))
                .ExecuteUpdateAsync(s => s
                    .SetProperty(p => p.Status, PaymentStatus.Succeeded)
                    .SetProperty(p => p.PaidAt, now), ct);

            if (updated == 0)
            {
                await transaction.CommitAsync(ct);
                return ConfirmOutcome.AlreadyProcessed;
            }

            if (extension is not null)
            {
                await transaction.CommitAsync(ct);
                return ConfirmOutcome.ExtensionPaid;
            }

            var confirmed = await db.Set<Booking>()
                .Where(b => b.Id == payment.BookingId && b.Status == BookingStatus.Pending)
                .ExecuteUpdateAsync(s => s.SetProperty(b => b.Status, BookingStatus.Confirmed), ct);

            await transaction.CommitAsync(ct);
            return confirmed == 0 ? ConfirmOutcome.BookingNotPending : ConfirmOutcome.Confirmed;
        });

        if (outcome == ConfirmOutcome.ExtensionPaid)
        {
            var paid = new ExtensionPaid(payment.Id, payment.BookingId, extension!.FromEndsAt, extension.ToEndsAt);
            await NotifyAsync(payment, observer => observer.OnExtensionPaidAsync(paid, ct));
        }
        else if (outcome == ConfirmOutcome.Confirmed)
        {
            var succeeded = new PaymentSucceeded(payment.Id, payment.BookingId);
            await NotifyAsync(payment, observer => observer.OnPaymentSucceededAsync(succeeded, ct));
        }
        else if (outcome == ConfirmOutcome.BookingNotPending)
        {
            logger.LogWarning("Payment {PaymentId} succeeded but booking {BookingId} is no longer pending; refunding",
                payment.Id, payment.BookingId);
            await refunds.RefundInFullAsync(payment.Id, "Booking was no longer pending when payment completed", ct);
        }
    }

    private async Task FailAsync(Payment payment, CancellationToken ct)
    {
        await db.Set<Payment>()
            .Where(p => p.Id == payment.Id && p.Status == PaymentStatus.Pending)
            .ExecuteUpdateAsync(s => s.SetProperty(p => p.Status, PaymentStatus.Failed), ct);
    }

    private async Task NotifyAsync(Payment payment, Func<IPaymentEventObserver, Task> notify)
    {
        foreach (var observer in observers)
        {
            try
            {
                await notify(observer);
            }
            catch (Exception exception) when (exception is not OperationCanceledException)
            {
                logger.LogError(exception, "{Observer} failed to handle payment {PaymentId} for booking {BookingId}",
                    observer.GetType().Name, payment.Id, payment.BookingId);
            }
        }
    }

    private enum ConfirmOutcome
    {
        AlreadyProcessed,
        Confirmed,
        BookingNotPending,
        ExtensionPaid,
    }
}
