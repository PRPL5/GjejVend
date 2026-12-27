using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using GjejVend.Infrastructure.IntegrationTests;
using Npgsql;

namespace GjejVend.Api.IntegrationTests;

public sealed class AdminUsersTests(DatabaseApiFactory factory) : IClassFixture<DatabaseApiFactory>
{
    private static async Task<Guid> CreateAdminAsync(NpgsqlConnection connection)
    {
        var admin = await connection.CreateUserAsync();
        await connection.ExecuteAsync("INSERT INTO user_roles (user_id, role) VALUES ($1, 'admin')", admin);
        return admin;
    }

    private static string[] Roles(JsonElement user) =>
        user.GetProperty("roles").EnumerateArray().Select(r => r.GetString()!).ToArray();

    [Fact]
    public async Task A_user_who_is_not_an_admin_gets_403()
    {
        await using var connection = await factory.OpenAsync();
        using var client = factory.ClientFor(await connection.CreateUserAsync());

        using var list = await client.GetAsync(new Uri("/api/admin/users", UriKind.Relative));
        using var grant = await client.PutAsync(new Uri($"/api/admin/users/{Guid.NewGuid()}/roles/Admin", UriKind.Relative), null);

        Assert.Equal(HttpStatusCode.Forbidden, list.StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, grant.StatusCode);
    }

    [Fact]
    public async Task An_admin_promotes_another_user_and_the_change_is_audited()
    {
        await using var connection = await factory.OpenAsync();
        var admin = await CreateAdminAsync(connection);
        var user = await connection.CreateUserAsync();
        using var client = factory.ClientFor(admin);

        using var granted = await client.PutAsync(new Uri($"/api/admin/users/{user}/roles/Admin", UriKind.Relative), null);

        Assert.Equal(HttpStatusCode.OK, granted.StatusCode);
        Assert.Contains("Admin", Roles(await granted.Content.ReadFromJsonAsync<JsonElement>()));
        Assert.Equal(admin, await connection.ScalarAsync<Guid>(
            "SELECT granted_by FROM user_roles WHERE user_id = $1 AND role = 'admin'", user));
        Assert.Equal(1L, await connection.ScalarAsync<long>(
            "SELECT count(*) FROM audit_logs WHERE entity_type = 'user_roles' AND actor_id = $1 AND metadata::text LIKE '%' || $2 || '%'", admin, user.ToString()));
        using var promoted = factory.ClientFor(user);
        using var list = await promoted.GetAsync(new Uri("/api/admin/users", UriKind.Relative));
        Assert.Equal(HttpStatusCode.OK, list.StatusCode);
    }

    [Fact]
    public async Task An_admin_finds_users_by_email_with_their_roles()
    {
        await using var connection = await factory.OpenAsync();
        var admin = await CreateAdminAsync(connection);
        var user = await connection.CreateUserAsync();
        using var client = factory.ClientFor(admin);
        (await client.PutAsync(new Uri($"/api/admin/users/{user}/roles/Provider", UriKind.Relative), null)).Dispose();

        var found = await client.GetFromJsonAsync<JsonElement>($"/api/admin/users?q={user.ToString()[..13]}");

        var match = Assert.Single(found.GetProperty("items").EnumerateArray());
        Assert.Equal(user, match.GetProperty("id").GetGuid());
        Assert.Equal(["Customer", "Provider"], Roles(match));
    }

