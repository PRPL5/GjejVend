using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using GjejVend.Infrastructure.IntegrationTests;
using Npgsql;

namespace GjejVend.Api.IntegrationTests;

public sealed class LotBookingGuardsTests(DatabaseApiFactory factory) : IClassFixture<DatabaseApiFactory>
{
    private static object Lot(string inventoryMode = "Capacity", int capacity = 3, object? parkingType = null) => new
    {
        name = "Lot",
        addressLine = "Street 1",
        latitude = 42.6629m,
        longitude = 21.1655m,
        parkingType = parkingType ?? "OutdoorLot",
        inventoryMode,
        totalCapacity = capacity,
    };

    private static async Task<(Guid Location, Guid Owner, Guid Customer, Guid Booking)> BookedLotAsync(NpgsqlConnection connection)
    {
        var location = await connection.CreateLocationAsync(capacity: 3);
        var owner = await connection.ScalarAsync<Guid>(
            "SELECT p.owner_id FROM parking_locations l JOIN parking_providers p ON p.id = l.provider_id WHERE l.id = $1", location);
        var customer = await connection.CreateUserAsync();
        var booking = await connection.BookAsync(customer, location, 5, 7);
        await connection.ExecuteAsync("UPDATE bookings SET status = 'confirmed' WHERE id = $1", booking);
        return (location, owner, customer, booking);
    }

