using FluentValidation;
using GjejVend.Application.Bookings.Events;
using GjejVend.Application.Payments;
using GjejVend.Infrastructure.Bookings;
using Microsoft.Extensions.DependencyInjection;

namespace GjejVend.Application.Bookings;

public static class BookingsModule
{
    public static IServiceCollection AddBookings(this IServiceCollection services) =>
        services
            .AddBookingsInfrastructure()
            .AddValidatorsFromAssemblyContaining<BookingService>(ServiceLifetime.Singleton, includeInternalTypes: true)
            .AddScoped<BookingEmailSender>()
            .AddScoped<BookingEventPublisher>()
            .AddScoped<IBookingEventObserver, NotificationObserver>()
            .AddScoped<IBookingEventObserver, ReviewReminderObserver>()
            .AddScoped<IBookingEventObserver, EmailNotificationObserver>()
            .AddScoped<IBookingEventObserver, RefundObserver>()
            .AddScoped<IPaymentEventObserver, PaymentConfirmationObserver>()
            .AddScoped<BookingService>()
            .AddScoped<IBookingConfirmation>(provider => provider.GetRequiredService<BookingService>())
            .AddScoped<IBookingExtension>(provider => provider.GetRequiredService<BookingService>())
            .AddScoped<BookingDeskService>()
            .AddScoped<BookingLifecycleService>()
            .AddScoped<BookingReminderService>()
            .AddScoped<ReviewService>()
            .AddScoped<FavoriteService>()
            .AddScoped<NotificationService>();
}
