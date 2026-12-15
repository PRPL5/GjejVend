using GjejVend.Application.Identity;
using GjejVend.Infrastructure.Persistence;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Authentication.JwtBearer;

namespace GjejVend.Api.Authentication;

public static class AuthenticationSetup
{
    private const string AccountDeleted = "account_deleted";

    public static IServiceCollection AddSupabaseAuthentication(this IServiceCollection services, string supabaseUrl)
    {
        services
            .AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
            .AddJwtBearer(options =>
            {
                options.Authority = $"{supabaseUrl.TrimEnd('/')}/auth/v1";
                options.Audience = SupabaseClaims.Audience;
                options.MapInboundClaims = false;
                options.Events = new JwtBearerEvents
                {
                    OnTokenValidated = async context =>
                    {
                        if (!Guid.TryParse(context.Principal?.FindFirst(SupabaseClaims.Subject)?.Value, out var userId)) return;
                        var profiles = context.HttpContext.RequestServices.GetRequiredService<IProfileService>();
                        if (!await profiles.IsDeletedAsync(userId, context.HttpContext.RequestAborted)) return;
                        context.HttpContext.Items[AccountDeleted] = true;
                        context.Fail(AccountDeleted);
                    },
                    OnChallenge = async context =>
                    {
                        if (!context.HttpContext.Items.ContainsKey(AccountDeleted)) return;
                        context.HandleResponse();
                        context.Response.StatusCode = StatusCodes.Status401Unauthorized;
                        await context.Response.WriteAsJsonAsync(
                            new ProblemDetails
                            {
                                Status = StatusCodes.Status401Unauthorized,
                                Title = "This account has been deleted.",
                                Extensions = { ["code"] = AccountDeleted },
                            },
                            options: null,
                            contentType: "application/problem+json");
                    },
                };
            });

        services.AddAuthorization();
        services.AddHttpContextAccessor();
        services.AddScoped<ICurrentUser, HttpCurrentUser>();

        return services;
    }
}
