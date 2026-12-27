using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using GjejVend.Infrastructure.IntegrationTests;

namespace GjejVend.Api.IntegrationTests;

public sealed class AccountDeletionFlowTests(DatabaseApiFactory factory) : IClassFixture<DatabaseApiFactory>
{
    [Fact]
    public async Task Old_bookings_stay_for_the_owner_without_the_customers_personal_data()
    {
        await using var connection = await factory.OpenAsync();
        var location = await connection.CreateLocationAsync(capacity: 3);
        var customer = await connection.CreateUserAsync();
        var owner = await connection.ScalarAsync<Guid>(
            "SELECT p.owner_id FROM parking_locations l JOIN parking_providers p ON p.id = l.provider_id WHERE l.id = $1", location);
        await connection.ExecuteAsync("UPDATE profiles SET first_name = 'Arta', phone = '+38344123456' WHERE id = $1", customer);
        var booking = await connection.BookAsync(customer, location);
        foreach (var step in new[] { "status = 'confirmed'", "status = 'active', checked_in_at = now()", "status = 'completed', checked_out_at = now()" })
            await connection.ExecuteAsync($"UPDATE bookings SET {step} WHERE id = $1", booking);
        await connection.ExecuteAsync("INSERT INTO favorite_locations (user_id, location_id) VALUES ($1, $2)", customer, location);
        using var client = factory.ClientFor(customer);
        (await client.PostAsJsonAsync("/me/vehicles", new { plate = "01-234-AB", vehicleType = "Car" })).Dispose();

        using var deleted = await client.DeleteAsync(new Uri("/me", UriKind.Relative));
        Assert.Equal(HttpStatusCode.NoContent, deleted.StatusCode);

        Assert.Equal("deleted|true|true|true|true", await connection.ScalarAsync<string>(
            "SELECT status || '|' || (first_name IS NULL) || '|' || (email IS NULL) || '|' || (phone IS NULL) || '|' || (deleted_at IS NOT NULL) FROM profiles WHERE id = $1", customer));
        Assert.Equal(0L, await connection.ScalarAsync<long>("SELECT count(*) FROM vehicles WHERE user_id = $1", customer));
        Assert.Equal(0L, await connection.ScalarAsync<long>("SELECT count(*) FROM favorite_locations WHERE user_id = $1", customer));

        using var ownerClient = factory.ClientFor(owner);
        var from = Uri.EscapeDataString(DateTimeOffset.UtcNow.ToString("O"));
        var to = Uri.EscapeDataString(DateTimeOffset.UtcNow.AddDays(1).ToString("O"));
        var arrivals = await ownerClient.GetFromJsonAsync<JsonElement>($"/owner/arrivals?from={from}&to={to}");
        var arrival = Assert.Single(arrivals.GetProperty("items").EnumerateArray());
        Assert.Equal(booking, arrival.GetProperty("id").GetGuid());
        Assert.DoesNotContain("Arta", arrival.GetRawText(), StringComparison.Ordinal);

        using var signIn = await factory.ClientFor(customer).GetAsync(new Uri("/me/profile", UriKind.Relative));
        Assert.Equal(HttpStatusCode.Unauthorized, signIn.StatusCode);
    }

    [Fact]
    public async Task A_customer_with_an_upcoming_booking_cannot_delete_the_account()
    {
        await using var connection = await factory.OpenAsync();
        var location = await connection.CreateLocationAsync(capacity: 3);
        var customer = await connection.CreateUserAsync();
        await connection.BookAsync(customer, location);
        using var client = factory.ClientFor(customer);

        using var deleted = await client.DeleteAsync(new Uri("/me", UriKind.Relative));

        Assert.Equal(HttpStatusCode.Conflict, deleted.StatusCode);
        var problem = await deleted.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal("account_has_open_bookings", problem.GetProperty("code").GetString());
        Assert.Equal("active", await connection.ScalarAsync<string>("SELECT status FROM profiles WHERE id = $1", customer));
    }
}
