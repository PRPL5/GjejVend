using GjejVend.Application.Common;
using GjejVend.Application.Listings;
using GjejVend.Domain.Listings;
using GjejVend.Infrastructure.Listings;
using NSubstitute;

namespace GjejVend.Application.UnitTests;

public sealed class AvailabilityServiceTests
{
    private static readonly DateTimeOffset Start = new(2030, 3, 4, 9, 0, 0, TimeSpan.Zero);
    private static readonly DateTimeOffset End = Start.AddHours(2);

    private readonly IAvailabilityRepository _availability = Substitute.For<IAvailabilityRepository>();
    private readonly IListingRepository _listings = Substitute.For<IListingRepository>();
    private readonly ISpaceRepository _spaces = Substitute.For<ISpaceRepository>();
    private readonly IListingOwnership _ownership = Substitute.For<IListingOwnership>();

    private AvailabilityService Service => new(_availability, _listings, _spaces, _ownership);

    private Guid Lot(ListingStatus status = ListingStatus.Published)
    {
        var lot = new ParkingLocation
        {
            Id = Guid.NewGuid(), Name = "Lot", Slug = "lot", AddressLine = "Street 1", City = "Prishtinë", ListingStatus = status,
        };
        _listings.FindByIdAsync(lot.Id, Arg.Any<CancellationToken>()).Returns(lot);
        return lot.Id;
    }

    private void Database(Guid lot, bool open, int free)
    {
        _availability.IsOpenAsync(lot, Start.UtcDateTime, End.UtcDateTime, Arg.Any<CancellationToken>()).Returns(open);
        _availability.FreeCapacityAsync(lot, Start.UtcDateTime, End.UtcDateTime, Arg.Any<CancellationToken>()).Returns(free);
    }

    [Fact]
    public async Task An_open_lot_with_free_spots_is_available()
    {
        var lot = Lot();
        Database(lot, open: true, free: 7);

        var result = await Service.GetAsync(lot, Start, End);

        Assert.True(result.IsAvailable);
        Assert.Equal(7, result.FreeCapacity);
    }

    [Fact]
    public async Task A_closed_lot_is_not_available_even_with_free_spots()
    {
        var lot = Lot();
        Database(lot, open: false, free: 7);

        var result = await Service.GetAsync(lot, Start, End);

        Assert.False(result.IsOpen);
        Assert.False(result.IsAvailable);
    }

    [Fact]
    public async Task A_full_lot_is_not_available()
    {
        var lot = Lot();
        Database(lot, open: true, free: 0);

        var result = await Service.GetAsync(lot, Start, End);

        Assert.True(result.IsOpen);
        Assert.False(result.IsAvailable);
    }

    [Fact]
    public async Task Over_booked_capacity_shows_as_zero_free()
    {
        var lot = Lot();
        Database(lot, open: true, free: -2);

        var result = await Service.GetAsync(lot, Start, End);

        Assert.Equal(0, result.FreeCapacity);
    }

    [Fact]
    public async Task A_period_that_ends_before_it_starts_is_rejected()
    {
        var lot = Lot();

        await Assert.ThrowsAsync<BusinessRuleException>(() => Service.GetAsync(lot, End, Start));
        await _availability.DidNotReceiveWithAnyArgs().IsOpenAsync(default, default, default, default);
    }

    [Fact]
    public async Task A_published_lot_does_not_need_the_owner()
    {
        var lot = Lot();
        Database(lot, open: true, free: 1);

        await Service.GetAsync(lot, Start, End);

        await _ownership.DidNotReceiveWithAnyArgs().RequireOwnedLotAsync(default, default);
    }

    [Fact]
    public async Task A_draft_lot_is_only_shown_to_its_owner()
    {
        var lot = Lot(ListingStatus.Draft);
        _ownership.RequireOwnedLotAsync(lot, Arg.Any<CancellationToken>()).Returns<ParkingLocation>(_ => throw new ForbiddenException("no"));

        await Assert.ThrowsAsync<ForbiddenException>(() => Service.GetAsync(lot, Start, End));
    }

    [Fact]
    public async Task A_space_out_of_service_is_never_free()
    {
        var lot = Lot();
        var space = new ParkingSpace { Id = Guid.NewGuid(), LocationId = lot, Label = "A1", Status = SpaceStatus.OutOfService };
        _spaces.FindAsync(lot, space.Id, Arg.Any<CancellationToken>()).Returns(space);
        _availability.IsOpenAsync(default, default, default).ReturnsForAnyArgs(true);
        _availability.IsSpaceFreeAsync(default, default, default).ReturnsForAnyArgs(true);

        Assert.False(await Service.IsSpaceFreeAsync(lot, space.Id, Start, End));
    }

    [Fact]
    public async Task An_active_space_is_free_when_the_lot_is_open_and_nothing_overlaps()
    {
        var lot = Lot();
        var space = new ParkingSpace { Id = Guid.NewGuid(), LocationId = lot, Label = "A1", Status = SpaceStatus.Active };
        _spaces.FindAsync(lot, space.Id, Arg.Any<CancellationToken>()).Returns(space);
        _availability.IsOpenAsync(lot, Start.UtcDateTime, End.UtcDateTime, Arg.Any<CancellationToken>()).Returns(true);
        _availability.IsSpaceFreeAsync(space.Id, Start.UtcDateTime, End.UtcDateTime, Arg.Any<CancellationToken>()).Returns(true);

        Assert.True(await Service.IsSpaceFreeAsync(lot, space.Id, Start, End));
    }
}
