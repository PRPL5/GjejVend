using FluentValidation;
using GjejVend.Application.Bookings.Events;
using GjejVend.Application.Listings;
using GjejVend.Application.Payments;
using GjejVend.Domain.Bookings;
using GjejVend.Domain.Common;
using GjejVend.Infrastructure.Bookings;
using GjejVend.Infrastructure.Persistence;

namespace GjejVend.Application.Bookings;

public interface IBookingConfirmation
{
    Task ConfirmAsync(Guid bookingId, CancellationToken cancellationToken);
}

public interface IBookingExtension
{
    Task ExtendPaidAsync(Guid bookingId, BookingExtensionTarget extension, CancellationToken cancellationToken);
}

public sealed class BookingService(
    IBookingRepository bookings,
    IAvailabilityService availability,
    IPricingQuery pricing,
    IPaymentService payments,
    BookingEventPublisher events,
    ICurrentUser currentUser,
    TimeProvider time,
    IValidator<CheckoutPreviewQuery> previewValidator,
    IValidator<CreateBookingRequest> createValidator,
    IValidator<ExtendBookingRequest> extendValidator,
    IValidator<CancelBookingRequest> cancelValidator) : IBookingConfirmation, IBookingExtension
{
    public async Task<CheckoutPreview> PreviewAsync(CheckoutPreviewQuery query, CancellationToken cancellationToken)
    {
        await previewValidator.ValidateAndThrowAsync(query, cancellationToken);
        var location = await bookings.FindBookableLocationAsync(query.LocationId, cancellationToken) ?? throw LocationNotFound();
        var period = await availability.GetAsync(location.Id, query.StartsAt, query.EndsAt, cancellationToken);
        var quote = await pricing.QuoteAsync(location.Id, query.StartsAt, query.EndsAt, null, cancellationToken);
        var vehicle = await bookings.FindDefaultVehicleAsync(currentUser.RequireId(), cancellationToken);

        return new CheckoutPreview(
            location.Id, location.Name, location.AddressLine, period.IsOpen, period.FreeCapacity, quote.TotalAmount, quote.Currency, quote.Minutes, vehicle);
    }

    public async Task<TicketView> CreateAsync(CreateBookingRequest request, CancellationToken cancellationToken)
    {
        await createValidator.ValidateAndThrowAsync(request, cancellationToken);
        var customerId = currentUser.RequireId();

        var booking = await bookings.CreateAsync(
            new NewBooking(
                customerId,
                request.LocationId,
                request.SpaceId,
                request.VehicleId,
                request.VehiclePlate.Trim().ToUpperInvariant(),
                request.VehicleType,
                request.StartsAt.UtcDateTime,
                request.EndsAt.UtcDateTime),
            cancellationToken);

        await events.PublishAsync(booking.Created(), cancellationToken);
        return await GetTicketAsync(booking.Id, cancellationToken);
    }

    public Task<PagedResult<BookingSummary>> ListMineAsync(bool? open, PageRequest paging, CancellationToken cancellationToken) =>
        bookings.ListForCustomerAsync(currentUser.RequireId(), open, paging, cancellationToken);

    public async Task<TicketView> GetTicketAsync(Guid bookingId, CancellationToken cancellationToken) =>
        await bookings.GetTicketAsync(bookingId, currentUser.RequireId(), cancellationToken) ?? throw BookingNotFound();

    public async Task<ExtendBookingResult> ExtendAsync(Guid bookingId, ExtendBookingRequest request, CancellationToken cancellationToken)
    {
        await extendValidator.ValidateAndThrowAsync(request, cancellationToken);
        var booking = await bookings.FindAsync(bookingId, cancellationToken);
        if (booking is null || booking.CustomerId != currentUser.RequireId())
        {
            throw BookingNotFound();
        }

        var endsAt = request.EndsAt.UtcDateTime;
        await EnsureExtendableAsync(booking, endsAt, cancellationToken);

        var quote = await pricing.QuoteAsync(booking.LocationId, Utc(booking.StartsAt), request.EndsAt, booking.SpaceId, cancellationToken);
        var amountDue = quote.TotalAmount - booking.TotalAmount;
        var extension = new BookingExtensionTarget(booking.EndsAt, endsAt);
        if (amountDue <= 0)
        {
            await ExtendPaidAsync(bookingId, extension, cancellationToken);
            return new ExtendBookingResult(0m, quote.Currency, null);
        }

        var payment = await payments.PayExtensionAsync(bookingId, extension, amountDue, cancellationToken);
        return new ExtendBookingResult(payment.Amount, payment.Currency, payment.CheckoutUrl);
    }

    public async Task ExtendPaidAsync(Guid bookingId, BookingExtensionTarget extension, CancellationToken cancellationToken)
    {
        var booking = await bookings.FindAsync(bookingId, cancellationToken) ?? throw BookingNotFound();
        if (booking.EndsAt != extension.FromEndsAt)
        {
            throw new ConflictException("booking_extension_stale", "The booking changed after this extension was priced.");
        }

        var extended = await bookings.ExtendAsync(bookingId, extension.ToEndsAt, cancellationToken);
        await events.PublishAsync(extended.Extended(), cancellationToken);
    }

    public async Task CancelAsync(Guid bookingId, CancelBookingRequest request, CancellationToken cancellationToken)
    {
        await cancelValidator.ValidateAndThrowAsync(request, cancellationToken);
        var actorId = currentUser.RequireId();
        var booking = await bookings.FindAsync(bookingId, cancellationToken) ?? throw BookingNotFound();
        if (booking.CustomerId != actorId && await bookings.FindLocationOwnerAsync(booking.LocationId, cancellationToken) != actorId)
        {
            throw BookingNotFound();
        }

        var cancelled = booking.Cancel(actorId, string.IsNullOrWhiteSpace(request.Reason) ? null : request.Reason.Trim(), time.GetUtcNow().UtcDateTime);
        await bookings.SaveAsync(booking, cancellationToken);
        await events.PublishAsync(cancelled, cancellationToken);
    }

    public async Task ConfirmAsync(Guid bookingId, CancellationToken cancellationToken)
    {
        var booking = await bookings.FindAsync(bookingId, cancellationToken) ?? throw BookingNotFound();
        var confirmed = booking.Confirm(time.GetUtcNow().UtcDateTime);
        await bookings.SaveAsync(booking, cancellationToken);
        await events.PublishAsync(confirmed, cancellationToken);
    }

    private async Task EnsureExtendableAsync(Booking booking, DateTime endsAt, CancellationToken cancellationToken)
    {
        if (booking.Status is not (BookingStatus.Confirmed or BookingStatus.Active))
        {
            throw new ConflictException("booking_not_extendable", "Only confirmed or active bookings can be extended.");
        }

        if (endsAt <= booking.EndsAt)
        {
            throw new ConflictException("booking_invalid_period", "The booking period is not valid.");
        }

        if (await bookings.FindBookableLocationAsync(booking.LocationId, cancellationToken) is null)
        {
            throw new ConflictException("booking_location_unavailable", "This parking is not available for booking.");
        }

        if (booking.SpaceId is { } spaceId)
        {
            if (!await availability.IsSpaceFreeAsync(booking.LocationId, spaceId, Utc(booking.EndsAt), Utc(endsAt), cancellationToken))
            {
                throw new ConflictException("booking_space_unavailable", "This space is already booked for this period.");
            }

            return;
        }

        var period = await availability.GetAsync(booking.LocationId, Utc(booking.EndsAt), Utc(endsAt), cancellationToken);
        if (!period.IsOpen)
        {
            throw new ConflictException("booking_outside_opening_hours", "The parking is closed for part of this period.");
        }

        if (period.FreeCapacity < 1)
        {
            throw new ConflictException("booking_no_capacity", "The parking is full for this period.");
        }
    }

    private static DateTimeOffset Utc(DateTime value) => new(DateTime.SpecifyKind(value, DateTimeKind.Utc));

    internal static NotFoundException BookingNotFound() => new("booking_not_found", "Booking not found.");

    private static NotFoundException LocationNotFound() => new("location_not_found", "This parking is not available for booking.");
}
