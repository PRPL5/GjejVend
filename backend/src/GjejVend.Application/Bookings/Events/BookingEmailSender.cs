using System.Globalization;
using GjejVend.Domain.Identity;
using GjejVend.Infrastructure.Bookings;
using GjejVend.Infrastructure.Payments;

namespace GjejVend.Application.Bookings.Events;

public enum BookingEmailKind
{
    Confirmed,
    Cancelled,
    Reminder,
    Refunded,
}

public sealed record BookingEmail(
    BookingEmailKind Kind,
    Guid BookingId,
    string Reference,
    DateTime? StartsAt = null,
    string? LocationName = null,
    decimal? Amount = null);

public sealed class BookingEmailSender(INotificationRepository notifications, INotificationSender sender, PaymentsSettings settings)
{
    private static readonly TimeZoneInfo Prishtina = FindPrishtinaZone();

    public async Task<bool> SendAsync(Guid userId, BookingEmail email, CancellationToken cancellationToken)
    {
        var contact = await notifications.FindContactAsync(userId, cancellationToken);
        if (contact is not { Email: { } address, NotifyEmail: true, NotifyBooking: true })
        {
            return false;
        }

        var albanian = contact.Language == Language.Sq;
        await sender.SendEmailAsync(address, Subject(email, albanian), Body(email, albanian), cancellationToken);
        return true;
    }

    internal static string Subject(BookingEmail email, bool albanian) => (email.Kind, albanian) switch
    {
        (BookingEmailKind.Confirmed, true) => $"Rezervimi {email.Reference} u konfirmua",
        (BookingEmailKind.Confirmed, false) => $"Your GjejVend booking {email.Reference} is confirmed",
        (BookingEmailKind.Cancelled, true) => $"Rezervimi {email.Reference} u anulua",
        (BookingEmailKind.Cancelled, false) => $"Your GjejVend booking {email.Reference} was cancelled",
        (BookingEmailKind.Reminder, true) => $"Parkimi juaj fillon së shpejti ({email.Reference})",
        (BookingEmailKind.Reminder, false) => $"Your parking starts soon ({email.Reference})",
        (BookingEmailKind.Refunded, true) => $"Rimbursimi për rezervimin {email.Reference}",
        _ => $"Refund for booking {email.Reference}",
    };

    internal string Body(BookingEmail email, bool albanian)
    {
        var lines = new List<string>
        {
            (email.Kind, albanian) switch
            {
                (BookingEmailKind.Confirmed, true) => "Rezervimi juaj në GjejVend u konfirmua. Bileta është gati.",
                (BookingEmailKind.Confirmed, false) => "Your GjejVend booking is confirmed. Your ticket is ready.",
                (BookingEmailKind.Cancelled, true) => "Rezervimi juaj në GjejVend u anulua.",
                (BookingEmailKind.Cancelled, false) => "Your GjejVend booking was cancelled.",
                (BookingEmailKind.Reminder, true) => "Parkimi juaj fillon për më pak se një orë.",
                (BookingEmailKind.Reminder, false) => "Your parking starts in less than an hour.",
                (BookingEmailKind.Refunded, true) => "Ju kthyem paratë për rezervimin e anuluar.",
                _ => "We refunded your cancelled booking.",
            },
            string.Empty,
            $"{(albanian ? "Rezervimi" : "Booking")}: {email.Reference}",
        };

        if (email.LocationName is { } location)
        {
            lines.Add($"{(albanian ? "Parkingu" : "Parking")}: {location}");
        }

        if (email.StartsAt is { } startsAt)
        {
            var local = TimeZoneInfo.ConvertTimeFromUtc(DateTime.SpecifyKind(startsAt, DateTimeKind.Utc), Prishtina);
            lines.Add($"{(albanian ? "Fillon" : "Starts")}: {local.ToString("dd.MM.yyyy HH:mm", CultureInfo.InvariantCulture)}");
        }

        if (email.Amount is { } amount)
        {
            lines.Add($"{(albanian ? "Shuma" : "Amount")}: {amount.ToString("0.00", CultureInfo.InvariantCulture)} €");
        }

        lines.Add(string.Empty);
        lines.Add($"{(albanian ? "Hap biletën" : "Open your ticket")}: {settings.FrontendBaseUrl.TrimEnd('/')}/bookings/{email.BookingId}");
        lines.Add(string.Empty);
        lines.Add("GjejVend");
        return string.Join(Environment.NewLine, lines);
    }

    private static TimeZoneInfo FindPrishtinaZone()
    {
        try
        {
            return TimeZoneInfo.FindSystemTimeZoneById("Europe/Belgrade");
        }
        catch (Exception exception) when (exception is TimeZoneNotFoundException or InvalidTimeZoneException)
        {
            return TimeZoneInfo.CreateCustomTimeZone("CET", TimeSpan.FromHours(1), "CET", "CET");
        }
    }
}
