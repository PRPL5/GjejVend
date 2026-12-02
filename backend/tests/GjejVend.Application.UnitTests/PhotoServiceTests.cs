using GjejVend.Application.Common;
using GjejVend.Application.Listings;
using GjejVend.Domain.Listings;
using GjejVend.Infrastructure.Listings;
using NSubstitute;

namespace GjejVend.Application.UnitTests;

public sealed class PhotoServiceTests
{
    private readonly IPhotoRepository _photos = Substitute.For<IPhotoRepository>();
    private readonly IListingRepository _listings = Substitute.For<IListingRepository>();
    private readonly IListingOwnership _ownership = Substitute.For<IListingOwnership>();
    private readonly Guid _lot = Guid.NewGuid();

    private PhotoService Service => new(_photos, _listings, _ownership);

    private void Existing(params ParkingPhoto[] photos) =>
        _photos.ListPhotosAsync(_lot, Arg.Any<CancellationToken>()).Returns(photos);

    private ParkingPhoto Photo(int order, bool primary = false) =>
        new() { Id = Guid.NewGuid(), LocationId = _lot, StoragePath = $"{_lot}/{order}.jpg", SortOrder = order, IsPrimary = primary };

    [Fact]
    public async Task The_first_photo_becomes_the_primary_one()
    {
        Existing();

        var photo = await Service.AddAsync(_lot, new PhotoRequest($"{_lot}/front.jpg"));

        Assert.True(photo.IsPrimary);
        Assert.Equal(0, photo.SortOrder);
    }

    [Fact]
    public async Task A_later_photo_goes_last_and_is_not_primary()
    {
        Existing(Photo(0, primary: true), Photo(4));

        var photo = await Service.AddAsync(_lot, new PhotoRequest($"{_lot}/back.webp"));

        Assert.False(photo.IsPrimary);
        Assert.Equal(5, photo.SortOrder);
    }

    [Theory]
    [InlineData("front.jpg")]
    [InlineData("{lot}/front.gif")]
    [InlineData("{lot}/a/front.jpg")]
    [InlineData("{lot}/.jpg")]
    public async Task A_path_that_is_not_an_image_in_the_lot_folder_is_rejected(string template)
    {
        Existing();

        await Assert.ThrowsAsync<BusinessRuleException>(() =>
            Service.AddAsync(_lot, new PhotoRequest(template.Replace("{lot}", _lot.ToString()))));
        _photos.DidNotReceiveWithAnyArgs().AddPhoto(default!);
    }

    [Fact]
    public async Task An_order_that_misses_a_photo_is_rejected()
    {
        var a = Photo(0, primary: true);
        Existing(a, Photo(1));

        await Assert.ThrowsAsync<BusinessRuleException>(() => Service.ReorderAsync(_lot, [a.Id]));
    }

    [Fact]
    public async Task Deleting_a_photo_that_is_not_the_cover_keeps_the_cover()
    {
        var cover = Photo(0, primary: true);
        var other = Photo(1);
        _photos.FindPhotoAsync(_lot, other.Id, Arg.Any<CancellationToken>()).Returns(other);
        Existing(cover);

        await Service.DeleteAsync(_lot, other.Id);

        await _photos.DidNotReceiveWithAnyArgs().SetPrimaryPhotoAsync(default, default);
    }
}
