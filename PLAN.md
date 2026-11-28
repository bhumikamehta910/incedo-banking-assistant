# Incedo banking assessment — implementation plan

## Scope and decisions

### Verification record

Native Windows verification completed on 19 November 2026 using the real API and SQLite.

On 27 November 2026 the KYC integration suite passed with device-selected synthetic documents in all three formats. It accepted a 5 MiB PDF, rejected a valid PDF one byte larger, rejected MIME mismatches, malformed files and interactive PDF content, and verified owner and agent downloads plus denial for anonymous users and other customers. The frontend production build and the two-session customer-to-agent browser rehearsal also passed.

| Area | Observed outcome |
| --- | --- |
| Startup | Banking.exe served the persistent demo database. Integration tests started Banking.dll via dotnet in isolated databases. Both seeded accounts signed in through the Vite proxy at http://127.0.0.1:5173 and received their expected roles and three products. |
| Identity and persistence | Registration, credential validation, authorization, CSRF header checks, profile editing, logout and persistence after server restart passed. |
| Applications | PDF, JPG and PNG uploads passed. Invalid and oversized files, replacement after submission and access by another customer were rejected. Staff downloaded the supplied document. |
| Decisions | Integration tests exercised approval and rejection, reason validation, notifications and duplicate decision prevention. Edge verified the approved status and notification in the customer's session. |
| Support | The agent analyzed the ticket, edited a suggestion and sent it. The customer saw the exact edited message. Repeated analysis was deterministic and did not send a reply. |
| Assistant mode | The demo used Offline demo · Local rules. Gemini request and response handling, quota errors, timeouts and malformed responses passed controlled HTTP tests. A live Gemini call remains unverified. |
| Browser | The ten-step demo passed using two independent Edge sessions, the built React client, a real Windows API and a fresh SQLite database. The same test checked mobile width, profile editing and browser errors. |
| Handover | Persistent demo credentials are in the two ignored login files under api/App_Data. Browser and integration tests use separate temporary databases. Azure deployment was outside this local run. |

- [x] Read the repository instructions and inspect the workspace. The only existing project file was agents.md.
- [x] Resolve the AI provider choice. The assessment request explicitly selects Google Gemini for the assistant. Azure is the future hosting target. The personal budget is ₹0.
- [x] Record the milestones and demo acceptance criteria before implementation.

Use a single ASP.NET Core Web API organized by feature, a React/TypeScript client built with Vite and Tailwind CSS, and one SQLite database accessed through EF Core. Keep decisions with the human reviewer. Use synthetic identities and supplied dummy files throughout. Run locally and use npm.cmd for Windows npm commands.

## 1. Database and sign-in

- [x] Check the installed .NET and Node versions, select compatible dependencies and scaffold the API and client. Configure the Vite development proxy for same-origin API calls.
- [x] Create Identity users and roles plus BankingProducts, Applications, KYCDocuments, Notifications, SupportTickets and TicketMessages. Add an initial migration and repeatable seed step for three products and local customer and agent accounts. Keep local credentials and generated data out of Git.
- [x] Implement registration, login, logout and basic profile editing. Use Identity password hashing, HTTP-only authentication cookies, CSRF protection on state-changing requests and server-side validation. Public registration always creates a customer.
- [x] Verify fresh database setup, repeat startup, login for both roles, profile persistence and access denial for unauthenticated users and customers on agent routes.

## 2. Customer application and dummy KYC

- [x] Implement the customer portal with product cards for Savings Account, Credit Card and Personal Loan, a validated application form and an application detail page.
- [x] Save the application first so the customer can resume after an interrupted upload. Show Awaiting KYC until a valid upload moves it to Pending review.
- [x] Supply clearly marked synthetic PDF, JPG and PNG samples. Keep optional sample downloads and accept device-selected synthetic documents up to 5 MiB. Match declared type, extension and signature, then validate structure before storage.
- [x] Store files outside the public web root under server-generated names. Authorize every document download and every application read or change. Give the customer clear upload, retry and status feedback.
- [x] Verify a complete credit-card submission, an interrupted upload and retry, rejection of invalid or oversized files, and isolation between two customers.

## 3. Agent review and customer notifications

- [x] Build an agent dashboard listing applications and tickets. Add an application detail view with the associated dummy documents.
- [x] Allow an agent to approve or reject a pending application with a reason. Save the decision and customer notification together and guard against duplicate or conflicting reviews.
- [x] Show status, reason and notification in the customer portal. Verify both decision paths, staff-only access and persistence after restart.

## 4. Support tickets and Gemini assistant

