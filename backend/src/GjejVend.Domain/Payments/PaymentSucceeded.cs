namespace GjejVend.Domain.Payments;

public sealed record PaymentSucceeded(Guid PaymentId, Guid BookingId);
