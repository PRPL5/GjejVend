using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using Npgsql;

namespace GjejVend.Infrastructure.Persistence;

public sealed partial class MigrationSeeder(GjejVendDbContext context, ILogger<MigrationSeeder> logger)
{
    private const string LockSql = "SELECT pg_advisory_xact_lock(hashtext('gjejvend.migrations'))";
    private static readonly TimeSpan Timeout = TimeSpan.FromMinutes(5);

    public Task<IReadOnlyList<string>> SeedAsync(CancellationToken cancellationToken = default)
    {
        context.Database.SetCommandTimeout(Timeout);
        return context.Database.CreateExecutionStrategy().ExecuteAsync(ApplyPendingAsync, cancellationToken);
    }

    private async Task<IReadOnlyList<string>> ApplyPendingAsync(CancellationToken cancellationToken)
    {
        await using var connection = new NpgsqlConnection(context.Database.GetConnectionString());
        await connection.OpenAsync(cancellationToken);
        await using var transaction = await connection.BeginTransactionAsync(cancellationToken);
        await using var command = new NpgsqlCommand(LockSql, connection, transaction) { CommandTimeout = (int)Timeout.TotalSeconds };
        await command.ExecuteNonQueryAsync(cancellationToken);

        var pending = (await context.Database.GetPendingMigrationsAsync(cancellationToken)).ToList();
        if (pending.Count == 0)
        {
            LogUpToDate(logger);
            return pending;
        }

        LogApplying(logger, pending.Count, string.Join(", ", pending));
        await context.Database.MigrateAsync(cancellationToken);
        LogApplied(logger, pending.Count);
        return pending;
    }

    [LoggerMessage(Level = LogLevel.Information, Message = "Database is up to date, no new migrations")]
    private static partial void LogUpToDate(ILogger logger);

    [LoggerMessage(Level = LogLevel.Information, Message = "Applying {Count} new migrations: {Migrations}")]
    private static partial void LogApplying(ILogger logger, int count, string migrations);

    [LoggerMessage(Level = LogLevel.Information, Message = "Applied {Count} new migrations")]
    private static partial void LogApplied(ILogger logger, int count);
}
