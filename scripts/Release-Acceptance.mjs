import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const project = join(dirname(fileURLToPath(import.meta.url)), '..');
const manifestPath = join(project, 'scripts', 'release-acceptance.json');
const reportPath = join(project, 'verification-artifacts', 'release-acceptance.json');
const runEngineering = process.argv.includes('--run-engineering');
const args = process.argv.slice(2);
const evidenceIndex = args.indexOf('--evidence');
const evidencePath = evidenceIndex >= 0 ? args[evidenceIndex + 1] : undefined;
const remaining = args.filter((arg, index) => arg !== '--run-engineering' && index !== evidenceIndex && index !== evidenceIndex + 1);
if (remaining.length || (evidenceIndex >= 0 && !evidencePath)) {
  console.error('Usage: node scripts/Release-Acceptance.mjs [--run-engineering] [--evidence path]');
  process.exit(2);
}

const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
const ids = new Set();
for (const gate of manifest.gates) {
  if (!/^F\d{2}$/.test(gate.id) || ids.has(gate.id) || !gate.area || !gate.criterion || !gate.evidence || !['not_run', 'blocked'].includes(gate.status)) {
    throw new Error(`Invalid release gate: ${gate.id ?? 'missing ID'}`);
  }
  ids.add(gate.id);
}
if (ids.size !== 10) throw new Error('Release gate inventory is incomplete.');

const observations = new Map();
if (evidencePath) {
  const evidence = JSON.parse(await readFile(evidencePath, 'utf8'));
  if (!Array.isArray(evidence.observations)) throw new Error('Evidence must contain an observations array.');
  for (const item of evidence.observations) {
    if (!ids.has(item.id) || observations.has(item.id) || !['passed', 'failed', 'blocked', 'not_run'].includes(item.status)) {
      throw new Error(`Invalid or duplicate observation: ${item.id ?? 'missing ID'}`);
    }
    if (item.status === 'passed' && (!item.observedAt || !item.reviewer || !item.evidenceRef)) {
      throw new Error(`${item.id}: a pass needs a date, reviewer, and evidence reference.`);
    }
    observations.set(item.id, item);
  }
}

let engineering = { status: 'not_run', command: 'npm test' };
if (runEngineering) {
  const command = process.platform === 'win32' ? 'npm.cmd' : 'npm';
  const code = await new Promise((resolve, reject) => {
    const child = spawn(command, ['test'], { cwd: project, stdio: 'inherit', shell: process.platform === 'win32' });
    child.once('error', reject);
    child.once('exit', (exitCode) => resolve(exitCode));
  });
  engineering = { status: code === 0 ? 'passed' : 'failed', command: 'npm test', exitCode: code };
}

const report = {
  generatedAt: new Date().toISOString(),
  scope: manifest.scope,
  engineering,
  gates: manifest.gates.map(({ id, area, criterion, evidence, status }) => {
    const observation = observations.get(id);
    return { id, area, criterion, evidenceNeeded: evidence, status: observation?.status ?? status,
      observedAt: observation?.observedAt ?? null, reviewer: observation?.reviewer ?? null,
      evidenceRef: observation?.evidenceRef ?? null, note: observation?.note ?? null };
  }),
  releaseVerdict: 'blocked',
  reason: 'Missing or failed release evidence; engineering checks are a separate result.'
};
if (engineering.status === 'passed' && report.gates.every((gate) => gate.status === 'passed')) {
  report.releaseVerdict = 'ready_for_independent_review';
  report.reason = 'All gates have reported evidence; independent review and product-owner release decision remain required.';
}
await mkdir(dirname(reportPath), { recursive: true });
await writeFile(reportPath, `${JSON.stringify(report, null, 2)}\n`);
console.log(`Release acceptance report: ${reportPath}`);
console.log(`Engineering: ${engineering.status}. Release: ${report.releaseVerdict.toUpperCase()} (${report.gates.filter((gate) => gate.status !== 'passed').length} open gates).`);
for (const gate of report.gates) console.log(`${gate.id} ${gate.status.toUpperCase()}: ${gate.area}`);
if (engineering.status === 'failed') process.exitCode = 1;
