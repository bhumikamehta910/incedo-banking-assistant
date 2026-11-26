# Incedo Banking Project — Agent Instructions

## Mission
Build a fully functional, secure, professional banking application and AI support assistant for the Incedo pre-joining assessment.

Prioritize a complete, working, demonstrable product over unnecessary complexity.

## Technology Stack
- Frontend: React, TypeScript, Vite, Tailwind CSS
- Backend: ASP.NET Core Web API, C#
- Database: SQLite with Entity Framework Core
- Authentication: ASP.NET Core Identity
- AI: Configurable Azure OpenAI integration with clearly labelled local demo fallback
- Cloud: Azure-ready architecture
- Architecture: Modular monolith

## Engineering Rules
1. Write real, executable functionality, not static mockups or placeholder APIs.
2. Keep frontend, backend, and database integrated.
3. Use reusable components and maintain clean project structure.
4. Implement secure authentication, authorization and input validation.
5. Use synthetic data only; never store real KYC documents.
6. Never hardcode secrets or API keys.
7. Add error handling, loading states and useful user feedback.
8. Prefer simple, reliable solutions over complex architecture.
9. Preserve previously working functionality when making changes.
10. Never silently skip required features.

## AI Requirements
- Ticket summarization
- Suggested reply generation
- Sentiment analysis
- Next-best-action recommendations
- AI suggestions require agent review.
- Clearly distinguish deterministic demo outputs from real LLM responses.

## Development Workflow
1. Read the project requirements and existing code.
2. Maintain a task checklist in PLAN.md.
3. Implement features in small, testable milestones.
4. After changes, run appropriate builds and tests.
5. Investigate and fix discovered errors.
6. Do not claim tests passed unless they actually ran.
7. Update README.md with setup and execution instructions.
8. Report completed, pending, blocked and unverified work.

## Required End-to-End Demo
Customer registers -> logs in -> applies for banking product -> uploads dummy KYC -> tracks status -> reviewer approves/rejects -> customer receives notification -> customer creates ticket -> agent uses AI assistant -> agent sends reviewed reply.

## Final Delivery
- Runnable source code
- Seeded demo database and test accounts
- Installation and run instructions
- Architecture explanation
- Working demo checklist
- Automated tests for essential functionality
- Known limitations clearly documented

## Important
Optimize for local execution first. Cloud services are optional during local development, but the architecture should support future deployment. Never substitute a fake cloud or AI integration for a real one without clearly identifying it.