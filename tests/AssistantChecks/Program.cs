using System.Net;
using System.Text.Json;
using Microsoft.Extensions.Configuration;

var settings = new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string,string?> {
    ["Gemini:Enabled"]="true", ["Gemini:ApiKey"]="fixture-only"
}).Build();
var ticket = new SupportTicket { OwnerId="synthetic",Subject="Status",Messages=[new TicketMessage {Text="Thanks for the update."}] };
var fields = JsonSerializer.Serialize(new { summary="Customer requests an update.",reply="I will check the status.",sentiment="Positive",action="Review application." });
string Envelope(string content) => JsonSerializer.Serialize(new {candidates=new[]{new {content=new {parts=new[]{new {text=content}}}}}});
foreach (var (code,body,source) in new[] {
    (200,Envelope(fields),"Google Gemini"), (429,"","Local rules"), (200,"{}","Local rules"),
    (200,Envelope("{}"),"Local rules"), (200,Envelope(fields.Replace("Positive","Other")),"Local rules"),
    (200,"{\"candidates\":[]}","Local rules"), (200,"invalid","Local rules"), (408,"","Local rules")
})
{
    using var client = new HttpClient(new Fixture(code,body));
    var analysis = await new Assistant(client,settings).Analyze(ticket,CancellationToken.None);
    if (analysis.Source != source || analysis.Sentiment != "Positive") throw new Exception("Unexpected provider result");
}
Console.WriteLine("PASS Gemini request, valid structured result, quota, timeout, invalid sentiment and malformed responses (HTTP fixtures).");
class Fixture(int code,string body) : HttpMessageHandler
{
    protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request,CancellationToken token)
    {
        if(request.RequestUri?.Host != "generativelanguage.googleapis.com" || !request.Headers.Contains("x-goog-api-key")) throw new Exception("Invalid request");
        var prompt=await request.Content!.ReadAsStringAsync(token);
        if(!prompt.Contains("responseSchema") || prompt.Contains("fixture-only") || prompt.Contains("OwnerId")) throw new Exception("Invalid prompt");
        if(code==408) throw new TaskCanceledException("Simulated timeout");
        return new HttpResponseMessage((HttpStatusCode)code) { Content=new StringContent(body) };
    }
}
