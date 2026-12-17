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

        var match = Assert.Single(found.EnumerateArray());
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
}
