# Secure Banking Application with AI-Powered Customer Support

A customer applying for a credit card can submit a document, track the review and ask about the decision in one place. A banking agent reviews the application and can use Google Gemini to draft a support reply. The agent makes the decision and controls the message the customer receives.

## Key features

| Workspace | What it supports |
| --- | --- |
| **Customer portal** | Register, sign in, edit a profile, and apply for a Savings Account, Credit Card or Personal Loan. Upload a synthetic KYC document, track progress, read decision notifications and open support tickets. |
| **Banking agent dashboard** | Review applications and documents, approve or reject with a reason, and respond to customer tickets. |
| **AI-powered support** | Analyze a selected conversation for a summary, suggested reply, sentiment and next action. Agents can edit a suggestion before sending it. |
| **Security** | Role-based access, customer-specific records, private document downloads, protected cookie sessions and rate limits on sensitive operations. |

## Screenshots

**Live · Google Gemini** — An agent analyzes a synthetic credit card support ticket and opens Gemini’s suggested reply for editing. The panel shows the ticket summary, customer sentiment and recommended next action alongside the draft.

![Banking agent workspace showing Live · Google Gemini analysis and an editable response to a credit card support ticket](docs/screenshots/gemini-live.webp)

**Customer overview** — A customer can see their pending credit card application alongside the available banking products.

![Customer overview showing the banking products and a credit card application pending review](docs/screenshots/customer-overview.webp)

<details>
<summary>View the agent’s application review and support assistant</summary>

**Application review** — The agent can download the submitted document and record a decision with a reason.

![Agent reviewing a synthetic credit card application with an approval reason entered](docs/screenshots/application-review.webp)

**Support assistant** — This example uses the labelled offline mode. The agent can review the summary, sentiment and next action, then edit the suggested reply before sending it.

![Support ticket with offline analysis and an editable reply for the agent](docs/screenshots/support-assistant.webp)

</details>

## Tech stack

| Layer | Technologies |
| --- | --- |
| Frontend | React, TypeScript, Vite, Tailwind CSS |
| Backend and identity | C#, ASP.NET Core Web API, ASP.NET Core Identity |
| Persistence and documents | Entity Framework Core, SQLite, PDFsharp and SkiaSharp |
| Assistant and testing | Google Gemini REST API, .NET HTTP fixtures, Node.js integration tests, Playwright with Microsoft Edge |

## System architecture

One ASP.NET Core API serves both workspaces. SQLite stores application records, decisions, document metadata and conversations. Uploaded files stay in private storage. Only the backend calls Gemini.

```mermaid
flowchart LR
    UI["React customer and agent portal"] -->|"Same-origin /api via Vite"| API["ASP.NET Core API"]
    API -->|"EF Core"| DB[(SQLite)]
    API -->|"Authorized upload and download"| Files["Private KYC files"]
    API -->|"Optional ticket analysis"| Gemini["Google Gemini"]
    API -->|"Offline analysis"| Rules["Local rules"]
```

## How it works

1. A customer registers, signs in and applies for a product. The application starts at **Awaiting KYC**.
2. Uploading a valid synthetic document moves it to **Pending review**. Sample files are available in the upload form and in [api/Samples](api/Samples).
3. An agent reviews the document and records **Approved** or **Rejected** with a reason. The API saves the decision and the in-app notification together.
4. The customer refreshes the workspace, reads the decision and opens a support ticket.
5. The agent analyzes the ticket, edits the suggested reply and sends it. The customer refreshes the conversation to read the reviewed message.

## Getting started

Use the **.NET 10 SDK** and **Node.js 22.12+** on Windows. Start two PowerShell terminals in the repository root. The local demo works offline after dependencies are installed.

**Terminal 1 — backend**

```powershell
$env:ASPNETCORE_ENVIRONMENT = "Development"
dotnet run --project .\api\Banking.csproj --no-launch-profile -- --urls http://127.0.0.1:5080
```

**Terminal 2 — frontend**

