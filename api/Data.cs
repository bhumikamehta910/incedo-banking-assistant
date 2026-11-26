using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Identity.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore;
using System.ComponentModel.DataAnnotations;
using System.Security.Cryptography;

public class Member : IdentityUser
{
    public string DisplayName { get; set; } = "";
    public string City { get; set; } = "";
}
public class Product
{
    public int Id { get; set; }
    public required string Name { get; set; }
}
public class Application
{
    public int Id { get; set; }
    public required string OwnerId { get; set; }
    public Member Owner { get; set; } = null!;
    public int ProductId { get; set; }
    public Product Product { get; set; } = null!;
    public required string Purpose { get; set; }
    [ConcurrencyCheck] public string Status { get; set; } = "Awaiting KYC";
    public string? Reason { get; set; }
    public DateTime Created { get; set; } = DateTime.UtcNow;
    public KycDocument? Document { get; set; }
}
public class KycDocument
{
    public int Id { get; set; }
    public int ApplicationId { get; set; }
    public required string SampleName { get; set; }
    public required string StorageName { get; set; }
}
public class Notification
{
    public int Id { get; set; }
    public int ApplicationId { get; set; }
    public Application Application { get; set; } = null!;
    public required string Text { get; set; }
    public DateTime Created { get; set; } = DateTime.UtcNow;
}
public class SupportTicket
{
    public int Id { get; set; }
    public required string OwnerId { get; set; }
    public Member Owner { get; set; } = null!;
    public required string Subject { get; set; }
    public DateTime Created { get; set; } = DateTime.UtcNow;
    public List<TicketMessage> Messages { get; set; } = [];
}
public class TicketMessage
{
    public int Id { get; set; }
    public int SupportTicketId { get; set; }
    public bool FromAgent { get; set; }
    public required string Text { get; set; }
    public DateTime Created { get; set; } = DateTime.UtcNow;
}
public class BankDb(DbContextOptions<BankDb> options) : IdentityDbContext<Member>(options)
{
    public DbSet<Product> BankingProducts => Set<Product>();
    public DbSet<Application> Applications => Set<Application>();
    public DbSet<KycDocument> KYCDocuments => Set<KycDocument>();
    public DbSet<Notification> Notifications => Set<Notification>();
    public DbSet<SupportTicket> SupportTickets => Set<SupportTicket>();
    public DbSet<TicketMessage> TicketMessages => Set<TicketMessage>();
}
public static class Seed
{
    public static async Task Run(IServiceProvider services, bool demo, string directory)
    {
        var db = services.GetRequiredService<BankDb>();
        await db.Database.MigrateAsync();
        if (!await db.BankingProducts.AnyAsync())
        {
            db.BankingProducts.AddRange(new Product { Name = "Savings Account" }, new Product { Name = "Credit Card" }, new Product { Name = "Personal Loan" });
            await db.SaveChangesAsync();
        }
        var roles = services.GetRequiredService<RoleManager<IdentityRole>>();
        foreach (var role in new[] { "Customer", "Agent" })
            if (!await roles.RoleExistsAsync(role)) Check(await roles.CreateAsync(new IdentityRole(role)));
        if (!demo) return;
        var users = services.GetRequiredService<UserManager<Member>>();
        foreach (var role in new[] { "Customer", "Agent" })
        {
            var email = role.ToLowerInvariant() + "@example.test";
            if (await users.FindByEmailAsync(email) != null) continue;
            string password = "Demo!" + Convert.ToHexString(RandomNumberGenerator.GetBytes(12)) + "a7";
            var member = new Member { UserName = email, Email = email, DisplayName = role == "Customer" ? "Alex Morgan" : "Sam Rivera", City = "Demo City" };
            await using var transaction = await db.Database.BeginTransactionAsync();
            Check(await users.CreateAsync(member, password));
            Check(await users.AddToRoleAsync(member, role));
            await File.WriteAllLinesAsync(Path.Combine(directory, role + "-login.txt"), [email, password]);
            await transaction.CommitAsync();
        }
    }
    public static void Check(IdentityResult result)
    {
        if (!result.Succeeded) throw new InvalidOperationException(string.Join(" ", result.Errors.Select(e => e.Description)));
    }
}
