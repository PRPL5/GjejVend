using GjejVend.Application.Identity;
using GjejVend.Domain.Identity;
using GjejVend.Infrastructure.Persistence;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Authentication.JwtBearer;

namespace GjejVend.Api.Authentication;

public static class AuthenticationSetup
{
    private const string BlockedAccount = "blocked_account";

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
                        (string Code, string Title)? blocked = await profiles.GetStatusAsync(userId, context.HttpContext.RequestAborted) switch
                        {
                            AccountStatus.Deleted => ("account_deleted", "This account has been deleted."),
                            AccountStatus.Suspended => ("account_suspended", "This account has been suspended."),
                            _ => null,
                        };
                        if (blocked is not { } account) return;
                        context.HttpContext.Items[BlockedAccount] = account;
                        context.Fail(account.Code);
                    },
                    OnChallenge = async context =>
                    {
                        if (context.HttpContext.Items[BlockedAccount] is not (string code, string title)) return;
                        context.HandleResponse();
                        context.Response.StatusCode = StatusCodes.Status401Unauthorized;
                        await context.Response.WriteAsJsonAsync(
                            new ProblemDetails
                            {
                                Status = StatusCodes.Status401Unauthorized,
                                Title = title,
                                Extensions = { ["code"] = code },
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
