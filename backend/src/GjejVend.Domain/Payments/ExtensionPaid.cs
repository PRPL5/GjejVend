namespace GjejVend.Domain.Payments;

public sealed record ExtensionPaid(Guid PaymentId, Guid BookingId, DateTime FromEndsAt, DateTime ToEndsAt);
