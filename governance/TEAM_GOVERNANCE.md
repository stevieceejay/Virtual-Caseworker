# Virtual Caseworker team governance

**Purpose:** Rules for a senior engineer coordinating separate frontend, backend, database analysis, and independent QA work on the approved capstone floor and first-version PRD scope.

## Documents that control the work

1. The product owner's latest PRD defines scope, the locked demo floor, and acceptance conditions.
2. The Research and Decision Log distinguishes approved rules, proposals, and participant research. Its T01-T22 cases are specifications, not passed tests.
3. The first-version Development Guide specification fixes the approved categories, starter topics, and general platform links.
4. The Development Profile specification fixes approved labels for self-reported skills and progress and their separation from verified achievements.
5. The Day 4 document spike and Day 5 floor test list provide fictional examples and expected answers.
6. The senior engineer's run brief assigns a bounded task and an interface contract to each specialist.

Read all governing documents before implementation. If they disagree, stop the affected work and report the conflict. Preserve the approved rule that recorded program requirements come from uploaded documents, unclear text stays unclear, and participants review extractions before they affect a plan. Neither an AI extraction nor a legible document proves official acceptance of a program.

The product owner reports instructor approval to continue with a new document-reading safeguard. Use fictional example documents and expected-reading sheets when developing extraction. Preserve the original, exact source passages, and uncertainty; never turn an AI guess or template match into a confirmed reading. After reviewed examples exist, a clear reading of a familiar type can proceed to participant review. Unclear, unfamiliar, or materially conflicting readings require a recorded human accuracy review before their extracted requirements support a requirement-specific approved plan. Agents must not treat AI confidence alone as proof of familiarity, or label a human reading check as issuer authentication or official acceptance. Treat a required but missing review as Blocked in reports. The first fictional reviewer group is the owner and individually named PTK staff; actual account IDs and full routing criteria remain open. Do not ingest real participant documents in the current fictional-data environment.

For Los Angeles source checks, use only curated official court, county probation, and CDCR directory links. Record which directory was checked, when, the claimed source, and whether the public listing matched, differed, or could not answer. A directory match never authenticates an individual record, signer, condition, or outside acceptance. Keep record-specific issuer confirmation as a separate future workflow with authorization and youth safeguards. Tests must include a matching office on a fabricated notice, an older or temporary judicial assignment, juvenile confidentiality, reviewer consent and revocation, failed saves, dispute or Trash clearing, and mobile layout. Never silently upgrade a directory result to a verification badge.

Source details suggested from an upload are untrusted reading hints. Display their exact document lines and let the reviewer choose or leave fields blank. Do not infer an author, official, date, or individual condition from a loose text match, email sender, public roster, or familiar layout. Keep multiple conflicting labeled lines distinct and route uncertainty to review. A suggested value cannot save itself or become a verification result.

## Goal and context preflight

- The overall outcome is one connected app that follows the PRD, is verified across browser, API, and storage, and is eventually deployed after its release gates pass. Each team run must name one explicit, bounded goal and the PRD sections or acceptance IDs it advances. The default demo floor is a starting point, not the whole product.
- Before any agent run, inspect the context manifest: required files, purpose, size, version/hash, and relevance to the assigned slice. Keep governance and the PRD overview available to every agent; load detailed decision-log and specification sections only when relevant. Do not paste whole transcripts, prompt logs, old test output, temporary files, secrets, or unrelated research into an agent prompt. A path to an indexed source is preferable to repeating its full contents.
- Agents must state their task, relevant PRD rules, assumptions, and context remaining before changing code. When context is crowded, stop at a documented handoff with files changed, tests run, and open questions; resume from that handoff rather than dropping rules. A reported document acknowledgement means its relevant content was actually inspected.
- The launcher must reject a run with no explicit goal or PRD reference. Its `-CheckOnly` mode reports context size and exclusions without starting agents. The run manifest is the shared source of truth for the goal and document hashes.

## Role boundaries

| Role | May change in its isolated worktree | Must report |
|---|---|---|
| Frontend developer | `app/page.tsx`, `app/layout.tsx`, `app/journey.tsx`, `app/intake.tsx`, `app/goal-chooser.tsx`, `app/welcome.tsx`, `app/globals.css`, `public/`, `tests/frontend/` | Screens and interactions, accessibility and mobile edge checks, assumptions about API responses. |
| Backend developer | `app/api/`, `lib/journey.ts`, `lib/route.ts`, `lib/origin.ts`, `lib/error.ts`, `proxy.ts`, `tests/backend/` | Routes and validation, access boundaries, failure cases, source and plan edge checks, API contract changes. |
| Database analyst | `prisma/`, `lib/db.ts`, `db/`, `tests/database/` | Proposed schema and migrations, data provenance, isolation and retention edge checks. Do not run a migration against a real participant database. |
| Independent QA agent | Reviews each specialist worktree before merge and the combined app after merge. It does not change product code. | Tests actually run, pass/fail evidence, governance deviations, missing PRD coverage, and instructions for fixes. |
| Senior engineer | Assigns tasks, integrates QA-cleared branches in a separate worktree, fixes shared interfaces there, and reviews the final evidence. | Coverage against the PRD, conflicts, evidence of checks, governance issues, and the integration decision. |

