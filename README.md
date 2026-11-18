# Virtual Caseworker capstone starter

This is the empty Node.js app for the Week 10 setup step. It shows a placeholder page and a health response; it has no participant features, accounts, uploaded files, or stored data.

## Run locally

From this folder, run `npm start`, then open `http://localhost:3000`. The health response is at `http://localhost:3000/health`. Set `PORT` if port 3000 is unavailable. The root `server.ts` file is the Vercel Node.js entry point.

The product owner chose Node.js, Clerk, Neon, Prisma, and Vercel. This starter currently uses only Node.js; sign-in and database access are not wired in. The product-owner-approved demo floor and requirements are in [the PRD](../outputs/Virtual_Caseworker_PRD_Draft.md). Uploaded-file storage remains open. The empty starter is live at [virtual-caseworker-app.vercel.app](https://virtual-caseworker-app.vercel.app/); its public page and health response were verified on November 18, 2026. The fictional Day 4 document trial has not run against this placeholder app.

## Run the development team

The [team launcher](scripts/Run-Dev-Team.ps1) runs five Codex sessions: a senior engineer assigns work, three specialists work in separate Git worktrees, and the senior reviews their reports and code. It does **not** merge, push, deploy, or run a live database migration. Every run leaves reports and worktrees in a timestamped `team-runs` folder next to this project.

From this folder in PowerShell:

```powershell
.\scripts\Run-Dev-Team.ps1 -CheckOnly
.\scripts\Run-Dev-Team.ps1 -Goal 'Build the next approved demo-floor slice with fictional data.'
```

The project must have a clean Git commit before a full run. The launcher copies fixed PRD, decision-log, Day 4, Day 5, and governance snapshots into the run folder. It checks changed paths against each role and checks that each report names the governing documents and relevant skills. [Repository agent instructions](AGENTS.md) and [team governance](governance/TEAM_GOVERNANCE.md) regulate the roles. These checks do not prove an agent understood or followed a document; the senior reviews behavior and evidence, and a human should review the senior's findings and worktree diffs before integrating anything.
