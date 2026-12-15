using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;

namespace GjejVend.Api.IntegrationTests;

public sealed class AccountDeletionApiTests(ApiFactory factory) : IClassFixture<ApiFactory>
{
    private HttpClient ClientFor(Guid userId)
    {
        var client = factory.CreateClient();
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", factory.CreateToken(userId));
        return client;
    }

    [Fact]
    public async Task A_deleted_account_is_anonymized_and_can_no_longer_sign_in()
    {
        var user = Guid.NewGuid();
        using var client = ClientFor(user);
        (await client.PutAsJsonAsync("/me/profile", new { firstName = "Arta", lastName = "Krasniqi", phone = "+383 44 123 456", preferredLanguage = "Sq" })).Dispose();
        (await client.PostAsJsonAsync("/me/vehicles", new { plate = "01-234-AB", vehicleType = "Car" })).Dispose();

        using var deleted = await client.DeleteAsync(new Uri("/me", UriKind.Relative));
        Assert.Equal(HttpStatusCode.NoContent, deleted.StatusCode);

        using var again = ClientFor(user);
        using var profile = await again.GetAsync(new Uri("/me/profile", UriKind.Relative));
        Assert.Equal(HttpStatusCode.Unauthorized, profile.StatusCode);
        Assert.Equal("application/problem+json", profile.Content.Headers.ContentType?.MediaType);
        var problem = await profile.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal("account_deleted", problem.GetProperty("code").GetString());

        var stored = (await factory.Store.FindProfileAsync(user))!;
        Assert.Equal(GjejVend.Domain.Identity.AccountStatus.Deleted, stored.Status);
        Assert.NotNull(stored.DeletedAt);
        Assert.Null(stored.FirstName);
        Assert.Null(stored.LastName);
        Assert.Null(stored.Email);
        Assert.Null(stored.Phone);
        Assert.Empty(await factory.Store.ListVehiclesAsync(user));
    }

    [Fact]
    public async Task An_owner_with_car_parks_must_remove_them_first()
    {
        var owner = Guid.NewGuid();
        using var client = ClientFor(owner);
        (await client.PostAsJsonAsync("/api/providers", new { providerType = "Individual", displayName = "Owner" })).Dispose();
        using var lot = await client.PostAsJsonAsync("/api/listings", new
        {
            name = "Parking Qendra",
            addressLine = "Rr. Agim Ramadani 12",
            latitude = 42.6629m,
            longitude = 21.1655m,
            parkingType = "Garage",
            inventoryMode = "Capacity",
            totalCapacity = 10,
        });
        Assert.Equal(HttpStatusCode.Created, lot.StatusCode);

        using var deleted = await client.DeleteAsync(new Uri("/me", UriKind.Relative));

        Assert.Equal(HttpStatusCode.Conflict, deleted.StatusCode);
        var problem = await deleted.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal("account_has_lots", problem.GetProperty("code").GetString());
        using var profile = await client.GetAsync(new Uri("/me/profile", UriKind.Relative));
        Assert.Equal(HttpStatusCode.OK, profile.StatusCode);
    }

    [Fact]
    public async Task Deleting_needs_sign_in()
    {
        using var client = factory.CreateClient();
        using var deleted = await client.DeleteAsync(new Uri("/me", UriKind.Relative));
        Assert.Equal(HttpStatusCode.Unauthorized, deleted.StatusCode);
    }
}
