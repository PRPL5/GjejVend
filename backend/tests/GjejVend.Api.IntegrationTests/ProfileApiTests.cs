using GjejVend.Application.Identity;
using GjejVend.Domain.Identity;
using GjejVend.Infrastructure.Persistence;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Net;
using System.Text.Json.Serialization;
using System.Text.Json;

namespace GjejVend.Api.IntegrationTests;

public sealed class ProfileApiTests(ApiFactory factory) : IClassFixture<ApiFactory>
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web) { Converters = { new JsonStringEnumConverter() } };

    private HttpClient NewUser()
    {
        var client = factory.CreateClient();
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", factory.CreateToken(Guid.NewGuid()));
        return client;
    }

    private static async Task<IReadOnlyList<VehicleResponse>> VehiclesAsync(HttpClient client) =>
        (await client.GetFromJsonAsync<PagedResult<VehicleResponse>>("/me/vehicles", Json))!.Items;

    [Fact]
    public async Task Profile_needs_sign_in()
    {
        using var client = factory.CreateClient();
        using var response = await client.GetAsync("/me/profile");
        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    [Fact]
    public async Task User_updates_name_language_and_notifications()
    {
        using var client = NewUser();
        using var saved = await client.PutAsJsonAsync("/me/profile", new
        {
            firstName = "  Arta ",
            lastName = "Krasniqi",
            phone = "+383 44 123 456",
            preferredLanguage = "En",
            notifyEmail = false,
            notifyPush = true,
            notifyBooking = true,
            notifyMarketing = true,
        });
        Assert.Equal(HttpStatusCode.OK, saved.StatusCode);

        var profile = await client.GetFromJsonAsync<ProfileResponse>("/me/profile", Json);
        Assert.Equal("Arta", profile!.FirstName);
        Assert.Equal(Language.En, profile.PreferredLanguage);
        Assert.False(profile.NotifyEmail);
        Assert.True(profile.NotifyMarketing);
    }

    [Theory]
    [InlineData("phone", "abc")]
    [InlineData("avatarPath", "someone-else/photo.jpg")]
    public async Task Profile_rejects_bad_values(string field, string value)
    {
        using var client = NewUser();
        var body = new Dictionary<string, object> { ["preferredLanguage"] = "Sq", [field] = value };
        using var response = await client.PutAsJsonAsync("/me/profile", body);
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task First_vehicle_becomes_default_and_a_new_default_replaces_it()
    {
        using var client = NewUser();
        using var first = await client.PostAsJsonAsync("/me/vehicles", new { plate = "01-234-ab", vehicleType = "Car" });
        Assert.Equal(HttpStatusCode.Created, first.StatusCode);
        var car = await first.Content.ReadFromJsonAsync<VehicleResponse>(Json);
        Assert.Equal("01-234-AB", car!.Plate);
        Assert.True(car.IsDefault);

        using var second = await client.PostAsJsonAsync("/me/vehicles", new { plate = "02 567 KS", vehicleType = "Van", label = "Puna", isDefault = true });
        var van = await second.Content.ReadFromJsonAsync<VehicleResponse>(Json);

        var vehicles = await VehiclesAsync(client);
        Assert.Equal(2, vehicles.Count);
        Assert.Equal(van!.Id, vehicles.Single(v => v.IsDefault).Id);
    }

    [Fact]
    public async Task Same_plate_twice_is_a_conflict_and_bad_plates_are_rejected()
    {
        using var client = NewUser();
        (await client.PostAsJsonAsync("/me/vehicles", new { plate = "01-234-AB", vehicleType = "Car" })).Dispose();

        using var again = await client.PostAsJsonAsync("/me/vehicles", new { plate = "01-234-ab", vehicleType = "Suv" });
        Assert.Equal(HttpStatusCode.Conflict, again.StatusCode);

        using var bad = await client.PostAsJsonAsync("/me/vehicles", new { plate = "!!", vehicleType = "Car" });
        Assert.Equal(HttpStatusCode.BadRequest, bad.StatusCode);
    }

    [Fact]
    public async Task Deleting_the_default_promotes_the_next_vehicle()
    {
        using var client = NewUser();
        (await client.PostAsJsonAsync("/me/vehicles", new { plate = "01-111-AA", vehicleType = "Car" })).Dispose();
        (await client.PostAsJsonAsync("/me/vehicles", new { plate = "01-222-BB", vehicleType = "Motorcycle" })).Dispose();
        var defaultId = (await VehiclesAsync(client)).Single(v => v.IsDefault).Id;

        using var deleted = await client.DeleteAsync($"/me/vehicles/{defaultId}");
        Assert.Equal(HttpStatusCode.NoContent, deleted.StatusCode);

        var left = Assert.Single(await VehiclesAsync(client));
        Assert.Equal("01-222-BB", left.Plate);
        Assert.True(left.IsDefault);
    }

    [Fact]
    public async Task Users_cannot_touch_each_others_vehicles()
    {
        using var owner = NewUser();
        using var created = await owner.PostAsJsonAsync("/me/vehicles", new { plate = "01-333-CC", vehicleType = "Car" });
        var vehicle = await created.Content.ReadFromJsonAsync<VehicleResponse>(Json);

        using var other = NewUser();
        using var update = await other.PutAsJsonAsync($"/me/vehicles/{vehicle!.Id}", new { plate = "01-999-ZZ", vehicleType = "Car" });
        Assert.Equal(HttpStatusCode.NotFound, update.StatusCode);
        using var delete = await other.DeleteAsync($"/me/vehicles/{vehicle.Id}");
        Assert.Equal(HttpStatusCode.NotFound, delete.StatusCode);
        Assert.Empty(await VehiclesAsync(other));
    }
}
