using FluentValidation;
using GjejVend.Application.Common;
using GjejVend.Domain.Common;
using Microsoft.AspNetCore.Mvc;
using Npgsql;

namespace GjejVend.Api.Middleware;

public sealed class ExceptionMiddleware(RequestDelegate next, ILogger<ExceptionMiddleware> logger)
{
    public async Task InvokeAsync(HttpContext context)
    {
        try
        {
            await next(context);
        }
        catch (Exception ex) when (ex is Application.Common.NotFoundException or Application.Common.ForbiddenException or BusinessRuleException)
        {
            var (status, title) = ex switch
            {
                Application.Common.NotFoundException => (StatusCodes.Status404NotFound, "Not found"),
                Application.Common.ForbiddenException => (StatusCodes.Status403Forbidden, "Forbidden"),
                _ => (StatusCodes.Status400BadRequest, "Business rule violated"),
            };
            await Write(context, new ProblemDetails { Status = status, Title = title, Detail = ex.Message });
        }
        catch (DomainException ex)
        {
            var status = ex switch
            {
                Domain.Common.NotFoundException => StatusCodes.Status404NotFound,
                Domain.Common.ForbiddenException => StatusCodes.Status403Forbidden,
                _ => StatusCodes.Status409Conflict,
            };
            await Write(context, new ProblemDetails { Status = status, Title = ex.Message, Detail = ex.Message, Extensions = { ["code"] = ex.Code } });
        }
        catch (ValidationException ex)
        {
            var errors = ex.Errors
                .GroupBy(e => e.PropertyName)
                .ToDictionary(g => g.Key, g => g.Select(e => e.ErrorMessage).ToArray());
            logger.LogWarning("Validation failed for {Method} {Path}: {Fields}", context.Request.Method, context.Request.Path, errors.Keys);
            await Write(context, new ValidationProblemDetails(errors)
            {
                Status = StatusCodes.Status400BadRequest,
                Title = "The request is not valid.",
                Extensions = { ["code"] = "validation_failed" },
            });
        }
        catch (Exception ex) when (RejectedByDatabase(ex) is { } status)
        {
            logger.LogWarning(ex, "The database rejected {Method} {Path}", context.Request.Method, context.Request.Path);
            await Write(context, new ProblemDetails
            {
                Status = status,
                Title = status == StatusCodes.Status409Conflict
                    ? "This was changed at the same time. Try again."
                    : "The request is not valid.",
            });
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            logger.LogError(ex, "Unhandled exception for {Method} {Path} (trace {TraceId})", context.Request.Method, context.Request.Path, context.TraceIdentifier);
            await Write(context, new ProblemDetails
            {
                Status = StatusCodes.Status500InternalServerError,
                Title = "Server error",
                Detail = "Something went wrong.",
                Extensions = { ["traceId"] = context.TraceIdentifier },
            });
        }
    }

    private static int? RejectedByDatabase(Exception exception) =>
        (exception as PostgresException ?? exception.InnerException as PostgresException)?.SqlState switch
        {
            PostgresErrorCodes.UniqueViolation or PostgresErrorCodes.ExclusionViolation => StatusCodes.Status409Conflict,
            PostgresErrorCodes.CheckViolation => StatusCodes.Status400BadRequest,
            { } state when state.StartsWith("22", StringComparison.Ordinal) => StatusCodes.Status400BadRequest,
            _ => null,
        };

    private static Task Write(HttpContext context, ProblemDetails problem)
    {
        context.Response.StatusCode = problem.Status!.Value;
        return context.Response.WriteAsJsonAsync(problem, problem.GetType(), options: null, contentType: "application/problem+json");
    }
}
