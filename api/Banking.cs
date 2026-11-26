using System.Security.Claims;
using System.Security.Cryptography;
using Microsoft.EntityFrameworkCore;

public record Apply(int ProductId, string? Purpose);
public record Review(string? Status, string? Reason);

public static class Banking
{
    private const int MaxFile = 2 * 1024 * 1024;
    private static readonly Dictionary<string,string> Types = new() { [".pdf"] = "application/pdf", [".jpg"] = "image/jpeg", [".png"] = "image/png" };
    public static void Map(RouteGroupBuilder routes, string dataDir, string contentRoot)
    {
        var customer = routes.MapGroup("").RequireAuthorization(policy => policy.RequireRole("Customer"));
        var agent = routes.MapGroup("").RequireAuthorization(policy => policy.RequireRole("Agent"));
        var sampleDir = Path.Combine(contentRoot, "Samples");
        var uploads = Directory.CreateDirectory(Path.Combine(dataDir, "uploads")).FullName;
        routes.MapGet("/products", (BankDb db) => db.BankingProducts.OrderBy(x => x.Id).ToListAsync());
        routes.MapGet("/applications", (ClaimsPrincipal user, BankDb db) =>
            db.Applications.Where(x => user.IsInRole("Agent") || x.OwnerId == user.Id()).OrderByDescending(x => x.Id)
                .Select(x => new { x.Id, product = x.Product.Name, customer = x.Owner.DisplayName, x.Purpose, x.Status, x.Reason, x.Created, document = x.Document == null ? null : x.Document.SampleName }).ToListAsync());
        customer.MapPost("/applications", async (Apply input, ClaimsPrincipal user, BankDb db) => {
            if (!Rules.Text(input.Purpose, 5, 500) || !await db.BankingProducts.AnyAsync(p => p.Id == input.ProductId))
                return Rules.Bad("Select a product and enter a purpose of 5–500 characters.");
            var item = new Application { OwnerId = user.Id(), ProductId = input.ProductId, Purpose = input.Purpose!.Trim() };
            db.Applications.Add(item);
            await db.SaveChangesAsync();
            return Results.Ok(new { item.Id });
        });
        customer.MapGet("/samples/{format}", (string format) => {
            var ext = "." + format;
            return Types.TryGetValue(ext, out var type) ? Results.File(Path.Combine(sampleDir, "sample" + ext), type, "sample" + ext) : Results.NotFound();
        });
        customer.MapPost("/applications/{id:int}/kyc", async (int id, HttpRequest request, ClaimsPrincipal user, BankDb db) => {
            var item = await db.Applications.SingleOrDefaultAsync(a => a.Id == id && a.OwnerId == user.Id());
            if (item == null) return Results.NotFound();
            if (item.Status != "Awaiting KYC") return Results.Conflict(new { error = "KYC has already been submitted." });
            if (!request.HasFormContentType) return Rules.Bad("Choose a dummy KYC file.");
            var form = await request.ReadFormAsync();
            if (form.Files.Count != 1) return Rules.Bad("Select exactly one sample file.");
            var file = form.Files[0];
            var ext = Path.GetExtension(file.FileName).ToLowerInvariant();
            if (!Types.ContainsKey(ext) || file.Length < 1 || file.Length > MaxFile) return Rules.Bad("Use a supplied PDF, JPG or PNG up to 2 MB.");
            var name = "sample" + ext;
            await using var uploaded = file.OpenReadStream();
            await using var sample = File.OpenRead(Path.Combine(sampleDir, name));
            // Exact-byte hash matching also verifies the entire file signature and contents.
            var uploadHash = await SHA256.HashDataAsync(uploaded);
            var sampleHash = await SHA256.HashDataAsync(sample);
            if (!CryptographicOperations.FixedTimeEquals(uploadHash, sampleHash))
                return Rules.Bad("Only the supplied synthetic KYC samples are accepted.");
            var storageName = Guid.NewGuid().ToString("N") + ext;
            var path = Path.Combine(uploads, storageName);
            try
            {
                sample.Position = 0;
                await using (var destination = File.Create(path)) await sample.CopyToAsync(destination);
                item.Document = new KycDocument { SampleName = name, StorageName = storageName };
                item.Status = "Pending review";
                await db.SaveChangesAsync();
            }
            catch { File.Delete(path); throw; }
            return Results.NoContent();
        });
        routes.MapGet("/applications/{id:int}/document", async (int id, ClaimsPrincipal user, BankDb db) => {
            var doc = await db.Applications.Where(x => x.Id == id && (user.IsInRole("Agent") || x.OwnerId == user.Id())).Select(x => x.Document).SingleOrDefaultAsync();
            return doc == null ? Results.NotFound() : Results.File(Path.Combine(uploads, doc.StorageName), Types[Path.GetExtension(doc.SampleName)], doc.SampleName);
        });
        MapReview(agent, customer);
    }
    private static void MapReview(RouteGroupBuilder agent, RouteGroupBuilder customer)
    {
        agent.MapPost("/applications/{id:int}/decision", async (int id, Review input, BankDb db) => {
            if (input.Status is not ("Approved" or "Rejected") || !Rules.Text(input.Reason, 3, 500)) return Rules.Bad("Choose a decision and enter a reason of 3–500 characters.");
            var item = await db.Applications.Include(x => x.Product).SingleOrDefaultAsync(x => x.Id == id);
            if (item == null) return Results.NotFound();
            if (item.Status != "Pending review") return Results.Conflict(new { error = "Only applications pending review can be decided." });
            item.Status = input.Status;
            item.Reason = input.Reason!.Trim();
            db.Notifications.Add(new Notification { ApplicationId = id, Text = $"{item.Product.Name} application #{id} was {item.Status.ToLowerInvariant()}. {item.Reason}" });
            await db.SaveChangesAsync();
            return Results.NoContent();
        });
        customer.MapGet("/notifications", (ClaimsPrincipal user, BankDb db) =>
            db.Notifications.Where(x => x.Application.OwnerId == user.Id()).OrderByDescending(x => x.Id).Select(x => new { x.Id, x.Text, x.Created }).ToListAsync());
    }
}
