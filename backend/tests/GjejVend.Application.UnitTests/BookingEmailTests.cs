using GjejVend.Application.Bookings;
using GjejVend.Application.Bookings.Events;
using GjejVend.Application.Payments;
using GjejVend.Domain.Bookings;
using GjejVend.Domain.Engagement;
using GjejVend.Domain.Identity;
using GjejVend.Domain.Payments;
using GjejVend.Infrastructure.Bookings;
using GjejVend.Infrastructure.Payments;
using Microsoft.Extensions.Logging.Abstractions;
using NSubstitute;
using NSubstitute.ExceptionExtensions;

namespace GjejVend.Application.UnitTests;

internal static class TestEmails
{
    public static readonly PaymentsSettings Settings = new(null, null, "http://localhost:5173/", "test-secret");
}

public sealed class BookingEmailTests
{
    private const string Address = "driver@example.test";
    private readonly INotificationRepository _notifications = Substitute.For<INotificationRepository>();
    private readonly INotificationSender _sender = Substitute.For<INotificationSender>();
    private readonly IRefundService _refunds = Substitute.For<IRefundService>();

    private BookingEmailSender Emails => new(_notifications, _sender, TestEmails.Settings);

    [Fact]
    public async Task Albanian_profiles_get_the_email_in_albanian_with_a_ticket_link()
    {
        var userId = Contact(Language.Sq);
        var bookingId = Guid.NewGuid();

        var sent = await Emails.SendAsync(userId, new BookingEmail(BookingEmailKind.Confirmed, bookingId, "GV12345678"), CancellationToken.None);

        Assert.True(sent);
        await _sender.Received(1).SendEmailAsync(
            Address,
            "Rezervimi GV12345678 u konfirmua",
            Arg.Is<string>(body => body.Contains("Bileta është gati") && body.Contains($"http://localhost:5173/bookings/{bookingId}")),
            Arg.Any<CancellationToken>());
    }

    [Fact]
    public async Task English_profiles_get_the_reminder_in_english_with_the_local_start_time()
    {
        var userId = Contact(Language.En);
        var startsAt = new DateTime(2026, 7, 1, 8, 30, 0, DateTimeKind.Utc);

        await Emails.SendAsync(
            userId, new BookingEmail(BookingEmailKind.Reminder, Guid.NewGuid(), "GV1", startsAt, "Garazhi Ulpiana"), CancellationToken.None);

        await _sender.Received(1).SendEmailAsync(
            Address,
            "Your parking starts soon (GV1)",
            Arg.Is<string>(body => body.Contains("Parking: Garazhi Ulpiana") && body.Contains("Starts: 01.07.2026 10:30")),
            Arg.Any<CancellationToken>());
    }

    [Fact]
    public async Task Nothing_is_sent_when_the_user_turned_email_off()
    {
        var userId = Guid.NewGuid();
        _notifications.FindContactAsync(userId, Arg.Any<CancellationToken>()).Returns(new NotificationContact(Address, false, true));

        var sent = await Emails.SendAsync(userId, new BookingEmail(BookingEmailKind.Confirmed, Guid.NewGuid(), "GV1"), CancellationToken.None);

        Assert.False(sent);
        await _sender.DidNotReceiveWithAnyArgs().SendEmailAsync(default!, default!, default!, default);
    }

    [Fact]
    public async Task A_refund_sends_the_refunded_amount()
    {
        var cancelled = TestBookings.Cancelled(TestBookings.With(BookingStatus.Cancelled));
        Contact(Language.Sq, cancelled.CustomerId);
        _refunds.RefundCancelledBookingAsync(cancelled.BookingId, cancelled.CancelledAt, Arg.Any<CancellationToken>())
            .Returns([new Refund { Amount = 2.25m, Status = RefundStatus.Succeeded }, new Refund { Amount = 9m, Status = RefundStatus.Failed }]);

        await new RefundObserver(_refunds, Emails).OnEventAsync(cancelled, CancellationToken.None);

        await _sender.Received(1).SendEmailAsync(
            Address,
            $"Rimbursimi për rezervimin {cancelled.Reference}",
            Arg.Is<string>(body => body.Contains("Shuma: 2.25 €")),
            Arg.Any<CancellationToken>());
    }

    [Fact]
    public async Task A_cancellation_without_a_refund_sends_no_refund_email()
    {
        var cancelled = TestBookings.Cancelled(TestBookings.With(BookingStatus.Cancelled));
        Contact(Language.Sq, cancelled.CustomerId);
        _refunds.RefundCancelledBookingAsync(cancelled.BookingId, cancelled.CancelledAt, Arg.Any<CancellationToken>()).Returns([]);

        await new RefundObserver(_refunds, Emails).OnEventAsync(cancelled, CancellationToken.None);

        await _sender.DidNotReceiveWithAnyArgs().SendEmailAsync(default!, default!, default!, default);
    }

    [Fact]
    public async Task Reminders_add_a_notification_and_an_email_and_a_failing_email_does_not_stop_the_rest()
    {
        var clock = new FixedClock(new DateTimeOffset(2026, 7, 1, 8, 0, 0, TimeSpan.Zero));
        var first = Contact(Language.Sq);
        var second = Guid.NewGuid();
        _notifications.FindContactAsync(second, Arg.Any<CancellationToken>()).Returns(new NotificationContact("other@example.test", true, true));
        _sender.SendEmailAsync(Address, Arg.Any<string>(), Arg.Any<string>(), Arg.Any<CancellationToken>()).ThrowsAsync(new InvalidOperationException("smtp down"));
        var reminders = Substitute.For<IBookingReminderRepository>();
        var now = clock.GetUtcNow().UtcDateTime;
        reminders.ListDueAsync(now, now.AddHours(1), Arg.Any<CancellationToken>()).Returns(
        [
            new DueReminder(Guid.NewGuid(), first, "GV1", now.AddMinutes(30), "Lot A"),
            new DueReminder(Guid.NewGuid(), second, "GV2", now.AddMinutes(50), "Lot B"),
        ]);
        var written = new List<Notification>();
        await _notifications.AddAsync(Arg.Do<IReadOnlyCollection<Notification>>(written.AddRange), Arg.Any<CancellationToken>());

        var count = await new BookingReminderService(reminders, _notifications, Emails, clock, NullLogger<BookingReminderService>.Instance)
            .SendDueAsync(CancellationToken.None);

        Assert.Equal(2, count);
        Assert.All(written, n => Assert.Equal(BookingNotificationTypes.Reminder, n.Type));
        Assert.Equal([first, second], written.Select(n => n.UserId));
        await _sender.Received(1).SendEmailAsync("other@example.test", Arg.Any<string>(), Arg.Any<string>(), Arg.Any<CancellationToken>());
    }

    private sealed class FixedClock(DateTimeOffset now) : TimeProvider
    {
        public override DateTimeOffset GetUtcNow() => now;
    }

    private Guid Contact(Language language, Guid? userId = null)
    {
        var id = userId ?? Guid.NewGuid();
        _notifications.FindContactAsync(id, Arg.Any<CancellationToken>()).Returns(new NotificationContact(Address, true, true, language));
        return id;
    }
}
