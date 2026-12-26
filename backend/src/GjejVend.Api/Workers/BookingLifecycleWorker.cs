using GjejVend.Application.Bookings;

namespace GjejVend.Api.Workers;

internal sealed partial class BookingLifecycleWorker(IServiceScopeFactory scopes, ILogger<BookingLifecycleWorker> logger) : BackgroundService
{
    private static readonly TimeSpan Interval = TimeSpan.FromMinutes(1);

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        using var timer = new PeriodicTimer(Interval);
        do
        {
            try
            {
                await using var scope = scopes.CreateAsyncScope();
                var closed = await scope.ServiceProvider.GetRequiredService<BookingLifecycleService>().CloseOverdueAsync(stoppingToken);
                if (closed > 0)
                {
                    LogClosed(logger, closed);
                }

                var reminded = await scope.ServiceProvider.GetRequiredService<BookingReminderService>().SendDueAsync(stoppingToken);
                if (reminded > 0)
                {
                    LogReminded(logger, reminded);
                }
            }
            catch (Exception exception) when (exception is not OperationCanceledException)
            {
                LogCloseFailed(logger, exception);
            }
        }
        while (await timer.WaitForNextTickAsync(stoppingToken));
    }

    [LoggerMessage(Level = LogLevel.Information, Message = "Closed {Count} overdue bookings")]
    private static partial void LogClosed(ILogger logger, int count);

    [LoggerMessage(Level = LogLevel.Information, Message = "Sent {Count} booking reminders")]
    private static partial void LogReminded(ILogger logger, int count);

    [LoggerMessage(Level = LogLevel.Error, Message = "Closing overdue bookings failed")]
    private static partial void LogCloseFailed(ILogger logger, Exception exception);
}
