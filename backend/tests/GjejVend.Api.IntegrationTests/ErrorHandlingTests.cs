using GjejVend.Domain.Identity;
using GjejVend.Infrastructure.Identity;
using GjejVend.Infrastructure.Persistence;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;
using Serilog.Core;
using Serilog.Events;
using System.Collections.Concurrent;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Net;
using System.Text.Json;

namespace GjejVend.Api.IntegrationTests;

public sealed class ErrorHandlingTests(ApiFactory factory) : IClassFixture<ApiFactory>
{
    private sealed class CollectingSink : ILogEventSink
    {
        public ConcurrentQueue<LogEvent> Events { get; } = new();

        public void Emit(LogEvent logEvent) => Events.Enqueue(logEvent);
    }

    private sealed class BrokenProfiles : IProfileRepository
    {
        private static InvalidOperationException Down() => new InvalidOperationException("database is down");

        public Task<Profile?> FindProfileAsync(Guid userId, CancellationToken ct = default) => throw Down();

        public Task<IReadOnlyList<Vehicle>> ListVehiclesAsync(Guid userId, CancellationToken ct = default) => throw Down();

        public Task<PagedResult<Vehicle>> PageVehiclesAsync(Guid userId, PageRequest paging, CancellationToken ct = default) => throw Down();

        public Task<Vehicle?> FindVehicleAsync(Guid userId, Guid vehicleId, CancellationToken ct = default) => throw Down();

        public Task<bool> PlateTakenAsync(Guid userId, string plate, Guid? exceptVehicleId, CancellationToken ct = default) => throw Down();

        public void AddVehicle(Vehicle vehicle) => throw Down();

        public void RemoveVehicle(Vehicle vehicle) => throw Down();

        public Task SetDefaultVehicleAsync(Guid userId, Guid vehicleId, CancellationToken ct = default) => throw Down();

        public Task SaveChangesAsync(CancellationToken ct = default) => throw Down();

        public Task<AccountStatus?> GetStatusAsync(Guid userId, CancellationToken ct = default) => Task.FromResult<AccountStatus?>(AccountStatus.Active);

        public Task<bool> HasOpenBookingsAsync(Guid userId, DateTime now, CancellationToken ct = default) => throw Down();

        public Task<bool> HasLotsAsync(Guid userId, CancellationToken ct = default) => throw Down();

        public Task DeleteAccountAsync(Profile profile, CancellationToken ct = default) => throw Down();
    }

    private (HttpClient Client, CollectingSink Logs) Start(bool brokenDatabase = false)
    {
        var sink = new CollectingSink();
        var app = factory.WithWebHostBuilder(builder => builder.ConfigureTestServices(services =>
        {
            services.AddSingleton<ILogEventSink>(sink);
            if (brokenDatabase) services.AddScoped<IProfileRepository, BrokenProfiles>();
        }));
        var client = app.CreateClient();
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", factory.CreateToken(Guid.NewGuid()));
        return (client, sink);
    }

    private static async Task<LogEvent> WaitForAsync(CollectingSink logs, Func<LogEvent, bool> match)
    {
        for (var i = 0; i < 40; i++)
        {
            var found = logs.Events.FirstOrDefault(match);
            if (found is not null) return found;
            await Task.Delay(50);
        }
        throw new Xunit.Sdk.XunitException("The expected log event was not written.");
    }

    private static string Rendered(LogEvent e) => e.RenderMessage(System.Globalization.CultureInfo.InvariantCulture);

    [Fact]
    public async Task An_invalid_request_returns_400_with_field_errors_and_is_logged()
    {
        var (client, logs) = Start();
        using var disposeClient = client;

        using var response = await client.PostAsJsonAsync("/me/vehicles", new { plate = "!!", vehicleType = "Car", label = new string('x', 41) });

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Equal("application/problem+json", response.Content.Headers.ContentType?.MediaType);
        var problem = await response.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal("validation_failed", problem.GetProperty("code").GetString());
        var errors = problem.GetProperty("errors");
        Assert.True(errors.TryGetProperty("Plate", out _));
        Assert.True(errors.TryGetProperty("Label", out _));

        Assert.Contains(logs.Events, e => e.Level == LogEventLevel.Warning && Rendered(e).Contains("Validation failed for \"POST\" \"/me/vehicles\""));
        var request = await WaitForAsync(logs, e => e.Properties.ContainsKey("Elapsed"));
        Assert.Equal(LogEventLevel.Warning, request.Level);
        Assert.Equal("400", request.Properties["StatusCode"].ToString());
        Assert.Equal("\"/me/vehicles\"", request.Properties["RequestPath"].ToString());
    }

    [Fact]
    public async Task An_unexpected_error_returns_500_without_details_and_logs_the_exception()
    {
        var (client, logs) = Start(brokenDatabase: true);
        using var disposeClient = client;

        using var response = await client.GetAsync("/me/profile");

        Assert.Equal(HttpStatusCode.InternalServerError, response.StatusCode);
        var body = await response.Content.ReadAsStringAsync();
        Assert.DoesNotContain("database is down", body);
        Assert.DoesNotContain("   at ", body);
        var traceId = JsonDocument.Parse(body).RootElement.GetProperty("traceId").GetString();
        Assert.False(string.IsNullOrEmpty(traceId));

        var error = Assert.Single(logs.Events, e => e.Level == LogEventLevel.Error && e.Exception is not null);
        Assert.Equal("database is down", error.Exception!.Message);
        Assert.Equal($"\"{traceId}\"", error.Properties["TraceId"].ToString());
    }

    [Fact]
    public async Task Requests_are_logged_with_status_time_and_user()
    {
        var (client, logs) = Start();
        using var disposeClient = client;

        using var response = await client.GetAsync("/me/vehicles");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var request = await WaitForAsync(logs, e => e.Properties.ContainsKey("Elapsed"));
        Assert.Equal("\"/me/vehicles\"", request.Properties["RequestPath"].ToString());
        Assert.Equal(LogEventLevel.Information, request.Level);
        Assert.Equal("200", request.Properties["StatusCode"].ToString());
        Assert.NotEqual("\"anonymous\"", request.Properties["UserId"].ToString());
    }
}
