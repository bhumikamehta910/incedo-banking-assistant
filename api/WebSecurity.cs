using Microsoft.AspNetCore.RateLimiting;
using System.Threading.RateLimiting;
using System.Security.Claims;

public static class WebSecurity
{
    public static void AddBankingLimits(this IServiceCollection services)
    {
        services.AddRateLimiter(options =>
        {
            options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
            options.OnRejected = async (context, cancellation) =>
            {
                if (context.Lease.TryGetMetadata(MetadataName.RetryAfter, out var wait))
                    context.HttpContext.Response.Headers.RetryAfter = ((int)Math.Ceiling(wait.TotalSeconds)).ToString();
                await context.HttpContext.Response.WriteAsJsonAsync(new { error = "Too many requests. Please try again later." }, cancellation);
            };
            AddWindow(options, "login", 10, 1, byAccount: false);
            AddWindow(options, "register", 5, 10, byAccount: false);
            AddWindow(options, "writes", 60, 1, byAccount: true);
            AddWindow(options, "uploads", 30, 1, byAccount: true);
            AddWindow(options, "analysis", 10, 1, byAccount: true);
        });
    }

    private static void AddWindow(RateLimiterOptions options, string name, int permits, int minutes, bool byAccount)
    {
        options.AddPolicy(name, context =>
        {
            // Use the connection peer for anonymous requests, never an untrusted forwarded header.
            var account = byAccount ? context.User.FindFirstValue(ClaimTypes.NameIdentifier) : null;
            var key = account ?? context.Connection.RemoteIpAddress?.ToString() ?? "local";
            return RateLimitPartition.GetFixedWindowLimiter(key, _ => new FixedWindowRateLimiterOptions {
                PermitLimit = permits, Window = TimeSpan.FromMinutes(minutes), QueueLimit = 0
            });
        });
    }

    public static async Task GuardRequest(HttpContext context, RequestDelegate next)
    {
        var headers = context.Response.Headers;
        headers.CacheControl = "no-store";
        headers["X-Content-Type-Options"] = "nosniff";
        headers["X-Frame-Options"] = "DENY";
        headers["Referrer-Policy"] = "no-referrer";
        headers["Content-Security-Policy"] = "default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'";
        var request = context.Request;
        if (!HttpMethods.IsGet(request.Method) && !HttpMethods.IsHead(request.Method) && !HttpMethods.IsOptions(request.Method))
        {
            var origin = request.Headers.Origin;
            var site = request.Headers["Sec-Fetch-Site"];
            if (request.Headers["X-Banking-Request"] != "1" ||
                (origin.Count > 0 && !string.Equals(origin, $"{request.Scheme}://{request.Host}", StringComparison.OrdinalIgnoreCase)) ||
                (site.Count > 0 && site != "same-origin" && site != "none"))
            {
                context.Response.StatusCode = StatusCodes.Status403Forbidden;
                return;
            }
        }
        await next(context);
    }
}
