using GjejVend.Api.Authentication;
using GjejVend.Api.Middleware;
using GjejVend.Api.Workers;
using GjejVend.Application;
using GjejVend.Infrastructure.Bookings;
using GjejVend.Infrastructure.Payments;
using GjejVend.Infrastructure.Persistence;
using Serilog;
using Serilog.Events;
using Serilog.Formatting.Compact;

DotNetEnv.Env.TraversePath().NoClobber().Load();

var builder = WebApplication.CreateBuilder(args);

builder.Host.UseSerilog((context, services, logger) =>
{
    logger.ReadFrom.Configuration(context.Configuration)
        .ReadFrom.Services(services)
        .Enrich.FromLogContext();
    if (context.HostingEnvironment.IsDevelopment())
        logger.WriteTo.Console(outputTemplate: "[{Timestamp:HH:mm:ss} {Level:u3}] {SourceContext}: {Message:lj}{NewLine}{Exception}", formatProvider: System.Globalization.CultureInfo.InvariantCulture);
    else
        logger.WriteTo.Console(new RenderedCompactJsonFormatter());
}, preserveStaticLogger: true);

var connectionString = builder.Configuration.GetConnectionString("Default")
    ?? throw new InvalidOperationException(
        "Connection string 'Default' is missing. Set ConnectionStrings__Default in backend/.env (see backend/.env.example).");

var supabaseUrl = builder.Configuration["Supabase:Url"]
    ?? throw new InvalidOperationException(
        "Supabase URL is missing. Set Supabase__Url in backend/.env (see backend/.env.example).");

var stripeKey = builder.Configuration["Stripe:SecretKey"];
var stripeWebhookSecret = builder.Configuration["Stripe:WebhookSecret"];
if (!builder.Environment.IsDevelopment() && (string.IsNullOrWhiteSpace(stripeKey) || string.IsNullOrWhiteSpace(stripeWebhookSecret)))
{
    throw new InvalidOperationException(
        "Stripe is not configured. Set Stripe__SecretKey and Stripe__WebhookSecret (see backend/.env.example).");
}

var payments = new PaymentsSettings(
    stripeKey,
    stripeWebhookSecret,
    builder.Configuration["Frontend:BaseUrl"] ?? "http://localhost:5173",
    builder.Configuration["Payments:FakeWebhookSecret"] ?? "dev-webhook-secret-change-me");

builder.Services.AddSingleton(builder.Configuration.GetSection("Email").Get<EmailSettings>() ?? new EmailSettings());
builder.Services.AddApplication(connectionString, payments);
builder.Services.AddSupabaseAuthentication(supabaseUrl);
builder.Services.AddControllers()
    .AddJsonOptions(o => o.JsonSerializerOptions.Converters.Add(new System.Text.Json.Serialization.JsonStringEnumConverter(allowIntegerValues: false)));
builder.Services.AddEndpointsApiExplorer();
builder.Services.AddSwaggerGen();
builder.Services.AddHealthChecks();

if (builder.Configuration.GetValue("Bookings:CloseOverdue", true))
{
    builder.Services.AddHostedService<BookingLifecycleWorker>();
}

var allowedOrigins = builder.Configuration.GetSection("Cors:AllowedOrigins").Get<string[]>() ?? [];
builder.Services.AddCors(o => o.AddDefaultPolicy(p =>
    p.WithOrigins(allowedOrigins).AllowAnyHeader().AllowAnyMethod()));

var app = builder.Build();

app.UseSerilogRequestLogging(options =>
{
    options.Logger = app.Services.GetRequiredService<Serilog.ILogger>();
    options.GetLevel = (http, _, ex) => ex is not null || http.Response.StatusCode >= 500
        ? LogEventLevel.Error
        : http.Request.Path.StartsWithSegments("/health") ? LogEventLevel.Verbose
        : http.Response.StatusCode >= 400 ? LogEventLevel.Warning
        : LogEventLevel.Information;
    options.EnrichDiagnosticContext = (diagnostics, http) =>
        diagnostics.Set("UserId", http.User.FindFirst(SupabaseClaims.Subject)?.Value ?? "anonymous");
});
app.UseMiddleware<ExceptionMiddleware>();

if (app.Environment.IsDevelopment())
{
    app.UseSwagger();
    app.UseSwaggerUI();
}

app.UseCors();
app.UseAuthentication();
app.UseAuthorization();

app.MapControllers();
app.MapHealthChecks("/health");

if (app.Configuration.GetValue("Database:MigrateOnStartup", true))
{
    await using var scope = app.Services.CreateAsyncScope();
    await scope.ServiceProvider.GetRequiredService<MigrationSeeder>().SeedAsync();
}

await app.RunAsync();

public partial class Program;