- [x] Let customers create tickets and read their conversations. Let agents select a ticket, read its messages and send a reply. Enforce ticket ownership on the server.
- [x] Verify current free-tier model eligibility and regional availability in Google's official documentation at implementation time. Document the model and verification date. Configure the model and key on the backend and keep keys out of client bundles, logs and Git.
- [x] Send only the synthetic ticket conversation to Gemini. Validate the four returned fields: short summary, suggested reply, sentiment (Positive, Neutral or Negative), and recommended next action.
- [x] Use deterministic local analysis when the key is absent or the provider fails, times out, hits quota or returns unusable data. Display the source on every result.
- [x] Present the four fields in one agent panel. Let the agent copy the suggestion into an editable draft and explicitly send it. Analysis alone must never send a message or decide an application.
- [x] Verify fallback output, provider response handling with controlled test responses, draft editing and delivery. Record a live Gemini test separately if a free-tier key is available and billing is disabled.

## 5. Interface, tests and demo rehearsal

- [ ] Check responsive navigation, labelled forms, keyboard use, readable status badges, loading and empty states, validation messages and success feedback across both portals.
- [x] Run API integration tests against temporary SQLite databases for identity, roles, ownership, uploads, decisions, notifications, tickets and reviewed replies. Run assistant tests, the .NET build and tests, TypeScript checks and the production frontend build.
- [x] Rehearse the following flow using separate customer and agent browser sessions. Record actual results and fix failures before marking a step complete.

| Step | Demonstration | Expected evidence |
| --- | --- | --- |
| 1 | Register a synthetic customer and log in | Customer profile opens |
| 2 | Apply for a Credit Card | Application appears under the customer account |
| 3 | Upload the supplied dummy KYC | Upload succeeds and review becomes pending |
| 4 | Reopen the application | Pending status persists |
| 5 | Review the document as an agent and decide with a reason | Agent sees the saved decision |
| 6 | Return to the customer session | Status, reason and notification agree |
| 7 | Submit a support ticket | Same ticket appears in the agent queue |
| 8 | Analyze the ticket | Four fields appear with a visible provider or fallback label |
| 9 | Edit the suggested reply and send | Conversation records the edited message |
| 10 | Open the ticket as the customer | Customer sees the exact reply sent |

## 6. Handover and Azure preparation

- [x] Write a Windows README with exact setup, migration, seeding, run, build and test commands, local demo credential setup, sample file locations and the demo walkthrough. Use npm.cmd and preserve the existing PowerShell execution policy.
- [x] Explain the client, API, Identity, SQLite, private uploads and assistant call in a short architecture overview. Include optional Gemini configuration and instructions for a fully local fallback demo.
- [x] Document a possible single-instance Azure hosting setup, persistent database and file storage, HTTPS, secrets and cost checks. Provisioning, billing changes and deployment require separate user approval.
- [x] Report verified behavior, simulated features, test results, known limitations and any pending or blocked checks. Keep this checklist current as evidence becomes available.

## Security review completed 28 November 2026

- [x] Reviewed the ten hardening files, including the two new files. Existing Identity password hashing and lockout, role checks, owner-scoped queries, private KYC validation and storage, and agent review of assistant replies remain in place.
- [x] Verified the Release backend and frontend builds, API workflow, security tests and complete ten-step Edge workflow using synthetic data and the offline assistant. Coverage includes anonymous access, staff-only decisions, cross-customer application, ticket and document isolation, malformed and oversized uploads, CSRF rejection without a profile change, lockout, throttling, cookie flags, response headers and rendering reply markup as text. The browser run passed after the Vite proxy was corrected to preserve Host. The running demo had locked the Debug executable, so verification used Release. Live Gemini and production hosting were outside this run.
- [x] Reviewed Git status, staged paths, tracked paths and ignore rules. Local databases, generated login files, key rings and uploaded documents are excluded. The three tracked sample documents are synthetic test fixtures.

**Key storage.** Windows startup now configures current-user DPAPI for newly generated Data Protection keys. Read-only inspection of the local demo ring found one existing plaintext master key. Enabling DPAPI does not rewrite it. Keep this ring private to the development account. For production, initialize a separate encrypted ring under the service identity, restrict filesystem and backup access, and test recovery. For shared hosting, use a shared persistent ring with a managed key protector. If migrating an existing deployment, plan key rollover and session expiry before retiring old keys. Non-Windows hosting requires explicit key protection.

**Remaining deployment work.** Configure TLS, HSTS, trusted proxy handling and static-host security headers. The in-process rate limits reset on restart and apply per instance. SQLite, uploads, local demo login files and any retained synthetic test directories rely on OS access controls. Production use requires protected storage and backups, retention rules, malware scanning, staff MFA and security monitoring. KYC format validation alone cannot establish document safety.
## Azure deployment preparation

- [x] Build React and publish the Release API locally. Verify a single-origin package serves the page, assets and security headers, rejects anonymous profile access, and keeps the database outside the public directory.
- [x] Confirm WAL format on a freshly migrated test database. Azure F1's persistent network share is unsuitable for this SQLite configuration.
- [ ] Select a mentor-approved durable database/host within budget before provisioning. Azure runtime, HTTPS proxy behavior, session persistence and hosted Gemini access remain unverified.
