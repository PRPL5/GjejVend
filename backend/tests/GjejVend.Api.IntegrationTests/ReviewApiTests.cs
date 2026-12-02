using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Serialization;
using GjejVend.Application.Listings;
using GjejVend.Domain.Listings;
using GjejVend.Domain.Moderation;

namespace GjejVend.Api.IntegrationTests;

/// <summary>Submitting a lot for review over HTTP, with the in-memory store in place of the database.</summary>
public sealed class ReviewApiTests(ApiFactory factory) : IClassFixture<ApiFactory>
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web) { Converters = { new JsonStringEnumConverter() } };

    private sealed record Owner(Guid UserId, HttpClient Client, Guid LotId) : IDisposable
    {
        public void Dispose() => Client.Dispose();
    }

    /// <summary>An owner with a draft lot; by default it already has opening hours and a price.</summary>
    private async Task<Owner> OwnerWithLotAsync(bool ready = true)
    {
        var userId = Guid.NewGuid();
        var client = factory.CreateClient();
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", factory.CreateToken(userId));
        (await client.PostAsJsonAsync("/api/providers", new { providerType = "Individual", displayName = "Owner" })).Dispose();
        using var created = await client.PostAsJsonAsync("/api/listings", new
        {
            name = "Parking Qendra",
            addressLine = "Rr. Agim Ramadani 12",
            latitude = 42.6629m,
            longitude = 21.1655m,
            parkingType = "Garage",
            inventoryMode = "Capacity",
            totalCapacity = 40,
        });
        var lot = (await created.Content.ReadFromJsonAsync<ListingResponse>(Json))!.Id;
        if (ready)
        {
            var week = Enumerable.Range(1, 7).Select(d => new { weekday = d, opensAt = "07:00", closesAt = "22:00" });
            (await client.PutAsJsonAsync($"/api/listings/{lot}/hours", week)).Dispose();
            (await client.PostAsJsonAsync($"/api/listings/{lot}/rates", new { hourlyRate = 1.50m })).Dispose();
        }
        return new Owner(userId, client, lot);
    }

    private static Task<HttpResponseMessage> SubmitAsync(Owner owner, params string[] documents) =>
        owner.Client.PostAsJsonAsync($"/api/listings/{owner.LotId}/submit", new { documentPaths = documents });

    [Fact]
    public async Task Owner_submits_a_lot_with_a_document_and_sees_pending_review()
    {
        using var owner = await OwnerWithLotAsync();

        using var submitted = await SubmitAsync(owner, $"{owner.UserId}/ownership.pdf");
        var status = await owner.Client.GetFromJsonAsync<ReviewStatusResponse>($"/api/listings/{owner.LotId}/review", Json);

        Assert.Equal(HttpStatusCode.OK, submitted.StatusCode);
        Assert.Equal(ListingStatus.PendingReview, status!.ListingStatus);
        Assert.Equal(VerificationStatus.Pending, status.VerificationStatus);
        Assert.Equal(VerificationRequestStatus.Pending, status.RequestStatus);
        Assert.Equal([$"{owner.UserId}/ownership.pdf"], status.DocumentPaths);
    }

    [Fact]
    public async Task A_new_lot_has_no_review_yet()
    {
        using var owner = await OwnerWithLotAsync();

        var status = await owner.Client.GetFromJsonAsync<ReviewStatusResponse>($"/api/listings/{owner.LotId}/review", Json);

        Assert.Equal(ListingStatus.Draft, status!.ListingStatus);
        Assert.Null(status.RequestStatus);
        Assert.Empty(status.DocumentPaths);
    }

    [Fact]
    public async Task A_lot_waiting_for_review_cannot_be_submitted_again()
    {
        using var owner = await OwnerWithLotAsync();
        (await SubmitAsync(owner, $"{owner.UserId}/ownership.pdf")).Dispose();

        using var again = await SubmitAsync(owner, $"{owner.UserId}/ownership.pdf");

        Assert.Equal(HttpStatusCode.Conflict, again.StatusCode);
    }

    [Fact]
    public async Task A_lot_without_hours_and_price_is_not_ready()
    {
        using var owner = await OwnerWithLotAsync(ready: false);

        using var response = await SubmitAsync(owner, $"{owner.UserId}/ownership.pdf");

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Theory]
    [InlineData]
    [InlineData("{other}/ownership.pdf")]
    [InlineData("{me}/ownership.exe")]
    [InlineData("{me}/folder/ownership.pdf")]
    [InlineData("{me}/1.pdf", "{me}/2.pdf", "{me}/3.pdf", "{me}/4.pdf", "{me}/5.pdf", "{me}/6.pdf")]
    public async Task Missing_or_misplaced_documents_are_a_bad_request(params string[] templates)
    {
        using var owner = await OwnerWithLotAsync();
        var documents = templates
            .Select(t => t.Replace("{me}", owner.UserId.ToString()).Replace("{other}", Guid.NewGuid().ToString()))
            .ToArray();

        using var response = await SubmitAsync(owner, documents);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task Another_owner_cannot_submit_or_read_the_review()
    {
        using var owner = await OwnerWithLotAsync();
        using var other = await OwnerWithLotAsync();

        using var submit = await other.Client.PostAsJsonAsync($"/api/listings/{owner.LotId}/submit",
            new { documentPaths = new[] { $"{other.UserId}/ownership.pdf" } });
        using var read = await other.Client.GetAsync($"/api/listings/{owner.LotId}/review");

        Assert.Equal(HttpStatusCode.Forbidden, submit.StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, read.StatusCode);
    }
}