    private static async Task<string?> CodeAsync(HttpResponseMessage response) =>
        (await response.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("code").GetString();

    [Fact]
    public async Task A_lot_with_upcoming_bookings_cannot_be_deleted_until_they_end()
    {
        await using var connection = await factory.OpenAsync();
        var (location, owner, _, booking) = await BookedLotAsync(connection);
        using var client = factory.ClientFor(owner);

        using var refused = await client.DeleteAsync(new Uri($"/api/listings/{location}", UriKind.Relative));
        await connection.ExecuteAsync("UPDATE bookings SET status = 'cancelled' WHERE id = $1", booking);
        using var deleted = await client.DeleteAsync(new Uri($"/api/listings/{location}", UriKind.Relative));

        Assert.Equal(HttpStatusCode.Conflict, refused.StatusCode);
        Assert.Equal("lot_has_open_bookings", await CodeAsync(refused));
        Assert.Equal(HttpStatusCode.NoContent, deleted.StatusCode);
    }

    [Fact]
    public async Task An_expired_hold_does_not_block_deleting_the_lot()
    {
        await using var connection = await factory.OpenAsync();
        var location = await connection.CreateLocationAsync();
        var owner = await connection.ScalarAsync<Guid>(
            "SELECT p.owner_id FROM parking_locations l JOIN parking_providers p ON p.id = l.provider_id WHERE l.id = $1", location);
        var hold = await connection.BookAsync(await connection.CreateUserAsync(), location, 5, 7);
        await connection.ExecuteAsync("UPDATE bookings SET expires_at = now() - interval '1 minute' WHERE id = $1", hold);
        using var client = factory.ClientFor(owner);

        using var deleted = await client.DeleteAsync(new Uri($"/api/listings/{location}", UriKind.Relative));

        Assert.Equal(HttpStatusCode.NoContent, deleted.StatusCode);
    }

    [Fact]
    public async Task The_way_a_lot_sells_its_spots_cannot_change_while_it_has_bookings()
    {
        await using var connection = await factory.OpenAsync();
        var (location, owner, _, _) = await BookedLotAsync(connection);
        using var client = factory.ClientFor(owner);

        using var switched = await client.PutAsJsonAsync($"/api/listings/{location}", Lot("Spaces"));
        using var edited = await client.PutAsJsonAsync($"/api/listings/{location}", Lot(capacity: 4));

        Assert.Equal(HttpStatusCode.Conflict, switched.StatusCode);
        Assert.Equal("lot_has_open_bookings", await CodeAsync(switched));
        Assert.Equal(HttpStatusCode.OK, edited.StatusCode);
    }

    [Fact]
    public async Task Extending_at_a_suspended_lot_says_the_parking_is_unavailable()
    {
        await using var connection = await factory.OpenAsync();
        var (location, _, customer, booking) = await BookedLotAsync(connection);
        await connection.ExecuteAsync("UPDATE parking_locations SET listing_status = 'suspended' WHERE id = $1", location);
        using var client = factory.ClientFor(customer);

        using var extended = await client.PostAsJsonAsync($"/bookings/{booking}/extend", new { endsAt = DateTimeOffset.UtcNow.AddHours(9) });

        Assert.Equal(HttpStatusCode.Conflict, extended.StatusCode);
        Assert.Equal("booking_location_unavailable", await CodeAsync(extended));
    }

    [Theory]
    [InlineData("/api/search?lat=42.66&lng=21.16&from=0001-01-02T00:00:00Z&to=9999-12-30T00:00:00Z")]
    [InlineData("/api/listings/{0}/availability?from=0001-01-02T00:00:00Z&to=9999-12-30T00:00:00Z")]
    [InlineData("/api/listings/{0}/quote?from=2027-01-01T00:00:00Z&to=2127-01-01T00:00:00Z")]
    public async Task Endless_periods_are_refused(string path)
    {
        await using var connection = await factory.OpenAsync();
        var location = await connection.CreateLocationAsync();
        using var client = factory.CreateClient();

        using var response = await client.GetAsync(new Uri(path.Replace("{0}", location.ToString(), StringComparison.Ordinal), UriKind.Relative));

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task A_booking_cannot_last_longer_than_a_year()
    {
        await using var connection = await factory.OpenAsync();
        var location = await connection.CreateLocationAsync();
        using var client = factory.ClientFor(await connection.CreateUserAsync());
        var start = DateTimeOffset.UtcNow.AddHours(1);

        using var response = await client.PostAsJsonAsync("/bookings", new
        {
            locationId = location,
            startsAt = start,
            endsAt = start.AddDays(400),
            vehiclePlate = "01-234-KS",
            vehicleType = "Car",
        });

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task Values_the_database_refuses_are_a_bad_request_not_a_server_error()
    {
        await using var connection = await factory.OpenAsync();
        var (location, owner, _, _) = await BookedLotAsync(connection);
        await connection.ExecuteAsync("UPDATE parking_locations SET offline_occupied = 2 WHERE id = $1", location);
        using var client = factory.ClientFor(owner);

        using var tooSmall = await client.PostAsJsonAsync($"/api/listings/{location}/rates", new { hourlyRate = 0.001m });
        using var tooLarge = await client.PostAsJsonAsync($"/api/listings/{location}/rates", new { hourlyRate = 1_000_000_000m });
        using var numericEnum = await client.PutAsJsonAsync($"/api/listings/{location}", Lot(parkingType: 99));
        using var belowTaken = await client.PutAsJsonAsync($"/api/listings/{location}", Lot(capacity: 1));

        Assert.All([tooSmall, tooLarge, numericEnum, belowTaken], r => Assert.Equal(HttpStatusCode.BadRequest, r.StatusCode));
        Assert.Contains("2 spots marked as taken", await belowTaken.Content.ReadAsStringAsync(), StringComparison.Ordinal);
    }

    [Fact]
    public async Task Overlong_texts_are_refused()
    {
        await using var connection = await factory.OpenAsync();
        var (location, owner, customer, _) = await BookedLotAsync(connection);
        using var ownerClient = factory.ClientFor(owner);
        using var customerClient = factory.ClientFor(customer);
        var tooLong = new string('x', 3000);

        using var lot = await ownerClient.PutAsJsonAsync($"/api/listings/{location}", new { name = tooLong, addressLine = "Street 1", latitude = 42.6629m, longitude = 21.1655m, parkingType = "OutdoorLot", inventoryMode = "Capacity", totalCapacity = 3 });
        using var provider = await customerClient.PostAsJsonAsync("/api/providers", new { providerType = "Individual", displayName = tooLong });
        using var report = await customerClient.PostAsJsonAsync("/api/reports", new { locationId = location, category = "Inaccurate", description = tooLong });

        Assert.All([lot, provider, report], r => Assert.Equal(HttpStatusCode.BadRequest, r.StatusCode));
    }

    [Fact]
    public async Task Earnings_accept_a_date_without_a_time_zone()
    {
        await using var connection = await factory.OpenAsync();
        var (_, owner, _, _) = await BookedLotAsync(connection);
        using var client = factory.ClientFor(owner);

        using var response = await client.GetAsync(new Uri("/api/owner/earnings?from=2026-01-01&to=2027-01-01", UriKind.Relative));

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
    }

    [Fact]
    public async Task A_space_with_an_upcoming_booking_cannot_be_deleted()
    {
        await using var connection = await factory.OpenAsync();
        var location = await connection.CreateLocationAsync(inventoryMode: "spaces");
        var space = await connection.AddSpaceAsync(location);
        var booking = await connection.BookAsync(await connection.CreateUserAsync(), location);
        using var client = factory.ClientFor(await connection.OwnerOfAsync(location));

        using var refused = await client.DeleteAsync(new Uri($"/api/listings/{location}/spaces/{space}", UriKind.Relative));
        await connection.ExecuteAsync("UPDATE bookings SET status = 'cancelled' WHERE id = $1", booking);
        using var deleted = await client.DeleteAsync(new Uri($"/api/listings/{location}/spaces/{space}", UriKind.Relative));

        Assert.Equal("space_has_open_bookings", await CodeAsync(refused));
        Assert.Equal(HttpStatusCode.NoContent, deleted.StatusCode);
    }
}
