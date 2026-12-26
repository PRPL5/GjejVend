using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;

namespace GjejVend.Infrastructure.Bookings;

public static class BookingsInfrastructure
{
    public static IServiceCollection AddBookingsInfrastructure(this IServiceCollection services) =>
        services
            .AddScoped<IBookingRepository, BookingRepository>()
            .AddScoped<IReviewRepository, ReviewRepository>()
            .AddScoped<IFavoriteRepository, FavoriteRepository>()
            .AddScoped<INotificationRepository, NotificationRepository>()
            .AddScoped<IBookingReminderRepository, BookingReminderRepository>()
            .AddSingleton<INotificationSender>(provider => provider.GetService<EmailSettings>() is { IsConfigured: true } email
                ? new SmtpNotificationSender(email)
                : new LoggingNotificationSender(provider.GetRequiredService<ILogger<LoggingNotificationSender>>()));
}
