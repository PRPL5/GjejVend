using System.Collections.Concurrent;
using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using GjejVend.Application.Bookings;
using GjejVend.Infrastructure.Bookings;
using GjejVend.Infrastructure.IntegrationTests;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;

namespace GjejVend.Api.IntegrationTests;

public sealed class EmailNotificationFlowTests(DatabaseApiFactory factory) : IClassFixture<DatabaseApiFactory>
{
    private readonly RecordingSender _sent = new();

    [Fact]
    public async Task A_confirmed_booking_emails_a_user_with_email_on_and_nobody_with_it_off()
    {
        var app = WithRecorder();
        await using var connection = await factory.OpenAsync();
        var location = await connection.CreateLocationAsync(capacity: 2);
        var wantsEmail = await connection.CreateUserAsync();
        var noEmail = await connection.CreateUserAsync();
        await connection.ExecuteAsync("UPDATE profiles SET notify_email = false WHERE id = $1", noEmail);

        await ConfirmAsync(app, await BookAsync(app, wantsEmail, location, 3));
        await ConfirmAsync(app, await BookAsync(app, noEmail, location, 3));

        var email = Assert.Single(_sent.Emails);
        Assert.Equal($"{wantsEmail}@example.test", email.To);
        Assert.Contains("u konfirmua", email.Subject);
    }

    [Fact]
    public async Task A_booking_starting_within_the_hour_gets_one_reminder_only()
    {
        var app = WithRecorder();
        await using var connection = await factory.OpenAsync();
        var location = await connection.CreateLocationAsync(capacity: 2);
        var soon = await connection.CreateUserAsync();
        var later = await connection.CreateUserAsync();
        var soonBooking = await BookAsync(app, soon, location, 3);
        var laterBooking = await BookAsync(app, later, location, 5);
        await ConfirmAsync(app, soonBooking);
        await ConfirmAsync(app, laterBooking);
        await connection.ExecuteAsync("UPDATE bookings SET starts_at = now() + interval '30 minutes', ends_at = now() + interval '2 hours' WHERE id = $1", soonBooking);
        _sent.Clear();

        await RemindAsync(app);
        await RemindAsync(app);

        var reminder = Assert.Single(_sent.Emails);
        Assert.Equal($"{soon}@example.test", reminder.To);
        Assert.StartsWith("Parkimi juaj fillon së shpejti", reminder.Subject);
        Assert.Contains("Parkingu: Lot", reminder.Body);
        Assert.Equal(1L, await connection.ScalarAsync<long>(
            "SELECT count(*) FROM notifications WHERE type = 'booking_reminder' AND entity_id = $1 AND user_id = $2", soonBooking, soon));
        Assert.Equal(0L, await connection.ScalarAsync<long>(
            "SELECT count(*) FROM notifications WHERE type = 'booking_reminder' AND entity_id = $1", laterBooking));
    }

    private WebApplicationFactory<Program> WithRecorder() =>
        factory.WithWebHostBuilder(builder => builder.ConfigureTestServices(services => services.AddSingleton<INotificationSender>(_sent)));

    private async Task<Guid> BookAsync(WebApplicationFactory<Program> app, Guid customer, Guid location, int startHours)
    {
        using var client = app.CreateClient();
        client.DefaultRequestHeaders.Authorization = new("Bearer", factory.CreateToken(customer));
        var start = DateTimeOffset.UtcNow.AddHours(startHours);
        using var response = await client.PostAsJsonAsync("/bookings", new
        {
            locationId = location,
            startsAt = start,
            endsAt = start.AddHours(1),
            vehiclePlate = "01-234-KS",
            vehicleType = "car",
        });
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        return (await response.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("id").GetGuid();
    }

    private static async Task ConfirmAsync(WebApplicationFactory<Program> app, Guid booking)
    {
        await using var scope = app.Services.CreateAsyncScope();
        await scope.ServiceProvider.GetRequiredService<IBookingConfirmation>().ConfirmAsync(booking, CancellationToken.None);
    }

    private static async Task RemindAsync(WebApplicationFactory<Program> app)
    {
        await using var scope = app.Services.CreateAsyncScope();
        await scope.ServiceProvider.GetRequiredService<BookingReminderService>().SendDueAsync(CancellationToken.None);
    }

    private sealed record SentEmail(string To, string Subject, string Body);

    private sealed class RecordingSender : INotificationSender
    {
        private readonly ConcurrentQueue<SentEmail> _queue = new();

        public List<SentEmail> Emails => [.. _queue];

        public void Clear() => _queue.Clear();

        public Task SendEmailAsync(string to, string subject, string body, CancellationToken cancellationToken)
        {
            _queue.Enqueue(new SentEmail(to, subject, body));
            return Task.CompletedTask;
        }
    }
}
