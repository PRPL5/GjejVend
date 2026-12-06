using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Serialization;
using GjejVend.Application.Listings;
using GjejVend.Domain.Pricing;

namespace GjejVend.Api.IntegrationTests;

/// <summary>Opening hours and availability exceptions over HTTP, with the in-memory store in place of the database.</summary>
public sealed class ScheduleApiTests(ApiFactory factory) : IClassFixture<ApiFactory>
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web) { Converters = { new JsonStringEnumConverter() } };

    private static readonly object[] MondayToSaturday = Enumerable.Range(1, 6)
        .Select(day => (object)new { weekday = day, opensAt = "07:00", closesAt = "23:00" })
        .ToArray();

    private HttpClient ClientFor(Guid userId)
    {
        var client = factory.CreateClient();
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", factory.CreateToken(userId));
        return client;
    }

    private async Task<(HttpClient Owner, Guid LotId)> OwnerWithLotAsync()
    {
        var owner = ClientFor(Guid.NewGuid());
        (await owner.PostAsJsonAsync("/api/providers", new { providerType = "Individual", displayName = "Owner" })).Dispose();
        using var created = await owner.PostAsJsonAsync("/api/listings", new
        {
            name = "Parking Qendra",
            addressLine = "Rr. Agim Ramadani 12",
            latitude = 42.6629m,
            longitude = 21.1655m,
            parkingType = "Garage",
            inventoryMode = "Capacity",
            totalCapacity = 40,
        });
        var lot = await created.Content.ReadFromJsonAsync<ListingResponse>(Json);
        return (owner, lot!.Id);
    }

    private static object Exception(string kind, int? capacity = null, int startInHours = 24, int lengthInHours = 4) => new
    {
        startsAt = DateTimeOffset.UtcNow.AddHours(startInHours),
        endsAt = DateTimeOffset.UtcNow.AddHours(startInHours + lengthInHours),
        kind,
        capacity,
        reason = "Test",
    };

    [Fact]
    public async Task Owner_sets_a_week_without_sunday_and_reads_it_back()
    {
        var (owner, lot) = await OwnerWithLotAsync();
        using var _ = owner;

        using var saved = await owner.PutAsJsonAsync($"/api/listings/{lot}/hours", MondayToSaturday);
        var hours = await owner.GetFromJsonAsync<List<DayHoursDto>>($"/api/listings/{lot}/hours", Json);

        Assert.Equal(HttpStatusCode.OK, saved.StatusCode);
        Assert.NotNull(hours);
        Assert.Equal([1, 2, 3, 4, 5, 6], hours.Select(h => h.Weekday));
        Assert.Equal(new TimeOnly(7, 0), hours[0].OpensAt);
    }

    [Fact]
    public async Task Anyone_reads_the_hours_of_a_published_lot_but_not_of_a_draft()
    {
        var (owner, lot) = await OwnerWithLotAsync();
        using var _ = owner;
        (await owner.PutAsJsonAsync($"/api/listings/{lot}/hours", MondayToSaturday)).Dispose();
        using var anonymous = factory.CreateClient();

        using var whileDraft = await anonymous.GetAsync($"/api/listings/{lot}/hours");
        factory.Store.Publish(lot);
        var hours = await anonymous.GetFromJsonAsync<List<DayHoursDto>>($"/api/listings/{lot}/hours", Json);

        Assert.Equal(HttpStatusCode.Forbidden, whileDraft.StatusCode);
        Assert.NotNull(hours);
        Assert.Equal(6, hours.Count);
    }

    [Fact]
    public async Task Changing_the_week_replaces_the_old_days()
    {
        var (owner, lot) = await OwnerWithLotAsync();
        using var _ = owner;
        (await owner.PutAsJsonAsync($"/api/listings/{lot}/hours", MondayToSaturday)).Dispose();

        (await owner.PutAsJsonAsync($"/api/listings/{lot}/hours", new[] { new { weekday = 7, opensAt = "00:00:00", closesAt = "00:00:00" } })).Dispose();
        var hours = await owner.GetFromJsonAsync<List<DayHoursDto>>($"/api/listings/{lot}/hours", Json);

        Assert.Equal([7], hours!.Select(h => h.Weekday));
    }

    [Fact]
    public async Task Hours_accept_seconds_and_are_returned_as_hours_and_minutes()
    {
        var (owner, lot) = await OwnerWithLotAsync();
        using var _ = owner;

        (await owner.PutAsJsonAsync($"/api/listings/{lot}/hours", new[] { new { weekday = 1, opensAt = "07:30:00", closesAt = "22:00" } })).Dispose();
        var body = await owner.GetStringAsync(new Uri($"/api/listings/{lot}/hours", UriKind.Relative));

        Assert.Contains("\"opensAt\":\"07:30\"", body);
        Assert.Contains("\"closesAt\":\"22:00\"", body);
    }

    [Fact]
    public async Task A_time_that_is_not_a_time_is_a_bad_request()
    {
        var (owner, lot) = await OwnerWithLotAsync();
        using var _ = owner;

        using var response = await owner.PutAsJsonAsync($"/api/listings/{lot}/hours", new[] { new { weekday = 1, opensAt = "7am", closesAt = "23:00" } });

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task A_repeated_weekday_is_a_bad_request()
    {
        var (owner, lot) = await OwnerWithLotAsync();
        using var _ = owner;
        var monday = new { weekday = 1, opensAt = "07:00:00", closesAt = "23:00:00" };

        using var response = await owner.PutAsJsonAsync($"/api/listings/{lot}/hours", new[] { monday, monday });

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task Another_owner_cannot_read_or_change_the_schedule()
    {
        var (owner, lot) = await OwnerWithLotAsync();
        using var _ = owner;
        var (other, _) = await OwnerWithLotAsync();
        using var __ = other;

        using var read = await other.GetAsync(new Uri($"/api/listings/{lot}/hours", UriKind.Relative));
        using var write = await other.PutAsJsonAsync($"/api/listings/{lot}/hours", MondayToSaturday);
        using var addException = await other.PostAsJsonAsync($"/api/listings/{lot}/overrides", Exception("Closed"));

        Assert.Equal(HttpStatusCode.Forbidden, read.StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, write.StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, addException.StatusCode);
    }

    [Fact]
    public async Task Owner_adds_lists_and_removes_an_exception()
    {
        var (owner, lot) = await OwnerWithLotAsync();
        using var _ = owner;

        using var created = await owner.PostAsJsonAsync($"/api/listings/{lot}/overrides", Exception("ReducedCapacity", capacity: 10));
        var exception = await created.Content.ReadFromJsonAsync<OverrideResponse>(Json);
        var listed = await owner.GetFromJsonAsync<List<OverrideResponse>>($"/api/listings/{lot}/overrides", Json);
        using var removed = await owner.DeleteAsync(new Uri($"/api/listings/{lot}/overrides/{exception!.Id}", UriKind.Relative));
        var after = await owner.GetFromJsonAsync<List<OverrideResponse>>($"/api/listings/{lot}/overrides", Json);

        Assert.Equal(HttpStatusCode.Created, created.StatusCode);
        Assert.Equal(OverrideKind.ReducedCapacity, exception.Kind);
        Assert.Equal(10, exception.Capacity);
        Assert.Single(listed!);
        Assert.Equal(HttpStatusCode.NoContent, removed.StatusCode);
        Assert.Empty(after!);
    }

    [Theory]
    [InlineData("ReducedCapacity", 40)]
    [InlineData("ReducedCapacity", null)]
    [InlineData("Closed", 5)]
    public async Task Invalid_capacity_is_a_bad_request(string kind, int? capacity)
    {
        var (owner, lot) = await OwnerWithLotAsync();
        using var _ = owner;

        using var response = await owner.PostAsJsonAsync($"/api/listings/{lot}/overrides", Exception(kind, capacity));

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task An_exception_that_is_already_over_is_a_bad_request()
    {
        var (owner, lot) = await OwnerWithLotAsync();
        using var _ = owner;

        using var response = await owner.PostAsJsonAsync($"/api/listings/{lot}/overrides", Exception("Closed", startInHours: -10, lengthInHours: 2));

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task Removing_an_unknown_exception_is_not_found()
    {
        var (owner, lot) = await OwnerWithLotAsync();
        using var _ = owner;

        using var response = await owner.DeleteAsync(new Uri($"/api/listings/{lot}/overrides/{Guid.NewGuid()}", UriKind.Relative));

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }
}
