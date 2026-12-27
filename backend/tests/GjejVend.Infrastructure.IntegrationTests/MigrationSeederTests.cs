using GjejVend.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Microsoft.Extensions.Logging.Abstractions;
using Npgsql;

namespace GjejVend.Infrastructure.IntegrationTests;

[Collection(DatabaseGroup.Name)]
public sealed class MigrationSeederTests(DatabaseFixture database)
{
    [Fact]
    public async Task Empty_database_gets_every_migration_once()
    {
        var connectionString = await CreateDatabaseAsync();
        await using var context = CreateContext(connectionString);

        var first = await SeedAsync(connectionString);
        var second = await SeedAsync(connectionString);

        Assert.Equal(context.Database.GetMigrations(), first);
        Assert.Empty(second);
        Assert.Empty(await context.Database.GetPendingMigrationsAsync());
    }

    [Fact]
    public async Task Only_new_migrations_are_applied()
    {
        var connectionString = await CreateDatabaseAsync();
        await using var context = CreateContext(connectionString);
        var migrations = context.Database.GetMigrations().ToList();
        await context.GetService<IMigrator>().MigrateAsync(migrations[^2]);

        var applied = await SeedAsync(connectionString);

        Assert.Equal([migrations[^1]], applied);
    }

    [Fact]
    public async Task Instances_starting_together_apply_migrations_once()
    {
        var connectionString = await CreateDatabaseAsync();

        var results = await Task.WhenAll(Enumerable.Range(0, 3).Select(_ => SeedAsync(connectionString)));

        Assert.Single(results, applied => applied.Count > 0);
    }

    private static async Task<IReadOnlyList<string>> SeedAsync(string connectionString)
    {
        await using var context = CreateContext(connectionString);
        return await new MigrationSeeder(context, NullLogger<MigrationSeeder>.Instance).SeedAsync();
    }

    private static GjejVendDbContext CreateContext(string connectionString) =>
        new(new DbContextOptionsBuilder<GjejVendDbContext>()
            .UseNpgsql(connectionString, npgsql => npgsql
                .EnableRetryOnFailure()
                .MigrationsHistoryTable("__EFMigrationsHistory", "private"))
            .Options);

    private async Task<string> CreateDatabaseAsync()
    {
        var name = $"seeder_{Guid.NewGuid():N}";
        await using var connection = await database.OpenAsync();
        await connection.ExecuteAsync($"CREATE DATABASE {name} TEMPLATE template_postgis");
        return new NpgsqlConnectionStringBuilder(database.ConnectionString) { Database = name }.ConnectionString;
    }
}