    [Fact]
    public async Task An_admin_removes_a_role_but_not_their_own_admin_role()
    {
        await using var connection = await factory.OpenAsync();
        var admin = await CreateAdminAsync(connection);
        var user = await connection.CreateUserAsync();
        using var client = factory.ClientFor(admin);
        (await client.PutAsync(new Uri($"/api/admin/users/{user}/roles/Provider", UriKind.Relative), null)).Dispose();

        using var removed = await client.DeleteAsync(new Uri($"/api/admin/users/{user}/roles/Provider", UriKind.Relative));
        using var own = await client.DeleteAsync(new Uri($"/api/admin/users/{admin}/roles/Admin", UriKind.Relative));

        Assert.Equal(HttpStatusCode.OK, removed.StatusCode);
        Assert.Equal(["Customer"], Roles(await removed.Content.ReadFromJsonAsync<JsonElement>()));
        Assert.Equal(HttpStatusCode.Conflict, own.StatusCode);
        Assert.Equal("cannot_remove_own_admin", (await own.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("code").GetString());
        Assert.Equal(1L, await connection.ScalarAsync<long>("SELECT count(*) FROM user_roles WHERE user_id = $1 AND role = 'admin'", admin));
    }

    [Fact]
    public async Task The_customer_role_and_unknown_users_cannot_be_changed()
    {
        await using var connection = await factory.OpenAsync();
        var admin = await CreateAdminAsync(connection);
        var user = await connection.CreateUserAsync();
        using var client = factory.ClientFor(admin);

        using var customer = await client.DeleteAsync(new Uri($"/api/admin/users/{user}/roles/Customer", UriKind.Relative));
        using var unknown = await client.PutAsync(new Uri($"/api/admin/users/{Guid.NewGuid()}/roles/Provider", UriKind.Relative), null);

        Assert.Equal(HttpStatusCode.BadRequest, customer.StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, unknown.StatusCode);
    }

    [Fact]
    public async Task Removing_the_owner_role_takes_the_lots_offline_and_blocks_owner_tools_until_it_is_granted_again()
    {
        await using var connection = await factory.OpenAsync();
        var location = await connection.CreateLocationAsync();
        var ownerId = await connection.OwnerOfAsync(location);
        using var admin = factory.ClientFor(await CreateAdminAsync(connection));
        using var owner = factory.ClientFor(ownerId);

        (await admin.DeleteAsync(new Uri($"/api/admin/users/{ownerId}/roles/Provider", UriKind.Relative))).Dispose();
        using var blocked = await owner.GetAsync(new Uri("/api/listings/mine", UriKind.Relative));
        using var hidden = await factory.CreateClient().GetAsync(new Uri($"/api/listings/{location}/public", UriKind.Relative));
        (await admin.PutAsync(new Uri($"/api/admin/users/{ownerId}/roles/Provider", UriKind.Relative), null)).Dispose();
        using var restored = await owner.GetAsync(new Uri("/api/listings/mine", UriKind.Relative));

        Assert.Equal(HttpStatusCode.Forbidden, blocked.StatusCode);
        Assert.Equal("owner_access_removed", await CodeAsync(blocked));
        Assert.Equal(HttpStatusCode.NotFound, hidden.StatusCode);
        Assert.Equal(HttpStatusCode.OK, restored.StatusCode);
        Assert.Equal("draft", await connection.ScalarAsync<string>("SELECT listing_status FROM parking_locations WHERE id = $1", location));
    }

    [Fact]
    public async Task A_removed_owner_can_still_check_in_drivers_who_already_booked()
    {
        await using var connection = await factory.OpenAsync();
        var location = await connection.CreateLocationAsync();
        var ownerId = await connection.OwnerOfAsync(location);
        var booking = await connection.BookAsync(await connection.CreateUserAsync(), location);
        await connection.ExecuteAsync("UPDATE bookings SET status = 'confirmed' WHERE id = $1", booking);
        using var admin = factory.ClientFor(await CreateAdminAsync(connection));
        using var owner = factory.ClientFor(ownerId);

        (await admin.DeleteAsync(new Uri($"/api/admin/users/{ownerId}/roles/Provider", UriKind.Relative))).Dispose();
        using var checkIn = await owner.PostAsync(new Uri($"/bookings/{booking}/check-in", UriKind.Relative), null);

        Assert.Equal(HttpStatusCode.OK, checkIn.StatusCode);
    }

    [Theory]
    [InlineData("DELETE", "roles/Provider")]
    [InlineData("PUT", "suspension")]
    public async Task A_lot_cannot_be_approved_while_its_owner_is_removed_or_suspended(string method, string change)
    {
        await using var connection = await factory.OpenAsync();
        var location = await connection.CreateLocationAsync();
        var ownerId = await connection.OwnerOfAsync(location);
        await connection.ExecuteAsync("UPDATE parking_locations SET listing_status = 'pending_review' WHERE id = $1", location);
        var request = await connection.ScalarAsync<Guid>(
            "INSERT INTO verification_requests (location_id, submitted_by, document_paths) VALUES ($1, $2, ARRAY['x/a.pdf']) RETURNING id", location, ownerId);
        using var admin = factory.ClientFor(await CreateAdminAsync(connection));
        using var message = new HttpRequestMessage(new HttpMethod(method), $"/api/admin/users/{ownerId}/{change}");
        (await admin.SendAsync(message)).EnsureSuccessStatusCode().Dispose();

        using var approved = await admin.PostAsJsonAsync($"/api/admin/verifications/{request}/review", new { approve = true });

        Assert.Equal(HttpStatusCode.BadRequest, approved.StatusCode);
        Assert.Equal("pending_review", await connection.ScalarAsync<string>("SELECT listing_status FROM parking_locations WHERE id = $1", location));
    }

    [Fact]
    public async Task A_suspended_account_is_locked_out_and_its_lots_go_offline_until_it_is_reactivated()
    {
        await using var connection = await factory.OpenAsync();
        var location = await connection.CreateLocationAsync();
        var ownerId = await connection.OwnerOfAsync(location);
        var adminId = await CreateAdminAsync(connection);
        using var admin = factory.ClientFor(adminId);
        using var owner = factory.ClientFor(ownerId);

        using var suspended = await admin.PutAsync(new Uri($"/api/admin/users/{ownerId}/suspension", UriKind.Relative), null);
        using var blocked = await owner.GetAsync(new Uri("/me/profile", UriKind.Relative));
        var lotStatus = await connection.ScalarAsync<string>("SELECT listing_status FROM parking_locations WHERE id = $1", location);
        using var reactivated = await admin.DeleteAsync(new Uri($"/api/admin/users/{ownerId}/suspension", UriKind.Relative));
        using var allowed = await owner.GetAsync(new Uri("/me/profile", UriKind.Relative));

        Assert.Equal("Suspended", (await suspended.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("status").GetString());
        Assert.Equal(HttpStatusCode.Unauthorized, blocked.StatusCode);
        Assert.Equal("account_suspended", await CodeAsync(blocked));
        Assert.Equal("draft", lotStatus);
        Assert.Equal("Active", (await reactivated.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("status").GetString());
        Assert.Equal(HttpStatusCode.OK, allowed.StatusCode);
        Assert.Equal("""{"status": {"to": "suspended", "from": "active"}}""", await connection.ScalarAsync<string>(
            "SELECT metadata::text FROM audit_logs WHERE entity_type = 'profiles' AND entity_id = $1 AND actor_id = $2 ORDER BY created_at LIMIT 1", ownerId, adminId));
    }

    [Fact]
    public async Task Admins_cannot_suspend_themselves_and_others_cannot_suspend_anyone()
    {
        await using var connection = await factory.OpenAsync();
        var adminId = await CreateAdminAsync(connection);
        using var admin = factory.ClientFor(adminId);
        using var driver = factory.ClientFor(await connection.CreateUserAsync());

        using var self = await admin.PutAsync(new Uri($"/api/admin/users/{adminId}/suspension", UriKind.Relative), null);
        using var unknown = await admin.PutAsync(new Uri($"/api/admin/users/{Guid.NewGuid()}/suspension", UriKind.Relative), null);
        using var forbidden = await driver.PutAsync(new Uri($"/api/admin/users/{adminId}/suspension", UriKind.Relative), null);

        Assert.Equal("cannot_suspend_self", await CodeAsync(self));
        Assert.Equal(HttpStatusCode.NotFound, unknown.StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, forbidden.StatusCode);
    }

    private static async Task<string?> CodeAsync(HttpResponseMessage response) =>
        (await response.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("code").GetString();
}
