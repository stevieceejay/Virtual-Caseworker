# Virtual Caseworker agent instructions

<!-- postman-cli:installation:start -->
Postman CLI is installed on this device and may be used for API engineering work.
<!-- postman-cli:installation:end -->

Before changing code, read [Team Governance](governance/TEAM_GOVERNANCE.md), the current PRD, the Research and Decision Log, and the role brief supplied by the team launcher. In this workspace the source documents are `../outputs/Virtual_Caseworker_PRD_Draft.md` and `../outputs/Virtual_Caseworker_Research_and_Decision_Log.md`; the launcher also supplies timestamped copies so each run uses one fixed version. If a required document is missing or conflicts with another, report that to the senior engineer before implementing the affected work.

Follow relevant installed skills for the actual task. Read their `SKILL.md` instructions before work that invokes them; for example, consult Vercel guidance for deployment, Neon guidance for database work, and the appropriate authentication guidance for Clerk. Check current official product documentation for Prisma, Clerk, Neon, and Vercel integration details. User instructions outrank repository guidance and skills.

Specialist agents must stay within the file paths assigned by the launcher, use fictional test data, and report changes, checks, and unresolved risks. Do not deploy, push, merge, run production migrations, collect real participant data, or expose secrets from a specialist worktree. The senior engineer reviews the work and reports an integration decision; the launcher does not merge it automatically.
