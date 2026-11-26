using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.EntityFrameworkCore;
using System.ComponentModel.DataAnnotations;
using System.Security.Claims;

var builder = WebApplication.CreateBuilder(args);
var dataDir = Path.GetFullPath(builder.Configuration["Banking:DataDir"] ?? Path.Combine(builder.Environment.ContentRootPath, "App_Data"));
Directory.CreateDirectory(dataDir);
builder.Services.AddDataProtection().PersistKeysToFileSystem(new DirectoryInfo(Path.Combine(dataDir, "keys")));
builder.Services.AddDbContext<BankDb>(o => o.UseSqlite(new Microsoft.Data.Sqlite.SqliteConnectionStringBuilder { DataSource = Path.Combine(dataDir, "bank.db"), ForeignKeys = true }.ToString()));
builder.Services.AddIdentity<Member, IdentityRole>(o => {
    o.User.RequireUniqueEmail = true;
    o.Password.RequiredLength = 8;
    o.Lockout.MaxFailedAccessAttempts = 5;
}).AddEntityFrameworkStores<BankDb>();
builder.Services.ConfigureApplicationCookie(o => {
    o.Cookie.Name = "incedo.session";
    o.Cookie.HttpOnly = true;
    o.Cookie.SameSite = SameSiteMode.Strict;
    o.ExpireTimeSpan = TimeSpan.FromHours(2);
    o.Events.OnRedirectToLogin = ctx => { ctx.Response.StatusCode = 401; return Task.CompletedTask; };
    o.Events.OnRedirectToAccessDenied = ctx => { ctx.Response.StatusCode = 403; return Task.CompletedTask; };
});
builder.Services.AddAuthorization();
builder.Services.AddHttpClient<Assistant>(c => c.Timeout = TimeSpan.FromSeconds(15));
builder.WebHost.ConfigureKestrel(o => o.Limits.MaxRequestBodySize = 3 * 1024 * 1024);
var app = builder.Build();
using (var scope = app.Services.CreateScope())
    await Seed.Run(scope.ServiceProvider, app.Environment.IsDevelopment(), dataDir);

app.UseExceptionHandler(handler => handler.Run(async ctx => {
    var error = ctx.Features.Get<Microsoft.AspNetCore.Diagnostics.IExceptionHandlerFeature>()?.Error;
    ctx.Response.StatusCode = error switch { DbUpdateConcurrencyException => 409, BadHttpRequestException bad => bad.StatusCode, InvalidDataException => 400, _ => 500 };
    await ctx.Response.WriteAsJsonAsync(new { error = ctx.Response.StatusCode == 409 ? "This record has changed. Refresh and try again." : "Request could not be completed." });
}));
// Custom header + no CORS prevents cross-origin browser submissions, including multipart forms.
app.Use(async (ctx, next) => {
    ctx.Response.Headers["X-Content-Type-Options"] = "nosniff";
    ctx.Response.Headers.CacheControl = "no-store";
    if (ctx.Request.Method == "POST" && ctx.Request.Headers["X-Banking-Request"] != "1") { ctx.Response.StatusCode = 403; return; }
    await next();
});
app.UseAuthentication();
app.UseAuthorization();
var api = app.MapGroup("/api");
api.MapPost("/register", async (Credentials input, UserManager<Member> users, BankDb db) => {
    if (!Rules.Text(input.Name, 2, 80) || !Rules.Email(input.Email) || !Rules.Text(input.Password, 8, 128)) return Rules.Bad("Enter a name, valid email and password of 8–128 characters.");
    var email = input.Email!.Trim();
    var member = new Member { Email = email, UserName = email, DisplayName = input.Name!.Trim() };
    await using var tx = await db.Database.BeginTransactionAsync();
    var result = await users.CreateAsync(member, input.Password!);
    if (!result.Succeeded) return Rules.Bad(string.Join(" ", result.Errors.Select(e => e.Description)));
    Seed.Check(await users.AddToRoleAsync(member, "Customer"));
    await tx.CommitAsync();
    return Results.NoContent();
});
api.MapPost("/login", async (Credentials input, SignInManager<Member> signIn) => {
    if (!Rules.Email(input.Email) || !Rules.Text(input.Password, 1, 128)) return Rules.Bad("Enter a valid email and password.");
    var result = await signIn.PasswordSignInAsync(input.Email!.Trim(), input.Password!, false, true);
    return result.Succeeded ? Results.NoContent() : Results.Json(new { error = "Sign-in failed. Check your details or try later." }, statusCode: 401);
});
var secured = api.MapGroup("").RequireAuthorization();
secured.MapPost("/logout", async (SignInManager<Member> signIn) => { await signIn.SignOutAsync(); return Results.NoContent(); });
secured.MapGet("/profile", async (ClaimsPrincipal user, UserManager<Member> users) => {
    var m = await users.FindByIdAsync(user.Id());
    return m == null ? Results.Unauthorized() : Results.Ok(new { m.Email, m.DisplayName, m.City, role = user.IsInRole("Agent") ? "Agent" : "Customer" });
});
secured.MapPost("/profile", async (Profile input, ClaimsPrincipal user, UserManager<Member> users) => {
    if (!Rules.Text(input.DisplayName, 2, 80) || input.City == null || input.City.Length > 80) return Rules.Bad("Check the name and city (maximum 80 characters).");
    var m = await users.FindByIdAsync(user.Id());
    if (m == null) return Results.Unauthorized();
    m.DisplayName = input.DisplayName!.Trim();
    m.City = input.City.Trim();
    return (await users.UpdateAsync(m)).Succeeded ? Results.NoContent() : Rules.Bad("Profile update failed.");
});
Banking.Map(secured, dataDir, app.Environment.ContentRootPath);
Tickets.Map(secured);
app.Run();

public record Credentials(string? Email, string? Password, string? Name);
public record Profile(string? DisplayName, string? City);
public static class Rules
{
    public static string Id(this ClaimsPrincipal user) => user.FindFirstValue(ClaimTypes.NameIdentifier)!;
    public static bool Email(string? s) => Text(s, 3, 254) && new EmailAddressAttribute().IsValid(s!.Trim());
    public static bool Text(string? s, int min, int max) => s != null && s.Length <= max && s.Trim().Length >= min;
    public static IResult Bad(string message) => Results.BadRequest(new { error = message });
}
