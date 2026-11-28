# Incedo Banking + AI Support Assistant

An internship assessment demo with two workspaces. A customer submits a synthetic banking application. A staff member reviews the sample document, records a decision, and uses a ticket assistant to prepare a reply. The customer sees both the decision and the reviewed reply.

## Run on Windows

Use two PowerShell windows. The local application requires the .NET 10 SDK and a Node.js version supported by Vite 7 (22.12 or newer in the 22 series, or a current supported newer version). Initial package restore requires internet access. Local operation after setup requires no cloud account or API key.

**Window 1 — API and database**

```powershell
Set-Location "$env:USERPROFILE\Desktop\incedo_project"
dotnet restore .\api\Banking.csproj
dotnet build .\api\Banking.csproj --no-restore
$env:ASPNETCORE_ENVIRONMENT = "Development"
$env:Gemini__Enabled = "false"
dotnet run --no-build --no-launch-profile --project .\api\Banking.csproj -- --urls http://127.0.0.1:5080
```

Startup applies the committed EF migration to SQLite and seeds three products, two roles and two local demo accounts. The data survives restarts in `api\App_Data`. Demo credentials are generated once per new Development database. Each login file contains the email on line one and its password on line two.

**Window 2 — frontend and demo credentials**

```powershell
Set-Location "$env:USERPROFILE\Desktop\incedo_project"
Get-Content .\api\App_Data\Customer-login.txt
Get-Content .\api\App_Data\Agent-login.txt
Set-Location .\client
npm.cmd ci
npm.cmd run dev
```

