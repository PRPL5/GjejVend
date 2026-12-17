using System.Text.Json;
using GjejVend.Domain.Payments;

namespace GjejVend.Application.Payments;

public sealed record BookingExtensionTarget(DateTime FromEndsAt, DateTime ToEndsAt);

internal static class PaymentMetadata
{
    private const string CheckoutUrlKey = "checkout_url";
    private const string ExtendFromKey = "extend_from";
    private const string ExtendToKey = "extend_to";

    public static string Write(string checkoutUrl, BookingExtensionTarget? extension) =>
        JsonSerializer.Serialize(extension is null
            ? new Dictionary<string, object> { [CheckoutUrlKey] = checkoutUrl }
            : new Dictionary<string, object>
            {
                [CheckoutUrlKey] = checkoutUrl,
                [ExtendFromKey] = extension.FromEndsAt,
                [ExtendToKey] = extension.ToEndsAt,
            });

    public static string ReadCheckoutUrl(Payment payment)
    {
        using var document = JsonDocument.Parse(payment.Metadata);
        return document.RootElement.TryGetProperty(CheckoutUrlKey, out var url) ? url.GetString() ?? string.Empty : string.Empty;
    }

    public static BookingExtensionTarget? ReadExtension(Payment payment)
    {
        using var document = JsonDocument.Parse(payment.Metadata);
        var root = document.RootElement;
        return root.TryGetProperty(ExtendFromKey, out var from) && root.TryGetProperty(ExtendToKey, out var to)
            ? new BookingExtensionTarget(from.GetDateTime().ToUniversalTime(), to.GetDateTime().ToUniversalTime())
            : null;
    }
}
