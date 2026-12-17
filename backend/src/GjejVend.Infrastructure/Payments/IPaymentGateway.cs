namespace GjejVend.Infrastructure.Payments;

public sealed record GatewayPaymentRequest(
    Guid PaymentId, Guid BookingId, decimal Amount, string Currency, string Description, string ReturnPath, string? CustomerEmail = null);

public sealed record GatewayCheckout(string Reference, string CheckoutUrl);

public enum GatewayEventType { PaymentSucceeded, PaymentFailed, Ignored }

public sealed record GatewayWebhookEvent(GatewayEventType Type, string? Reference, Guid? PaymentId, string? FailureReason);

public sealed record GatewayInvoice(string? Number, string? HostedUrl, string? PdfUrl);

public interface IPaymentGateway
{
    string Name { get; }

    Task<GatewayCheckout> CreatePaymentAsync(GatewayPaymentRequest request, CancellationToken ct = default);

    Task<string> RefundAsync(string paymentReference, decimal amount, string reason, string idempotencyKey, CancellationToken ct = default);

    Task<GatewayInvoice?> GetInvoiceAsync(string paymentReference, CancellationToken ct = default);

    GatewayWebhookEvent? ParseWebhook(string body, string? signature);
}

public interface IPayoutGateway
{
    Task<string> CreateConnectedAccountAsync(Guid providerId, string? email, CancellationToken ct = default);

    Task<string> CreateOnboardingLinkAsync(string accountId, string returnUrl, string refreshUrl, CancellationToken ct = default);

    Task<string> TransferAsync(string accountId, decimal amount, string currency, string description,
        string idempotencyKey, CancellationToken ct = default);
}

public sealed record PaymentsSettings(
    string? StripeSecretKey,
    string? StripeWebhookSecret,
    string FrontendBaseUrl,
    string FakeWebhookSecret)
{
    public bool UseStripe => !string.IsNullOrWhiteSpace(StripeSecretKey);
}
