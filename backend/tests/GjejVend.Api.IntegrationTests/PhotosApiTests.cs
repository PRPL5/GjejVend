using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Serialization;
using GjejVend.Application.Listings;

namespace GjejVend.Api.IntegrationTests;

/// <summary>Lot photos over HTTP, with the in-memory store in place of the database.</summary>
public sealed class PhotosApiTests(ApiFactory factory) : IClassFixture<ApiFactory>
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web) { Converters = { new JsonStringEnumConverter() } };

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

    private static async Task<PhotoResponse> AddAsync(HttpClient owner, Guid lot, string file)
    {
        using var response = await owner.PostAsJsonAsync($"/api/listings/{lot}/photos", new { storagePath = $"{lot}/{file}" });
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        return (await response.Content.ReadFromJsonAsync<PhotoResponse>(Json))!;
    }

    [Fact]
    public async Task Owner_adds_three_photos_picks_a_primary_and_the_public_sees_it()
    {
        var (owner, lot) = await OwnerWithLotAsync();
        using var _ = owner;

        var front = await AddAsync(owner, lot, "front.jpg");
        await AddAsync(owner, lot, "entrance.png");
        var inside = await AddAsync(owner, lot, "inside.webp");
        using var primary = await owner.PutAsync($"/api/listings/{lot}/photos/{inside.Id}/primary", null);
        factory.Store.Publish(lot);
        using var anonymous = factory.CreateClient();
        var shown = await anonymous.GetFromJsonAsync<List<PhotoResponse>>($"/api/listings/{lot}/photos", Json);

        Assert.True(front.IsPrimary);
        Assert.Equal(HttpStatusCode.OK, primary.StatusCode);
        Assert.Equal(3, shown!.Count);
        Assert.Equal(inside.Id, Assert.Single(shown, p => p.IsPrimary).Id);
        Assert.Equal([$"{lot}/front.jpg", $"{lot}/entrance.png", $"{lot}/inside.webp"], shown.Select(p => p.StoragePath));
    }

    [Fact]
    public async Task Owner_reorders_photos()
    {
        var (owner, lot) = await OwnerWithLotAsync();
        using var _ = owner;
        var a = await AddAsync(owner, lot, "a.jpg");
        var b = await AddAsync(owner, lot, "b.jpg");
        var c = await AddAsync(owner, lot, "c.jpg");

        using var response = await owner.PutAsJsonAsync($"/api/listings/{lot}/photos/order", new[] { c.Id, a.Id, b.Id });
        var ordered = await response.Content.ReadFromJsonAsync<List<PhotoResponse>>(Json);

        Assert.Equal([c.Id, a.Id, b.Id], ordered!.Select(p => p.Id));
    }

    [Fact]
    public async Task An_order_without_every_photo_is_a_bad_request()
    {
        var (owner, lot) = await OwnerWithLotAsync();
        using var _ = owner;
        var a = await AddAsync(owner, lot, "a.jpg");
        await AddAsync(owner, lot, "b.jpg");

        using var response = await owner.PutAsJsonAsync($"/api/listings/{lot}/photos/order", new[] { a.Id, a.Id });

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task Deleting_the_cover_makes_the_next_photo_the_cover()
    {
        var (owner, lot) = await OwnerWithLotAsync();
        using var _ = owner;
        var first = await AddAsync(owner, lot, "first.jpg");
        var second = await AddAsync(owner, lot, "second.jpg");

        using var deleted = await owner.DeleteAsync($"/api/listings/{lot}/photos/{first.Id}");
        var left = await owner.GetFromJsonAsync<List<PhotoResponse>>($"/api/listings/{lot}/photos", Json);

        Assert.Equal(HttpStatusCode.NoContent, deleted.StatusCode);
        var only = Assert.Single(left!);
        Assert.Equal(second.Id, only.Id);
        Assert.True(only.IsPrimary);
    }

    [Theory]
    [InlineData("{other}/front.jpg")]
    [InlineData("{lot}/front.gif")]
    [InlineData("{lot}/sub/front.jpg")]
    [InlineData("{lot}/../front.jpg")]
    [InlineData("front.jpg")]
    public async Task A_path_outside_the_lot_folder_or_not_an_image_is_a_bad_request(string template)
    {
        var (owner, lot) = await OwnerWithLotAsync();
        using var _ = owner;
        var path = template.Replace("{lot}", lot.ToString()).Replace("{other}", Guid.NewGuid().ToString());

        using var response = await owner.PostAsJsonAsync($"/api/listings/{lot}/photos", new { storagePath = path });

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task The_same_photo_cannot_be_added_twice()
    {
        var (owner, lot) = await OwnerWithLotAsync();
        using var _ = owner;
        await AddAsync(owner, lot, "front.jpg");

        using var again = await owner.PostAsJsonAsync($"/api/listings/{lot}/photos", new { storagePath = $"{lot}/front.jpg" });

        Assert.Equal(HttpStatusCode.Conflict, again.StatusCode);
    }

    [Fact]
    public async Task A_lot_has_at_most_ten_photos()
    {
        var (owner, lot) = await OwnerWithLotAsync();
        using var _ = owner;
        for (var i = 0; i < PhotoService.MaxPhotos; i++) await AddAsync(owner, lot, $"p{i}.jpg");

        using var eleventh = await owner.PostAsJsonAsync($"/api/listings/{lot}/photos", new { storagePath = $"{lot}/p10.jpg" });

        Assert.Equal(HttpStatusCode.BadRequest, eleventh.StatusCode);
    }

    [Fact]
    public async Task Photos_of_a_draft_are_hidden_from_others()
    {
        var (owner, lot) = await OwnerWithLotAsync();
        using var _ = owner;
        await AddAsync(owner, lot, "front.jpg");
        using var anonymous = factory.CreateClient();
        var (other, __) = await OwnerWithLotAsync();
        using var ___ = other;

        using var asAnonymous = await anonymous.GetAsync($"/api/listings/{lot}/photos");
        using var asOther = await other.PostAsJsonAsync($"/api/listings/{lot}/photos", new { storagePath = $"{lot}/x.jpg" });

        Assert.Equal(HttpStatusCode.Forbidden, asAnonymous.StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, asOther.StatusCode);
    }
}