Shared application files such as `package.json`, `next.config.ts`, and `tsconfig.json` are reserved for senior integration after specialist and QA review. `AGENTS.md` and this governance file are protected from all generated code changes during a run. A specialist may recommend a shared-file change in their report.

## Required test loop and evidence

1. **Understand:** Map the assigned work to PRD requirements and Day 5 cases. Identify a normal path, invalid input, uncertainty, access, save/read failure, and state-change cases where relevant. Mark unbuilt or untestable behavior **Blocked** with a reason.
2. **Build:** Add meaningful checks within the role's assigned test directory. Use fictional records and the isolated development environment. Never turn an expected result into a claimed pass without running it.
3. **Test before merge:** Run focused checks plus applicable `npm run lint`, `npm run test:unit`, `npm run build`, `npm run test:browser`, and `npm run test:journey`. Record exact commands and outcomes. Independent QA inspects the code and evidence; any in-scope failure or missing relevant edge case blocks merge.
4. **Merge in isolation:** The senior combines only QA-cleared work and resolves shared interfaces. No merge into `main` or deployment follows automatically.
5. **Test after merge:** Run `npm test` and a signed-in browser journey with fictional data when authentication is involved. QA rechecks every in-scope PRD row, including edge cases and cross-component behavior. Skips, blocked tests, missing credentials, unimplemented features, and unverified backup behavior remain gaps, never passes.

Before approval, open the relevant page in a browser at desktop and phone widths, save screenshots, inspect console and failed requests, and check for clipped fields, horizontal overflow, overlapping layers, obscured actions, and readable focus/feedback states. A compile or unit pass alone is insufficient visual evidence. The local verification script compiles and runs the unchanged baseline tests, then captures an intake view with fictional mocked responses; screenshots are review evidence, not proof of complete business behavior.

Existing tests are immutable during a run: never edit, delete, skip, or weaken them to obtain a pass. Add new tests for new behavior in an assigned test path when needed, and let the build/verification script compare hashes of baseline test files before and after. A proposed change to an existing test requires a separate product-owner decision before any run. Record normal, edge, integration, and visual results separately.

Each specialist and QA report must list **Passed, Failed, Blocked, or Not run** for its checks, with the command or observation, expected result, actual result, and fix or next action. The senior must not mark a section done until its relevant checks pass in the integrated app and the whole first-version PRD passes independent QA. Keep the [Day 5 test matrix](../../outputs/Day5_Virtual_Caseworker_Floor_Test_List.md) current as implementation expands.

## Skills and external documentation

Use task-relevant installed skills. Read the skill instructions before acting on their topic. For evolving APIs and packages, verify behavior against current official documentation. Record the documentation or skill relied on in the specialist report. Do not treat a skill, an external page, or model output as permission to override the user's approved product decisions.

## Data and operations

- Use fictional names, notices, and accounts for demos and tests. Jenny's account is research context, not test data.
- Keep account isolation, source links, explicit participant confirmation, truthful save status, and plan versioning visible in design and review.
- Never put credentials or participant data in commits, logs, reports, or prompts. Keep `.env*` local and ignored.
- Specialists do not deploy, push, merge, change Vercel settings, connect a live database, or send messages to external people. The senior integrates only QA-cleared work in a separate branch; the launcher never merges into `main` or deploys.
- Before merge, QA checks each section's behavior and governance report. After merge, QA checks the complete integrated app against every **in-scope first-version PRD requirement**. Later-roadmap features are not silently treated as current requirements.
- A section is not “done” because its specialist wrote code or a report. It is done only when its relevant checks pass in the integrated app and whole-app PRD checks pass. Missing tests or unverified claims count as incomplete.
- The launcher leaves each worktree in place for inspection. A passing script guard means only that changed paths stayed within the declared role boundary; independent QA and the senior still review behavior and evidence.
- No additional MCP connection is required for local build, Playwright screenshots, Postman CLI, or the existing Neon/Vercel CLI workflows. Reassess an integration only when a named PRD capability needs a tool that the current CLI/API cannot provide. Connect only the minimum service and permissions, and keep real participant records out of agent context.
- Deployment is the intended outcome after integrated QA and the separate storage, retention, authentication, and fictional-data release checks. A specialist run does not deploy. The senior records a release verdict and uses the approved deployment workflow only when those gates and the product owner's current deployment direction are satisfied.
