# Virtual Caseworker agent instructions

<!-- postman-cli:installation:start -->
Postman CLI is installed on this device and may be used for API engineering work.
<!-- postman-cli:installation:end -->

Before changing code, read [Team Governance](governance/TEAM_GOVERNANCE.md), the current PRD, the Research and Decision Log, the first-version Development Guide specification, the Development Profile specification, the Day 4 spike, the Day 5 floor tests, and the role brief supplied by the team launcher. In the canonical project directory, the source documents live in `../outputs/`. In an isolated worktree, use the timestamped copies named in the run prompt. If a required document is missing or conflicts with another, report that to the senior engineer before implementing the affected work.

Follow relevant installed skills for the actual task. Read their `SKILL.md` instructions before work that invokes them; for example, consult Vercel guidance for deployment, Neon guidance for database work, and the appropriate authentication guidance for Clerk. Check current official product documentation for Prisma, Clerk, Neon, and Vercel integration details. User instructions outrank repository guidance and skills.

Specialist agents must stay within the file paths assigned by the launcher, use fictional test data, and report changes, checks, and unresolved risks. Do not deploy, push, merge, run production migrations, collect real participant data, or expose secrets from a specialist worktree. Independent QA checks each role before merge and the whole app afterward. The senior engineer integrates QA-cleared branches in a separate worktree; the launcher does not merge them into `main` or deploy.
