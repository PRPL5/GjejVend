using GjejVend.Domain.Payments;

namespace GjejVend.Application.Payments;

public interface IPaymentEventObserver
{
    Task OnPaymentSucceededAsync(PaymentSucceeded paymentEvent, CancellationToken cancellationToken);

    Task OnExtensionPaidAsync(ExtensionPaid paymentEvent, CancellationToken cancellationToken);
}
