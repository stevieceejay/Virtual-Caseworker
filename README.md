# Virtual Caseworker capstone starter

This is the empty Node.js app for the Week 10 setup step. It shows a placeholder page and a health response; it has no participant features, accounts, uploaded files, or stored data.

## Run locally

From this folder, run `npm start`, then open `http://localhost:3000`. The health response is at `http://localhost:3000/health`. Set `PORT` if port 3000 is unavailable. The root `server.ts` file is the Vercel Node.js entry point.

The product owner chose Node.js, Clerk, Neon, Prisma, and Vercel. This starter currently uses only Node.js; sign-in and database access are not wired in. The product-owner-approved demo floor and requirements are in [the PRD](../outputs/Virtual_Caseworker_PRD_Draft.md). Uploaded-file storage remains open. The empty starter is live at [virtual-caseworker-app.vercel.app](https://virtual-caseworker-app.vercel.app/); its public page and health response were verified on November 18, 2026. The fictional Day 4 document trial has not run against this placeholder app.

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
.\scripts\Run-Dev-Team.ps1 -Goal 'Build the next approved demo-floor slice with fictional data.'
.\scripts\Run-Dev-Team.ps1 -Goal 'Build the next approved demo-floor slice with fictional data.' -MaxCycles 2
```

The project must have a clean Git commit before a full run. The launcher copies fixed PRD, decision-log, Development Guide, Development Profile, Day 4, Day 5, and governance snapshots into the run folder. It checks changed paths against each role and checks that each report names the governing documents and relevant skills. [Repository agent instructions](AGENTS.md) and [team governance](governance/TEAM_GOVERNANCE.md) regulate the roles. These checks do not prove an agent understood or followed a document; QA and the senior review behavior and evidence, and a human should review the integration branch before merging it into `main` or deploying it. A full run starts multiple Codex sessions and can take time and usage.
