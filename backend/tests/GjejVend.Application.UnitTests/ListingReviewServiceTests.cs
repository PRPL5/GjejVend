using GjejVend.Application.Common;
using GjejVend.Application.Listings;
using GjejVend.Domain.Common;
using GjejVend.Domain.Listings;
using GjejVend.Domain.Moderation;
using GjejVend.Domain.Pricing;
using GjejVend.Infrastructure.Listings;
using GjejVend.Infrastructure.Persistence;
using NSubstitute;
using BusinessRuleException = GjejVend.Application.Common.BusinessRuleException;

namespace GjejVend.Application.UnitTests;

public sealed class ListingReviewServiceTests
{
    private sealed record TestUser(Guid? Id) : ICurrentUser;

    private readonly Guid _owner = Guid.NewGuid();
    private readonly IReviewRepository _reviews = Substitute.For<IReviewRepository>();
    private readonly IScheduleRepository _schedule = Substitute.For<IScheduleRepository>();
    private readonly IRateRepository _rates = Substitute.For<IRateRepository>();
    private readonly IListingOwnership _ownership = Substitute.For<IListingOwnership>();

    // SubmitAsync only reads the signed-in user, so the guard needs no database here.
    private ListingReviewService Service => new(_reviews, _schedule, _rates, _ownership, new AccessGuard(new TestUser(_owner), null!));

    private ParkingLocation Lot(ListingStatus status, bool hours = true, bool rate = true)
    {
        var lot = new ParkingLocation
        {
            Id = Guid.NewGuid(), Name = "Lot", Slug = "lot", AddressLine = "Street 1", City = "Prishtinë", ListingStatus = status,
        };
        _ownership.RequireOwnedLotAsync(lot.Id, Arg.Any<CancellationToken>()).Returns(lot);
        _schedule.GetHoursAsync(lot.Id, Arg.Any<CancellationToken>()).Returns(hours ? [new OperatingHours { LocationId = lot.Id, Weekday = 1 }] : []);
        _rates.ListLotRatesAsync(lot.Id, Arg.Any<CancellationToken>()).Returns(rate ? [new ParkingRate { LocationId = lot.Id, HourlyRate = 1m }] : []);
        return lot;
    }

    private SubmitRequest Documents(params string[] names) => new(names.Select(n => $"{_owner}/{n}").ToList());

    [Fact]
    public async Task Submitting_a_ready_draft_puts_it_in_review_with_one_request()
    {
        var lot = Lot(ListingStatus.Draft);

        var result = await Service.SubmitAsync(lot.Id, Documents("ownership.pdf", "id.jpg"));

        Assert.Equal(ListingStatus.PendingReview, result.ListingStatus);
        Assert.Equal(VerificationStatus.Pending, lot.VerificationStatus);
        _reviews.Received(1).AddRequest(Arg.Is<VerificationRequest>(v =>
            v.LocationId == lot.Id && v.ProviderId == null && v.SubmittedBy == _owner && v.DocumentPaths.Count == 2));
        await _reviews.Received(1).SaveChangesAsync(Arg.Any<CancellationToken>());
    }

    [Fact]
    public async Task A_lot_already_in_review_is_a_conflict()
    {
        var lot = Lot(ListingStatus.PendingReview);

        await Assert.ThrowsAsync<ConflictException>(() => Service.SubmitAsync(lot.Id, Documents("ownership.pdf")));
    }

    [Theory]
    [InlineData(ListingStatus.Published)]
    [InlineData(ListingStatus.Suspended)]
    public async Task Only_a_draft_can_be_submitted(ListingStatus status)
    {
        var lot = Lot(status);

        await Assert.ThrowsAsync<BusinessRuleException>(() => Service.SubmitAsync(lot.Id, Documents("ownership.pdf")));
        _reviews.DidNotReceiveWithAnyArgs().AddRequest(default!);
    }

    [Theory]
    [InlineData(false, true)]
    [InlineData(true, false)]
    public async Task A_lot_needs_hours_and_a_price_before_review(bool hours, bool rate)
    {
        var lot = Lot(ListingStatus.Draft, hours, rate);

        await Assert.ThrowsAsync<BusinessRuleException>(() => Service.SubmitAsync(lot.Id, Documents("ownership.pdf")));
        Assert.Equal(ListingStatus.Draft, lot.ListingStatus);
    }

    [Fact]
    public async Task A_document_from_someone_elses_folder_is_rejected()
    {
        var lot = Lot(ListingStatus.Draft);

        await Assert.ThrowsAsync<BusinessRuleException>(() =>
            Service.SubmitAsync(lot.Id, new SubmitRequest([$"{Guid.NewGuid()}/ownership.pdf"])));
        Assert.Equal(ListingStatus.Draft, lot.ListingStatus);
    }

    [Fact]
    public async Task The_same_document_twice_counts_once()
    {
        var lot = Lot(ListingStatus.Draft);

        var result = await Service.SubmitAsync(lot.Id, Documents("ownership.pdf", "ownership.pdf"));

        Assert.Single(result.DocumentPaths);
    }
}
