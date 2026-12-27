using GjejVend.Application.Common;
using GjejVend.Application.Listings;
using GjejVend.Infrastructure.Listings;
using GjejVend.Infrastructure.Persistence;
using NSubstitute;

namespace GjejVend.Application.UnitTests;

public sealed class SearchServiceTests
{
    private readonly ISearchRepository _search = Substitute.For<ISearchRepository>();

    private SearchService Service => new(_search);

    [Fact]
    public async Task Search_uses_the_default_radius_and_page()
    {
        await Service.SearchAsync(new SearchQuery(42.6629, 21.1655, null, null, null, null, null));

        await _search.Received(1).SearchAsync(
            Arg.Is<SearchCriteria>(c => c.RadiusMeters == SearchService.DefaultRadiusMeters && c.Paging.Page == 1
                                        && c.Paging.PageSize == SearchService.DefaultPageSize),
            Arg.Any<CancellationToken>());
    }

    [Fact]
    public async Task The_period_is_sent_in_utc()
    {
        var from = new DateTimeOffset(2030, 3, 4, 10, 0, 0, TimeSpan.FromHours(1));

        await Service.SearchAsync(new SearchQuery(42.6629, 21.1655, 500, from, from.AddHours(2), null, null, null));

        await _search.Received(1).SearchAsync(
            Arg.Is<SearchCriteria>(c => c.StartsAt == new DateTime(2030, 3, 4, 9, 0, 0, DateTimeKind.Utc) && c.StartsAt!.Value.Kind == DateTimeKind.Utc),
            Arg.Any<CancellationToken>());
    }

    [Theory]
    [InlineData(10.0)]
    [InlineData(25_000.0)]
    public async Task A_radius_outside_50_m_to_20_km_is_rejected(double radius)
    {
        await Assert.ThrowsAsync<BusinessRuleException>(() =>
            Service.SearchAsync(new SearchQuery(42.6629, 21.1655, radius, null, null, null, null, null)));
    }

    [Fact]
    public async Task A_start_without_an_end_is_rejected()
    {
        await Assert.ThrowsAsync<BusinessRuleException>(() =>
            Service.SearchAsync(new SearchQuery(42.6629, 21.1655, null, DateTimeOffset.UtcNow, null, null, null, null)));
    }

    [Fact]
    public async Task Area_search_asks_for_the_circle_around_the_box_and_keeps_only_the_box()
    {
        await Service.SearchAreaAsync(new AreaQuery(42.650, 21.150, 42.660, 21.160, null, null, null, null));

        var halfDiagonal = SearchService.DistanceMeters(42.655, 21.155, 42.660, 21.160);
        await _search.Received(1).SearchAsync(
            Arg.Is<SearchCriteria>(c => Math.Abs(c.Latitude - 42.655) < 1e-9 && Math.Abs(c.Longitude - 21.155) < 1e-9
                                        && Math.Abs(c.RadiusMeters - halfDiagonal) < 1e-6
                                        && c.Bounds == new SearchBounds(42.650, 21.150, 42.660, 21.160)
                                        && c.Paging.PageSize == PageRequest.MaxPageSize),
            Arg.Any<CancellationToken>());
    }

    [Theory]
    [InlineData(0)]
    [InlineData(201)]
    public async Task A_page_size_outside_1_to_200_is_rejected(int pageSize)
    {
        await Assert.ThrowsAsync<BusinessRuleException>(() =>
            Service.SearchAsync(new SearchQuery(42.6629, 21.1655, null, null, null, null, null, 1, pageSize)));
    }

    [Fact]
    public async Task A_whole_country_on_the_map_is_too_large()
    {
        await Assert.ThrowsAsync<BusinessRuleException>(() =>
            Service.SearchAreaAsync(new AreaQuery(42.0, 20.0, 43.0, 21.5, null, null, null, null, null)));
    }

    [Fact]
    public void Distance_of_one_kilometre_north_is_about_1000_m()
    {
        Assert.InRange(SearchService.DistanceMeters(42.6629, 21.1655, 42.6719, 21.1655), 995, 1006);
    }
}
