using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using GjejVend.Infrastructure.IntegrationTests;

namespace GjejVend.Api.IntegrationTests;

public sealed class TestCheckoutFlowTests(DatabaseApiFactory factory) : IClassFixture<DatabaseApiFactory>
{
    [Fact]
    public async Task The_driver_pays_on_the_test_checkout_page_and_the_booking_is_confirmed()
    {
        await using var connection = await factory.OpenAsync();
        var location = await connection.CreateLocationAsync(capacity: 2);
        var driver = await connection.CreateUserAsync();
        var stranger = await connection.CreateUserAsync();
        using var client = factory.ClientFor(driver);
        var booking = await BookAsync(client, location);

        using var pay = await client.PostAsync($"/api/payments/bookings/{booking}/pay", null);
        var checkoutUrl = (await pay.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("checkoutUrl").GetString()!;
        var reference = checkoutUrl.Split('/').Last();

        using (var other = factory.ClientFor(stranger))
        {
            Assert.Equal(HttpStatusCode.NotFound, (await other.GetAsync($"/api/payments/test-checkout/{reference}")).StatusCode);
            Assert.Equal(HttpStatusCode.NotFound, (await other.PostAsync($"/api/payments/test-checkout/{reference}/pay", null)).StatusCode);
        }

        var details = await client.GetFromJsonAsync<JsonElement>($"/api/payments/test-checkout/{reference}");
        Assert.Equal("Pending", details.GetProperty("status").GetString());
        Assert.Equal($"/bookings/{booking}/pay", details.GetProperty("returnPath").GetString());

        using var paid = await client.PostAsync($"/api/payments/test-checkout/{reference}/pay", null);
        Assert.Equal(HttpStatusCode.OK, paid.StatusCode);
        Assert.Equal("Succeeded", (await paid.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("status").GetString());
        Assert.Equal("confirmed", await connection.ScalarAsync<string>("SELECT status::text FROM bookings WHERE id = $1", booking));

        using var again = await client.PostAsync($"/api/payments/test-checkout/{reference}/pay", null);
        Assert.Equal(HttpStatusCode.OK, again.StatusCode);
        Assert.Equal(1L, await connection.ScalarAsync<long>("SELECT count(*) FROM payments WHERE booking_id = $1 AND status = 'succeeded'", booking));
    }

    [Fact]
    public async Task Signed_out_visitors_cannot_use_the_test_checkout()
    {
        using var anonymous = factory.CreateClient();

        Assert.Equal(HttpStatusCode.Unauthorized, (await anonymous.PostAsync("/api/payments/test-checkout/fake_pay_x/pay", null)).StatusCode);
    }

    private static async Task<Guid> BookAsync(HttpClient client, Guid location)
    {
        var start = DateTimeOffset.UtcNow.AddHours(3);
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
}
