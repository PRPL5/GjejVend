using GjejVend.Application.Admin;
using GjejVend.Application.Bookings;
using GjejVend.Application.Common;
using GjejVend.Application.Identity;
using GjejVend.Application.Listings;
using GjejVend.Application.Payments;
using GjejVend.Infrastructure;
using GjejVend.Infrastructure.Payments;
using Microsoft.Extensions.DependencyInjection;

namespace GjejVend.Application;

public static class DependencyInjection
{
    public static IServiceCollection AddApplication(
        this IServiceCollection services, string connectionString, PaymentsSettings payments)
    {
        services.AddInfrastructure(connectionString, payments);

        services.AddSingleton(TimeProvider.System);
        services.AddScoped<AccessGuard>();
        services.AddScoped<IPlatformSettingsReader, PlatformSettingsReader>();
        services.AddScoped<IRoleService, RoleService>();
        services.AddScoped<IRoleAdminService, RoleAdminService>();
        services.AddScoped<IProfileService, ProfileService>();

        services.AddScoped<IProviderService, ProviderService>();
        services.AddScoped<IListingOwnership, ListingOwnership>();
        services.AddScoped<IParkingLocationFactory, ParkingLocationFactory>();
        services.AddScoped<IListingService, ListingService>();
        services.AddScoped<IScheduleService, ScheduleService>();
        services.AddScoped<IRateService, RateService>();
        services.AddScoped<IPricingQuery, PricingQuery>();
        services.AddScoped<IOccupancyService, OccupancyService>();
        services.AddScoped<ISearchService, SearchService>();
        services.AddScoped<ISpaceService, SpaceService>();
        services.AddScoped<IFeatureService, FeatureService>();
        services.AddScoped<IPhotoService, PhotoService>();
        services.AddScoped<IListingReviewService, ListingReviewService>();
        services.AddScoped<IListingModeration, ListingModeration>();
        services.AddScoped<IAvailabilityService, AvailabilityService>();

        services.AddScoped<ICommissionService, CommissionService>();
        services.AddScoped<IPaymentService, PaymentService>();
        services.AddScoped<IPaymentWebhookService, PaymentWebhookService>();

        services.AddSingleton<IRefundPolicy, TimeBasedRefundPolicy>();
        services.AddSingleton<IRefundPolicy, FullRefundPolicy>();
        services.AddSingleton<IRefundPolicy, NoRefundPolicy>();
        services.AddScoped<IRefundPolicyResolver, RefundPolicyResolver>();
        services.AddScoped<IRefundService, RefundService>();
        services.AddScoped<IEarningsService, EarningsService>();
        services.AddScoped<IInvoiceService, InvoiceService>();
        services.AddScoped<IPayoutService, PayoutService>();

        services.AddScoped<IVerificationService, VerificationService>();
        services.AddScoped<IReportService, ReportService>();
        services.AddScoped<IAuditLogService, AuditLogService>();
        services.AddScoped<IAdminSettingsService, AdminSettingsService>();

        services.AddBookings();
        return services;
    }
}
