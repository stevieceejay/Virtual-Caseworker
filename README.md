# Virtual Caseworker capstone

The local app is a partial Next.js demo on Node.js. It has Clerk development sign-in screens and a fictional-data journey for a goal, private email upload, source passage review, and plan approval. Local fictional checks also cover intake save/resume, extraction correction, document Trash/restore transitions, retry handling, and simulated failure responses. The public Production deployment is still the older placeholder.

## Run locally

From this folder, run `npm run dev`, then open `http://localhost:3000`. Use fictional files only. Local `.env.local` contains development Clerk, Neon, and Blob settings and is ignored by Git. API routes are disabled unless the database host matches the configured fictional-data branch. That branch expires November 26, 2026.

The product owner chose Node.js, Clerk, Neon, Prisma, Vercel, and Vercel Private Blob. The product-owner-approved demo floor and requirements are in [the PRD](../outputs/Virtual_Caseworker_PRD_Draft.md). The public deployment still has no participant workflow. The [latest test coverage](../outputs/Virtual_Caseworker_Test_Coverage_2026-11-19.md) records the newer local checks and remaining gaps; a repeatable authenticated two-account browser suite and full first-version acceptance remain open. A separate CRM is not part of this first-version scope.

On November 19, 2026, a Prisma 7 schema and migration were applied to an isolated, schema-only Neon branch named `vc-fictional-dev-20261119`. A private Vercel Blob store named `virtual-caseworker-documents-test` is connected to **Development only**. Production remains connected to the original Neon main branch. Clerk Production is not configured.

Run `npx prisma validate` and `npx prisma generate` after changing the schema. `npm run test:storage` checks fictional direct storage. `npm run test:journey` checks the local journey functions and cross-account isolation with synthetic account IDs. These checks remove their data afterward. They do not prove PDF/DOCX extraction, scheduled 30-day purge, backup expiry, or restored-backup safety. Do not use real participant data until the [storage and deletion gate](../outputs/Virtual_Caseworker_Storage_and_Deletion_Check_2026-11-18.md) passes.

Testing includes `npm run lint`, `npm run test:unit`, and `npm run test:browser` (desktop and mobile Edge). `npm test` runs those checks, the build, and the isolated fictional journey in sequence. The browser suite covers signed-out behavior, mocked failure responses, and fictional intake/document transitions; one signed-in fictional floor journey was run manually. A repeatable authenticated two-account browser suite, actual service outages, PDF/DOCX extraction, full Guide/Profile and download behavior, scheduled purge, and backup restore proof remain open. Run the journey only with the isolated branch and private Development store; missing or incorrect test credentials must fail the gate rather than be treated as a pass. The [Day 5 matrix](../outputs/Day5_Virtual_Caseworker_Floor_Test_List.md) tracks passed and open edge cases.

For a repeatable pre-approval gate, run `pwsh -NoProfile -File scripts/Verify-App.ps1`. It checks existing test hashes before and after, then runs lint, unit checks, the production build, desktop and phone screenshots and layout checks, browser integration checks, and the isolated fictional service journey. Screenshots are saved under `verification-artifacts/` and ignored by Git. Fix app code when an existing test fails; never weaken an existing test to pass this gate.

The coordinated-goals slice now adds a participant view for several goals, one chosen priority, document passages linked to the relevant goals, one self-reported activity linked to multiple goals, and a single participant-approved plan spanning selected goals and source passages. Passages retain their stated claim type, so enrollment remains distinct from course completion and an invitation remains distinct from employment. `npm run test:coordination` exercises a four-goal fictional Neon/private-Blob journey and cleans up its records. The full verifier also captures `coordination-desktop.png` and `coordination-phone.png` and runs the new desktop/phone browser interaction check. Starting-point/target tracking, the Guide, and the PTK participant trial are still open; this slice is not full PRD acceptance.

Whole-goal Trash is now implemented in the local app. A participant reviews affected progress and plans, may choose a new priority or leave it unset, then confirms the move. The goal remains restorable for 30 days. Its linked progress stays in the overall profile, and affected plans become history marked **Needs review**. Restoring the goal does not reactivate its old plan or priority. The `purgeExpiredGoals` function removes expired goal wording from live records and derived plan content; `npm run test:goal-trash` exercises that function with fictional data. A daily Vercel retention route is configured in code to purge expired goal and document Trash and content-free change records, but it stays disabled unless both `CRON_SECRET` and `VC_CLEANUP_ENABLED=true` are set. The local authorization checks passed; the scheduled Production execution, post-purge backup expiry and restore proof, and Production rollout remain open. Do not use real participant records until those release gates pass.

