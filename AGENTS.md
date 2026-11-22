# Virtual Caseworker agent instructions

<!-- postman-cli:installation:start -->
Postman CLI is installed on this device and may be used for API engineering work.
<!-- postman-cli:installation:end -->

Before changing code, read [Team Governance](governance/TEAM_GOVERNANCE.md), the current PRD, the Research and Decision Log, the first-version Development Guide specification, the Development Profile specification, the Day 4 spike, the Day 5 floor tests, and the role brief supplied by the team launcher. In the canonical project directory, the source documents live in `../outputs/`. In an isolated worktree, use the timestamped copies named in the run prompt. If a required document is missing or conflicts with another, report that to the senior engineer before implementing the affected work.

Follow relevant installed skills for the actual task. Read their `SKILL.md` instructions before work that invokes them; for example, consult Vercel guidance for deployment, Neon guidance for database work, and the appropriate authentication guidance for Clerk. Check current official product documentation for Prisma, Clerk, Neon, and Vercel integration details. User instructions outrank repository guidance and skills.

Before an agent run, inspect the context manifest and the explicit run goal with its PRD references. Read only task-relevant sections of large supporting documents after inspecting their headings; keep unrelated transcript, prompt log, test artifacts, and secrets out of context. State the task, applicable rules, and remaining context capacity in the handoff. The goal is a connected, tested app that can be deployed after its release gates, not isolated code that merely compiles.

Do not alter, delete, skip, or weaken an existing test to make work pass. Add new tests for new behavior when needed. Before an approval, run the compile and test gate, open the page in a browser, save desktop and phone screenshots, and inspect layering, overflow, focus, error feedback, and network/console failures. Record what passed and what remains unbuilt.

Specialist agents must stay within the file paths assigned by the launcher, use fictional test data, and report changes, checks, and unresolved risks. Do not deploy, push, merge, run production migrations, collect real participant data, or expose secrets from a specialist worktree. Independent QA checks each role before merge and the whole app afterward. The senior engineer integrates QA-cleared branches in a separate worktree; the launcher does not merge them into `main` or deploy.

Testing is required at every phase: understand the relevant PRD and Day 5 cases; build with focused edge-case checks; run lint, type/build, and applicable unit, browser, service, and storage checks; merge only QA-cleared work; then rerun the complete checks against the integrated app. Test authorization boundaries, invalid and unclear inputs, failed saves and reads, plan versioning, and mobile interaction where relevant. Every specialist and QA report must state the command, result, evidence, edge cases checked, and any blocked or untested case. A skipped, blocked, unimplemented, or failed in-scope case is not a pass. No agent may declare a section or the first version done until independent QA confirms the relevant behavior and the whole system against the PRD with fictional data. See [Team Governance](governance/TEAM_GOVERNANCE.md) and the [Day 5 test matrix](../outputs/Day5_Virtual_Caseworker_Floor_Test_List.md).

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
