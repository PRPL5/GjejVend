using GjejVend.Application.Payments;
using GjejVend.Infrastructure.Persistence;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace GjejVend.Api.Controllers;

[ApiController]
[Route("api/payments")]
public sealed class PaymentsController(
    IPaymentService payments, IPaymentWebhookService webhook, IRefundService refunds, IInvoiceService invoices) : ControllerBase
{
    [HttpPost("bookings/{bookingId:guid}/pay")]
    [Authorize]
    public async Task<ActionResult<PayBookingResult>> Pay(Guid bookingId, CancellationToken ct)
        => Ok(await payments.PayBookingAsync(bookingId, ct));

    [HttpGet("bookings/{bookingId:guid}/refund-preview")]
    [Authorize]
    public async Task<ActionResult<RefundPreview>> RefundPreview(Guid bookingId, CancellationToken ct)
        => Ok(await refunds.PreviewAsync(bookingId, ct));

    [HttpGet("invoices")]
    [Authorize]
    public async Task<ActionResult<PagedResult<PaidBookingSummary>>> ListInvoices([FromQuery] PageRequest paging, CancellationToken ct)
        => Ok(await invoices.ListMineAsync(paging, ct));

    [HttpGet("bookings/{bookingId:guid}/receipt")]
    [Authorize]
    public async Task<ActionResult<BookingReceipt>> GetReceipt(Guid bookingId, CancellationToken ct)
        => Ok(await invoices.GetReceiptAsync(bookingId, ct));

    [HttpGet("bookings/{bookingId:guid}/invoice")]
    [Authorize]
    public async Task<ActionResult<BookingInvoice>> GetInvoice(Guid bookingId, [FromQuery] Guid? paymentId, CancellationToken ct)
        => Ok(await invoices.GetForBookingAsync(bookingId, paymentId, ct));

    [HttpPost("webhook")]
    [AllowAnonymous]
    public async Task<IActionResult> Webhook(CancellationToken ct)
    {
        using var reader = new StreamReader(Request.Body);
        var body = await reader.ReadToEndAsync(ct);
        var signature = Request.Headers["Stripe-Signature"].FirstOrDefault()
                        ?? Request.Headers["X-Signature"].FirstOrDefault();
        return await webhook.HandleAsync(body, signature, ct) ? Ok() : Unauthorized();
    }
}
