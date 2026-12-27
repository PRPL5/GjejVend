using System.Globalization;
using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using GjejVend.Infrastructure.IntegrationTests;
using GjejVend.Infrastructure.Payments;
using Microsoft.Extensions.DependencyInjection;
using Npgsql;

namespace GjejVend.Api.IntegrationTests;

public sealed class EndToEndFlowTests(DatabaseApiFactory factory) : IClassFixture<DatabaseApiFactory>
{
    private const decimal Lat = 42.6629m;
    private const decimal Lng = 21.1655m;

    [Fact]
    public async Task Driver_finds_books_pays_parks_and_reviews_a_lot_listed_by_an_owner()
    {
        await using var connection = await factory.OpenAsync();
        var ownerId = await connection.CreateUserAsync();
        var adminId = await connection.CreateUserAsync();
        await connection.ExecuteAsync("INSERT INTO user_roles (user_id, role) VALUES ($1, 'admin')", adminId);
        using var owner = factory.ClientFor(ownerId);
        using var admin = factory.ClientFor(adminId);
        using var driver = factory.ClientFor(await connection.CreateUserAsync());
        using var anonymous = factory.CreateClient();

        var lot = await ListLotAsync(owner, ownerId);

        var request = (await admin.GetFromJsonAsync<JsonElement>("/api/admin/verifications"))
            .GetProperty("items").EnumerateArray().Single(v => v.GetProperty("targetId").GetGuid() == lot).GetProperty("id").GetGuid();
        Assert.Equal(HttpStatusCode.OK, await StatusAsync(admin.PostAsJsonAsync($"/api/admin/verifications/{request}/review", new { approve = true, notes = "Documents ok" })));

        var start = DateTimeOffset.UtcNow.AddHours(1);
        var end = start.AddHours(2);
        var window = $"from={Iso(start)}&to={Iso(end)}";

        var hits = await anonymous.GetFromJsonAsync<JsonElement>($"/api/search?lat={Num(Lat)}&lng={Num(Lng)}&radius=1000&{window}");
        var hit = hits.GetProperty("items").EnumerateArray().Single(h => h.GetProperty("locationId").GetGuid() == lot);
        Assert.Equal(5, hit.GetProperty("freeCapacity").GetInt32());

        var page = await anonymous.GetFromJsonAsync<JsonElement>($"/api/listings/{lot}/public");
        Assert.Equal("Parkingu i Testit", page.GetProperty("name").GetString());
        var quote = await anonymous.GetFromJsonAsync<JsonElement>($"/api/listings/{lot}/quote?{window}");
        var price = quote.GetProperty("totalAmount").GetDecimal();
        Assert.Equal(3.00m, price);

        using var created = await driver.PostAsJsonAsync("/bookings", new
        {
            locationId = lot,
            startsAt = start,
            endsAt = end,
            vehiclePlate = "01-234-KS",
            vehicleType = "car",
        });
        Assert.Equal(HttpStatusCode.Created, created.StatusCode);
        var booking = (await created.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("id").GetGuid();
        Assert.Equal(price, await connection.ScalarAsync<decimal>("SELECT total_amount FROM bookings WHERE id = $1", booking));

        Assert.Equal(HttpStatusCode.OK, await StatusAsync(driver.PostAsync($"/api/payments/bookings/{booking}/pay", null)));
        await ConfirmPaymentAsync(connection, booking);

        var ticket = await driver.GetFromJsonAsync<JsonElement>($"/bookings/{booking}");
        Assert.Equal("Confirmed", ticket.GetProperty("status").GetString());
        Assert.Equal("Gate code 2468", ticket.GetProperty("accessInstructions").GetString());
        var token = ticket.GetProperty("ticketToken").GetString();

        using var checkIn = await owner.PostAsJsonAsync("/bookings/check-in", new { locationId = lot, token });
        Assert.Equal("Active", (await checkIn.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("status").GetString());
        using var checkOut = await owner.PostAsJsonAsync("/bookings/check-out", new { locationId = lot, token });
        Assert.Equal("Completed", (await checkOut.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("status").GetString());

        Assert.Equal(HttpStatusCode.Created, await StatusAsync(driver.PostAsJsonAsync($"/bookings/{booking}/review", new { rating = 5, comment = "Easy to find" })));
        var reviews = await anonymous.GetFromJsonAsync<JsonElement>($"/reviews?locationId={lot}");
        Assert.Contains("Easy to find", reviews.GetRawText());

        var earnings = await owner.GetFromJsonAsync<JsonElement>("/api/owner/earnings");
        Assert.Equal(1, earnings.GetProperty("paidBookings").GetInt32());
        Assert.Equal(price, earnings.GetProperty("gross").GetDecimal());
        Assert.Equal(price, earnings.GetProperty("commission").GetDecimal() + earnings.GetProperty("net").GetDecimal());
    }

    private static async Task<Guid> ListLotAsync(HttpClient owner, Guid ownerId)
    {
        Assert.Equal(HttpStatusCode.Created, await StatusAsync(owner.PostAsJsonAsync("/api/providers", new
        {
            providerType = "Individual",
            displayName = "Arben Parking",
        })));

        using var created = await owner.PostAsJsonAsync("/api/listings", new
        {
            name = "Parkingu i Testit",
            addressLine = "Rruga Agim Ramadani 10",
            neighbourhood = "Qendra",
            latitude = Lat,
            longitude = Lng,
            parkingType = "OutdoorLot",
            inventoryMode = "Capacity",
            totalCapacity = 5,
            accessInstructions = "Gate code 2468",
        });
        Assert.Equal(HttpStatusCode.Created, created.StatusCode);
        var lot = (await created.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("id").GetGuid();

        var week = Enumerable.Range(1, 7).Select(day => new { weekday = day, opensAt = "00:00", closesAt = "00:00" });
        Assert.Equal(HttpStatusCode.OK, await StatusAsync(owner.PutAsJsonAsync($"/api/listings/{lot}/hours", week)));
        Assert.True((await owner.PostAsJsonAsync($"/api/listings/{lot}/rates", new { hourlyRate = 1.50m })).IsSuccessStatusCode);
        Assert.True((await owner.PostAsJsonAsync($"/api/listings/{lot}/submit", new { documentPaths = new[] { $"{ownerId}/ownership.pdf" } })).IsSuccessStatusCode);
        return lot;
    }

    private async Task ConfirmPaymentAsync(NpgsqlConnection connection, Guid booking)
    {
        var reference = await connection.ScalarAsync<string>(
            "SELECT provider_reference FROM payments WHERE booking_id = $1 AND status = 'pending' ORDER BY created_at DESC LIMIT 1", booking);
        var body = $$"""{"type":"payment.succeeded","reference":"{{reference}}"}""";
        using var webhook = new HttpRequestMessage(HttpMethod.Post, "/api/payments/webhook") { Content = new StringContent(body) };
        webhook.Headers.Add("X-Signature", factory.Services.GetRequiredService<FakePaymentGateway>().Sign(body));
        using var response = await factory.CreateClient().SendAsync(webhook);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
    }

    private static async Task<HttpStatusCode> StatusAsync(Task<HttpResponseMessage> call)
    {
        using var response = await call;
        return response.StatusCode;
    }

    private static string Iso(DateTimeOffset time) => Uri.EscapeDataString(time.ToString("O"));

    private static string Num(decimal value) => value.ToString(CultureInfo.InvariantCulture);
}
