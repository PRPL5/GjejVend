using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Serialization;
using GjejVend.Application.Listings;

namespace GjejVend.Api.IntegrationTests;

/// <summary>Prices and quotes over HTTP, with the in-memory store in place of the database.</summary>
public sealed class RatesApiTests(ApiFactory factory) : IClassFixture<ApiFactory>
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

    private static string QuoteUrl(Guid lot, int hours)
    {
        var from = DateTimeOffset.UtcNow.AddDays(1);
        return $"/api/listings/{lot}/quote?from={Uri.EscapeDataString(from.ToString("O"))}&to={Uri.EscapeDataString(from.AddHours(hours).ToString("O"))}";
    }

    [Fact]
    public async Task Owner_sets_a_price_and_gets_a_quote()
    {
        var (owner, lot) = await OwnerWithLotAsync();
        using var _ = owner;

        using var created = await owner.PostAsJsonAsync($"/api/listings/{lot}/rates", new { hourlyRate = 1.50m, dailyRate = 10m });
        var quote = await owner.GetFromJsonAsync<QuoteResponse>(QuoteUrl(lot, 3), Json);

        Assert.Equal(HttpStatusCode.Created, created.StatusCode);
        Assert.Equal(4.50m, quote!.TotalAmount);
        Assert.Equal(180, quote.Minutes);
        Assert.Equal("EUR", quote.Currency);
    }

    [Fact]
    public async Task Anyone_gets_a_quote_for_a_published_lot_but_not_for_a_draft()
    {
        var (owner, lot) = await OwnerWithLotAsync();
        using var _ = owner;
        (await owner.PostAsJsonAsync($"/api/listings/{lot}/rates", new { hourlyRate = 1.50m })).Dispose();
        using var anonymous = factory.CreateClient();

        using var whileDraft = await anonymous.GetAsync(QuoteUrl(lot, 2));
        factory.Store.Publish(lot);
        var quote = await anonymous.GetFromJsonAsync<QuoteResponse>(QuoteUrl(lot, 2), Json);

        Assert.Equal(HttpStatusCode.Forbidden, whileDraft.StatusCode);
        Assert.Equal(3.00m, quote!.TotalAmount);
    }

    [Fact]
    public async Task The_daily_rate_caps_a_long_stay()
    {
        var (owner, lot) = await OwnerWithLotAsync();
        using var _ = owner;
        (await owner.PostAsJsonAsync($"/api/listings/{lot}/rates", new { hourlyRate = 1.50m, dailyRate = 10m })).Dispose();

        var quote = await owner.GetFromJsonAsync<QuoteResponse>(QuoteUrl(lot, 12), Json);

        Assert.Equal(10m, quote!.TotalAmount);
    }

    [Fact]
    public async Task A_new_price_ends_the_old_one()
    {
        var (owner, lot) = await OwnerWithLotAsync();
        using var _ = owner;
        (await owner.PostAsJsonAsync($"/api/listings/{lot}/rates", new { hourlyRate = 1.00m })).Dispose();

        (await owner.PostAsJsonAsync($"/api/listings/{lot}/rates", new { hourlyRate = 2.00m })).Dispose();
        var rates = await owner.GetFromJsonAsync<List<RateResponse>>($"/api/listings/{lot}/rates", Json);
        var quote = await owner.GetFromJsonAsync<QuoteResponse>(QuoteUrl(lot, 1), Json);

        Assert.Equal(2, rates!.Count);
        Assert.Null(rates[0].ValidTo);
        Assert.Equal(rates[0].ValidFrom, rates[1].ValidTo);
        Assert.Equal(2.00m, quote!.TotalAmount);
    }

    [Theory]
    [InlineData(0, null, null)]
    [InlineData(2, 1, null)]
    [InlineData(2, null, 0)]
    public async Task Invalid_prices_are_a_bad_request(decimal hourly, int? daily, int? minMinutes)
    {
        var (owner, lot) = await OwnerWithLotAsync();
        using var _ = owner;

        using var response = await owner.PostAsJsonAsync($"/api/listings/{lot}/rates", new { hourlyRate = hourly, dailyRate = daily, minMinutes });

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task A_lot_without_a_price_cannot_be_quoted()
    {
        var (owner, lot) = await OwnerWithLotAsync();
        using var _ = owner;

        using var response = await owner.GetAsync(new Uri(QuoteUrl(lot, 2), UriKind.Relative));

        Assert.Equal(HttpStatusCode.Conflict, response.StatusCode);
    }

    [Fact]
    public async Task Another_user_cannot_quote_a_draft_or_change_its_price()
    {
        var (owner, lot) = await OwnerWithLotAsync();
        using var _ = owner;
        (await owner.PostAsJsonAsync($"/api/listings/{lot}/rates", new { hourlyRate = 1.50m })).Dispose();
        var (other, _) = await OwnerWithLotAsync();
        using var __ = other;

        using var quote = await other.GetAsync(new Uri(QuoteUrl(lot, 2), UriKind.Relative));
        using var price = await other.PostAsJsonAsync($"/api/listings/{lot}/rates", new { hourlyRate = 0.10m });

        Assert.Equal(HttpStatusCode.Forbidden, quote.StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, price.StatusCode);
    }
}