Open [the banking workspace](http://127.0.0.1:5173). Customer login is `customer@example.test` and agent login is `agent@example.test`. Use the corresponding generated password. You can also register a new customer. Use an InPrivate window for the agent so both sessions stay signed in. Ctrl+C stops each server.

## Assessment walkthrough

1. Choose **Create an account**, register using fictional details, and sign in. Open **Profile** to edit the display name or city.
2. On **Overview**, choose **Apply now** on Credit Card. Enter a purpose and save the application.
3. In **Applications**, choose a synthetic PDF, JPG/JPEG or PNG from your device and select **Upload document**. Optional samples are available on the form and under `api\Samples`. Use fictional documents only. The maximum file size is 5 MiB (5,242,880 bytes).
4. Confirm **Pending review**. Reload the portal to see the saved application.
5. In the agent window, open **Applications**, download the attached document, choose **Approved** or **Rejected**, enter a reason and save the decision.
6. In the customer window, choose **Refresh workspace**. Check **Applications** for status and **Notifications** for the decision reason.
7. Open **Support tickets**, choose **New ticket** and submit a subject and message. Try “Credit card update” and “I am worried about my application.”
8. In the agent window, refresh, open **Support tickets**, select the conversation and choose **Analyze ticket**. Read the summary, sentiment, next action and suggested response.
9. Choose **Use suggested response**, edit the draft, then **Send reply**. The customer only sees a message after the agent sends it.
10. Refresh the customer workspace and reopen the conversation to see the edited reply.

## How the pieces fit together

| Component | Responsibility |
| --- | --- |
| React, TypeScript, Vite and Tailwind | Customer and staff views, forms, display state and feedback. Vite proxies same-origin `/api` calls to ASP.NET. |
| `api/Program.cs` | Identity cookie sessions, sign-in, roles, registration, profile and common request validation. |
| `api/Data.cs` and EF migrations | Identity users, products, applications, KYC metadata, notifications, tickets and messages in SQLite. |
| `api/Banking.cs` | Server-enforced ownership, dummy file validation, private downloads, status changes and notifications. |
| `api/Tickets.cs` and `api/Assistant.cs` | Role-scoped conversations, agent replies, Gemini requests and deterministic fallback. |

The application starts at **Awaiting KYC**, moves to **Pending review** after a valid upload, and ends at **Approved** or **Rejected** after human review. A concurrency check guards the terminal decision. EF commits the decision and its notification together.

Identity hashes passwords. Sessions use HTTP-only, strict same-site cookies. POST requests require a custom header and the API grants no cross-origin browser access. Every customer query filters by the signed-in identity. Upload checks match extension, declared MIME type and file signature. SkiaSharp decodes static images with a 24-megapixel limit. PDFsharp checks readable pages and screens parsed objects for scripts, forms, embedded files and external actions. Use a flattened static copy if your synthetic PDF contains interactive features. These local format checks are not antivirus scanning. Uploaded bytes are stored under generated names outside the public web directory. Database, private files, demo login details and local data-protection keys are ignored by Git. Use a private Windows account and loopback for this demo.

## Assistant modes and ₹0 budget

**Offline demo · Local rules** works entirely locally. It summarizes the subject and a message excerpt, uses keywords for sentiment and selects a response and next step for the detected topic. Identical input yields identical output. Short or ambiguous messages can be misclassified.

**Live · Google Gemini** appears only after a successful provider call with all four validated fields. The backend sends the synthetic ticket subject and up to twelve messages. The agent must review and send any draft. Uploads and profile records stay out of the provider request.

On 19 November 2026, Google listed standard Gemini 3.1 Flash-Lite input and output on its free tier and listed India as a supported region. Eligibility and quota depend on the project. Use a project with billing disabled. Keeping the default offline setting guarantees zero provider calls. [Google pricing](https://ai.google.dev/gemini-api/docs/pricing#gemini-3.1-flash-lite) · [Supported regions](https://ai.google.dev/gemini-api/docs/available-regions)

To enable Gemini, use a key from a project marked Free tier with billing disabled in Google AI Studio. From the repository root, paste the key at the masked PowerShell prompt. This writes ASP.NET Core User Secrets outside the repository. The secret store relies on your Windows account permissions and is unencrypted. The key travels to the CLI through standard input.

```powershell
$geminiSecret = Read-Host "Free-tier Gemini API key" -AsSecureString
try {
    $geminiValue = [System.Net.NetworkCredential]::new('', $geminiSecret).Password.Trim()
    if ($geminiValue -cnotmatch '^[A-Za-z0-9._-]+$') {
        throw "Copy the full API key from Google AI Studio and try again."
    }
    @{
        'Gemini:ApiKey' = $geminiValue
        'Gemini:Enabled' = 'true'
        'Gemini:Model' = 'gemini-3.1-flash-lite'
    } | ConvertTo-Json -Compress | dotnet user-secrets set --project .\api\Banking.csproj
    if ($LASTEXITCODE -ne 0) { throw "Could not save User Secrets" }
} finally {
    $geminiSecret.Dispose()
    Remove-Variable geminiValue,geminiSecret -ErrorAction SilentlyContinue
}
```

Stop the old API and restart in Development. Clear any previous shell overrides so the API reads these settings from User Secrets.

```powershell
Remove-Item Env:Gemini__ApiKey,Env:Gemini__Enabled,Env:Gemini__Model -ErrorAction SilentlyContinue
$env:ASPNETCORE_ENVIRONMENT = "Development"
dotnet run --no-build --no-launch-profile --project .\api\Banking.csproj -- --urls http://127.0.0.1:5080
```

Missing keys, timeouts, quota limits and invalid responses use the labelled local mode. To test one live request, analyze a synthetic support ticket as an agent. Verify the Google Gemini source label, summary, reply draft, sentiment and next action. To switch back to offline mode, stop the API, run `dotnet user-secrets set "Gemini:Enabled" "false" --project .\api\Banking.csproj` and restart.

## Run the automated checks

Run from the project root. The integration checks start their own API processes and fresh temporary SQLite databases. The browser check uses installed Microsoft Edge, separate customer and agent sessions and the production frontend bundle. Keep test ports 5091, 5092 and 5192 available.

```powershell
dotnet build .\api\Banking.csproj
dotnet run --project .\tests\AssistantChecks
Set-Location .\client
npm.cmd ci
npm.cmd run build
node .\tests\flow.mjs
node .\tests\security.mjs
node .\tests\browser.mjs
```

The staged API runner accepts arguments 1 through 4 for identity, applications, review and support respectively. The full run checks bad credentials, CSRF headers, roles, owner isolation, file contents and sizes, both decisions, duplicate review, editable replies and persistence after restart. The security runner uses port 5093 and checks auth, request limits, CSRF rejection, headers and the production cookie flag. The assistant checks use controlled HTTP responses. If another process is using the Debug executable, build with `dotnet build tests/AssistantChecks -c Release` from the project root and set `$env:BANKING_TEST_CONFIGURATION = "Release"` in the test shell before running the Node tests. See PLAN.md for observed results.

## Azure preparation

### Security configuration

The local HTTP demo binds to loopback. Identity hashes passwords with its salted PBKDF2 hasher, locks an account after five failed attempts, and issues HTTP-only, SameSite=Strict session cookies. Outside Development the cookie also requires HTTPS. Every state-changing API request requires the custom banking header. When browsers send Origin or Fetch Metadata, the API checks that the write came from the same origin. Keep the client and API on one origin.

| Operation | In-process fixed-window limit |
| --- | --- |
| Login | 10 requests per minute per connection IP |
| Registration | 5 requests per 10 minutes per connection IP |
| Profile edits, applications, decisions, ticket creation and replies | 60 combined writes per minute per signed-in account |
| KYC uploads | 30 per minute per signed-in account |
| Assistant analysis | 10 per minute per agent |

Rate-limited requests return HTTP 429 and a retry interval. Local limits reset when the process restarts. The API sends no-store, nosniff, no-referrer and framing restrictions. Vite development and preview send browser security headers. The built frontend needs the same headers configured on its static host, including the preview Content-Security-Policy in `client/vite.config.ts`. New Windows Data Protection keys use current-user DPAPI. Existing plaintext keys require a separate, backed-up rotation plan. SQLite, uploaded files and generated development login files depend on operating-system file permissions.

Before an internet deployment, terminate TLS, redirect HTTP and set HSTS at the HTTPS entry point. Preserve the public Host and configure forwarded scheme and client IP only for explicitly trusted proxies. Otherwise same-origin checks may reject requests or multiple clients may share a rate bucket. Protect key storage and backups, restrict staff provisioning, add MFA and security monitoring, define retention and deletion, and scan uploaded documents in isolation. Format validation is not a malware scanner. Use a fresh production database without demo accounts. Hosting security has not been tested by the local suite.

A future single-instance Azure App Service can host the ASP.NET application behind HTTPS. Build the client with `npm.cmd run build`, publish the API with `dotnet publish .\api -c Release` and serve the built client on the same origin with `/api` routed to ASP.NET. The local layout currently uses Vite for this routing. Before hosting, configure production static file hosting or a reverse proxy, TLS/forwarded headers, HTTPS-only cookies and a deliberately provisioned staff identity. Development seed accounts are disabled in Production.

Point `Banking__DataDir` at private persistent storage that supports SQLite locking. Store the database, uploads and data-protection keys there, restrict access and test backup and restart recovery. App Service storage semantics vary by platform. Validate the filesystem on the chosen plan before using SQLite there. Configure Gemini credentials as server-side application settings or a secret reference. Review the selected plan, storage costs and free allowances before approving any deployment. [Azure App Service storage documentation](https://learn.microsoft.com/en-us/azure/app-service/configure-custom-container#use-persistent-shared-storage)

## Demo boundaries

### Verification on this laptop

The API and assistant-check projects compiled with zero warnings and errors. TypeScript and the Vite production build passed. NuGet and npm reported zero known vulnerable packages when audited on 19 November 2026. An Edge test using isolated HTTP fixtures verified customer navigation, the application form, mobile layout and editable agent suggestions. To repeat that UI-only check, run `node tests/ui.mjs` from `client` after building.

The native Windows demo passed on 19 November 2026. Banking.exe ran the persistent API. The integration tests launched Banking.dll through dotnet and verified both decision paths, upload restrictions, customer isolation and restart persistence. The browser test used two independent Edge sessions with a real API and a fresh SQLite database. It completed registration through delivery of the edited agent reply. Both persistent demo logins also succeeded through the frontend proxy.

The run used the offline assistant. Gemini response parsing and error handling passed controlled HTTP tests. Live Gemini and Azure hosting remain unverified.

All banking records and documents are synthetic. Product applications, staff decisions, notifications, tickets and replies use real local persistence. This assessment has no transaction processing, real identity verification, email delivery or automated underwriting. Notifications and conversations update on refresh. The local seed login files are for the demonstrator. Hosted security, live Gemini account access and Azure deployment require separate validation.