```powershell
cd client
npm.cmd ci
npm.cmd run dev
```

Open the [customer and agent portal](http://127.0.0.1:5173). On first startup, the API migrates the database and seeds products and demo accounts. Register a customer or use the locally generated login details in `api/App_Data/Customer-login.txt` and `api/App_Data/Agent-login.txt`. Use a private browser window for the agent to keep both sessions open.

## AI integration

When an agent selects **Analyze ticket**, the backend sends the subject and up to twelve recent messages to the configured Gemini model (default `gemini-3.1-flash-lite`). It validates four fields before displaying the **Google Gemini** label: a short summary, a draft response, customer sentiment (Positive, Neutral or Negative) and a recommended next action. KYC files and profile records stay local.

**Offline Demo** uses deterministic rules when Gemini is disabled or unavailable, or its response fails validation. Agents can review and edit drafts in either mode.

<details>
<summary>Enable Gemini locally with ASP.NET Core User Secrets</summary>

Use a billing-disabled Google AI Studio project and synthetic ticket text. From the repository root, enter the key at the masked prompt. User Secrets stores it outside the repository under your Windows account. The browser never receives it.

```powershell
$key = Read-Host "Gemini API key" -AsSecureString
try {
    $value = [Net.NetworkCredential]::new('', $key).Password.Trim()
    if ($value -cnotmatch '^[A-Za-z0-9._-]+$') { throw "Copy the full key from AI Studio." }
    @{ 'Gemini:ApiKey' = $value; 'Gemini:Enabled' = 'true' } |
        ConvertTo-Json -Compress | dotnet user-secrets set --project .\api\Banking.csproj
} finally {
    $key.Dispose()
    Remove-Variable key,value -ErrorAction SilentlyContinue
}
```

Restart the Development API in a fresh terminal. To select offline mode explicitly, set `$env:Gemini__Enabled = "false"` in the backend terminal before startup.

</details>

## Security highlights

- **Identity and isolation.** Identity hashes passwords and locks accounts after repeated failed attempts. Server-side role checks protect agent operations. Customer queries and downloads use the signed-in customer's identity.
- **Private KYC handling.** The API accepts one PDF, JPEG or PNG up to 5 MiB per application. It checks the extension, MIME type, signature and file structure, then stores accepted files outside the web root under generated names. Only the owner or an authorized agent can download them.
- **Browser protections.** Sessions use HTTP-only, SameSite=Strict cookies and require Secure cookies outside Development. Writes require a custom header and pass origin and fetch-metadata checks when supplied. Security headers restrict framing and content execution.
- **Abuse controls.** Login and registration have per-IP limits. Uploads, ticket analysis and other sensitive writes have per-account limits.

## Testing

| Suite | Coverage |
| --- | --- |
| API and security | Temporary SQLite databases exercise ownership, roles, CSRF rejection, lockout, rate limits, malformed uploads, both decision paths and persistence after restart. |
| Browser workflow | Two independent Edge sessions complete the customer-to-agent journey through delivery of an edited reply. |
| Assistant contract | Controlled HTTP responses exercise Gemini request construction, structured output, quota errors, timeouts and fallback. |

The full two-session banking workflow passed using offline analysis. The Gemini response and fallback tests passed with HTTP fixtures. A separate live test returned all four analysis fields for a synthetic ticket and displayed **Live · Google Gemini** in the agent workspace, as shown above.

To repeat the checks, install Microsoft Edge and run from the repository root after frontend setup:

```powershell
dotnet run --project .\tests\AssistantChecks
cd client
npm.cmd run build
node tests/flow.mjs
node tests/security.mjs
node tests/browser.mjs
```

## Project limitations

This is a local demonstration using synthetic banking data. Application decisions are human reviews of demo submissions. Document checks validate file format and structure; identity verification and malware scanning are outside scope. The project does not process transactions or include a production cloud deployment. Production use would require deployment-specific HTTPS, managed secrets, protected storage and backups, and operational monitoring.
