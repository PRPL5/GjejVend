namespace GjejVend.Domain.Payments;

public static class PaidPayments
{
    public static readonly PaymentStatus[] Statuses =
        [PaymentStatus.Succeeded, PaymentStatus.PartiallyRefunded, PaymentStatus.Refunded];
}
