import { config } from 'dotenv';
import { readDeletionJournal } from '../lib/deletion-journal.ts';
import { replayDeletions } from '../lib/deletion-replay.ts';
import { neonBranches, neonCli } from '../lib/neon-cli.ts';

config({ path: '.env.local', quiet: true });
const databaseUrl = process.env.DATABASE_URL;
const expectedHost = process.env.VC_RESTORE_TARGET_HOST;
const projectId = process.env.VC_RESTORE_PROJECT_ID;
const branchId = process.env.VC_RESTORE_BRANCH_ID;
if (!databaseUrl || !expectedHost || new URL(databaseUrl).hostname !== expectedHost ||
    process.env.VC_RESTORE_OFFLINE !== 'true' || !projectId || !branchId) {
  throw new Error('Replay requires an explicit offline restored-branch host. Do not run it on a serving database.');
}
const target = (await neonBranches(projectId)).find((branch) => branch.id === branchId);
if (!target || target.primary || !target.name.startsWith('vc-restore-rehearsal-')) {
  throw new Error('Replay target is not the isolated non-production rehearsal branch.');
}
const verifiedUrl = await neonCli(['connection-string', branchId, '--project-id', projectId, '--pooled']);
if (new URL(verifiedUrl).hostname !== expectedHost) {
  throw new Error('Replay target host does not match the Neon branch.');
}
const result = await replayDeletions(await readDeletionJournal());
console.log(`PASS: replayed independent journal on offline restored branch: ${JSON.stringify(result)}`);
