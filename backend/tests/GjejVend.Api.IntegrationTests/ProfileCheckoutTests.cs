using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using GjejVend.Infrastructure.IntegrationTests;

namespace GjejVend.Api.IntegrationTests;

public sealed class ProfileCheckoutTests(DatabaseApiFactory factory) : IClassFixture<DatabaseApiFactory>
{
    [Fact]
    public async Task The_default_plate_is_prefilled_at_checkout()
    {
        await using var connection = await factory.OpenAsync();
        var location = await connection.CreateLocationAsync(capacity: 3);
        using var client = factory.ClientFor(await connection.CreateUserAsync());

        (await client.PostAsJsonAsync("/me/vehicles", new { plate = "01-234-ab", vehicleType = "Car" })).Dispose();
        using var van = await client.PostAsJsonAsync("/me/vehicles", new { plate = "02-567-KS", vehicleType = "Van", isDefault = true });
        Assert.Equal(HttpStatusCode.Created, van.StatusCode);

        var start = DateTimeOffset.UtcNow.AddHours(1);
        var preview = await client.GetFromJsonAsync<JsonElement>(
            $"/bookings/preview?locationId={location}&startsAt={Uri.EscapeDataString(start.ToString("O"))}&endsAt={Uri.EscapeDataString(start.AddHours(2).ToString("O"))}");

        Assert.Equal("02-567-KS", preview.GetProperty("defaultVehicle").GetProperty("plate").GetString());
        Assert.Equal("Van", preview.GetProperty("defaultVehicle").GetProperty("vehicleType").GetString());
        Assert.Equal(1L, await connection.ScalarAsync<long>(
            "SELECT count(*) FROM vehicles WHERE user_id = (SELECT user_id FROM vehicles WHERE plate = '02-567-KS') AND is_default"));
    }

    [Fact]
    public async Task Profile_changes_are_saved_in_the_database()
    {
        await using var connection = await factory.OpenAsync();
        var user = await connection.CreateUserAsync();
        using var client = factory.ClientFor(user);

        using var saved = await client.PutAsJsonAsync("/me/profile", new
        {
            firstName = "Arta",
            lastName = "Krasniqi",
            preferredLanguage = "Sr",
            notifyEmail = true,
            notifyPush = false,
            notifyBooking = true,
            notifyMarketing = false,
            avatarPath = $"{user}/me.png",
        });
        Assert.Equal(HttpStatusCode.OK, saved.StatusCode);

        Assert.Equal("Arta|sr|false|" + user + "/me.png", await connection.ScalarAsync<string>(
            "SELECT first_name || '|' || preferred_language || '|' || notify_push || '|' || avatar_path FROM profiles WHERE id = $1", user));
    }
}
