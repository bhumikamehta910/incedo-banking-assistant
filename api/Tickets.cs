using System.Security.Claims;
using Microsoft.EntityFrameworkCore;

public record NewTicket(string? Subject, string? Text);
public record Reply(string? Text);
public static class Tickets
{
    public static void Map(RouteGroupBuilder routes)
    {
        routes.MapGet("/tickets", (ClaimsPrincipal user, BankDb db) =>
            db.SupportTickets.Where(t => user.IsInRole("Agent") || t.OwnerId == user.Id()).OrderByDescending(t=>t.Id)
                .Select(t => new { t.Id,t.Subject,t.Created,customer=t.Owner.DisplayName,messages=t.Messages.OrderBy(m=>m.Id).Select(m=>new { m.Id,m.FromAgent,m.Text,m.Created }) }).ToListAsync());
        routes.MapPost("/tickets", async (NewTicket input, ClaimsPrincipal user, BankDb db) => {
            if (!Rules.Text(input.Subject,3,120) || !Rules.Text(input.Text,5,3000)) return Rules.Bad("Use a subject of 3–120 characters and a message of 5–3000 characters.");
            var ticket = new SupportTicket { Subject = input.Subject!.Trim(), OwnerId = user.Id(), Messages = [new TicketMessage { Text = input.Text!.Trim() }] };
            db.SupportTickets.Add(ticket);
            await db.SaveChangesAsync();
            return Results.Ok(new { ticket.Id });
        }).RequireAuthorization(p=>p.RequireRole("Customer")).RequireRateLimiting("writes");
        var agent = routes.MapGroup("/tickets/{id:int}").RequireAuthorization(p=>p.RequireRole("Agent"));
        agent.MapPost("/analysis", async (int id, BankDb db, Assistant assistant, CancellationToken cancellation) => {
            var ticket = await db.SupportTickets.AsNoTracking().Include(t=>t.Messages).SingleOrDefaultAsync(t=>t.Id==id);
            return ticket == null ? Results.NotFound() : Results.Ok(await assistant.Analyze(ticket,cancellation));
        }).RequireRateLimiting("analysis");
        agent.MapPost("/reply", async (int id, Reply input, BankDb db) => {
            if (!Rules.Text(input.Text,1,3000)) return Rules.Bad("Enter a reply of up to 3000 characters.");
            if (!await db.SupportTickets.AnyAsync(t=>t.Id==id)) return Results.NotFound();
            db.TicketMessages.Add(new TicketMessage { SupportTicketId=id,FromAgent=true,Text=input.Text!.Trim() });
            await db.SaveChangesAsync();
            return Results.NoContent();
        }).RequireRateLimiting("writes");
    }
}