For a controlled restore rehearsal, `node scripts/Audit-Restored-Data.ts export` emits a content-free deletion manifest from the isolated fictional branch. Keep the manifest outside the branch being restored, then run `node scripts/Audit-Restored-Data.ts audit <manifest.json>` against the recovered fictional branch before allowing app traffic. `npm run test:restore-audit` simulates revived rows and proves the audit fails on them. This detects a bad restore; it does not automatically replay deletions or prove provider backup expiry. See the [release retention assessment](../outputs/Virtual_Caseworker_Release_Retention_Assessment_2026-11-21.md).

## Dependencies for the next page build

- **Local code and checks:** Node.js/npm, the committed `package-lock.json`, Next.js, Clerk, Prisma/Neon, Vercel Blob, and Playwright are the current dependencies. Use `npm ci` in a new worktree and run the checks relevant to the changed page. No CRM, email/MCP connector, course platform, ride provider, or new package is required to build the first-version pages.
- **Fictional-data services:** The current local `.env.local` supplies Clerk development keys, the isolated Neon branch, and a private Development Blob token. The file is ignored by Git. The branch is documented to expire November 26, 2026; check or renew it before a later team run.
- **Isolated agent worktrees:** A clean Git commit lets the team launcher start. Each worktree needs its own approved way to access only fictional test credentials for service checks; ignored `.env.local` is not included in a Git worktree. Do not put secret values in prompts, reports, commits, or logs. UI-only checks can use fictional mocked responses, but a service journey must not be marked passed without its isolated credentials and actual run.
- **Production:** The public Vercel deployment is a placeholder, and Production Clerk and data-release gates are not ready. Page development and PTK fictional-data preparation do not require Production activation.

## Run the development team

The [team launcher](scripts/Run-Dev-Team.ps1) runs a gated development cycle:

1. **Understand:** the senior engineer reads the governing documents and assigns independent work.
2. **Build:** frontend, backend, and database specialists work in separate Git worktrees and report to the senior.
3. **Test:** an independent QA agent checks each section, the reports, and governance before any code is merged.
4. **Merge:** the launcher combines QA-cleared code in a separate integration worktree. The senior wires shared interfaces and runs tests there. This is the “migrate” step requested for the workflow; it means a code merge, not a database migration.
5. **Test again:** independent QA checks the integrated app against the in-scope first-version PRD. The senior gets up to three integration repair cycles by default. The work is marked ready only when each section, the whole flow, the local test command, and governance checks pass.

If the pre-merge gate fails, the script leaves the work unmerged and reports what needs fixing. It never merges into `main`, pushes, deploys, or runs a live database migration. Every run leaves reports and worktrees in a timestamped `team-runs` folder next to this project.

From this folder in PowerShell:

```powershell
.\scripts\Run-Dev-Team.ps1 -CheckOnly
.\scripts\Run-Dev-Team.ps1 -Goal 'Build the next approved demo-floor slice with fictional data.' -PrdRefs 'Product-owner-approved demo floor' -CheckOnly
.\scripts\Run-Dev-Team.ps1 -Goal 'Build the next approved demo-floor slice with fictional data.' -PrdRefs 'Product-owner-approved demo floor' -MaxCycles 2
```

The project must have a clean Git commit before a full run. The launcher copies fixed PRD, decision-log, Development Guide, Development Profile, Day 4, Day 5, and governance snapshots into the run folder. It checks changed paths against each role and checks that each report names the governing documents and relevant skills. [Repository agent instructions](AGENTS.md) and [team governance](governance/TEAM_GOVERNANCE.md) regulate the roles. These checks do not prove an agent understood or followed a document; QA and the senior review behavior and evidence, and a human should review the integration branch before merging it into `main` or deploying it. A full run starts multiple Codex sessions and can take time and usage.

Each team run requires a bounded goal and PRD references that appear in the document. Its context manifest estimates the reading budget; agents read the core rules and relevant sections, leaving prompt logs, transcripts, old outputs, and secrets out of working context. Test hashes protect existing cases across specialist and integration worktrees. The installed Codex, Vercel, Neon, and Postman command line tools cover this local build and fictional testing workflow; no additional MCP connection is needed now. Reassess integrations for a later approved service feature.
