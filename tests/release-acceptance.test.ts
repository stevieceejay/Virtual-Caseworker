import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import test from 'node:test';

const project = resolve(import.meta.dirname, '..');
const runner = join(project, 'scripts', 'Release-Acceptance.mjs');
const report = join(project, 'verification-artifacts', 'release-acceptance.json');

test('release inventory cannot turn an unrun engineering check into approval', () => {
  const run = spawnSync(process.execPath, [runner], { cwd: project, encoding: 'utf8' });
  assert.equal(run.status, 0, run.stderr);
  const result = JSON.parse(readFileSync(report, 'utf8'));
  assert.equal(result.engineering.status, 'not_run');
  assert.equal(result.releaseVerdict, 'blocked');
  assert.equal(result.gates.length, 10);
  assert.ok(result.gates.some((gate: { status: string }) => gate.status === 'blocked'));
});

test('a claimed pass needs dated reviewer evidence and cannot approve release alone', () => {
  const temp = mkdtempSync(join(tmpdir(), 'vc-release-'));
  try {
    const evidence = join(temp, 'observations.json');
    writeFileSync(evidence, JSON.stringify({ observations: [{ id: 'F01', status: 'passed' }] }));
    const rejected = spawnSync(process.execPath, [runner, '--evidence', evidence], { cwd: project, encoding: 'utf8' });
    assert.notEqual(rejected.status, 0);
    assert.match(rejected.stderr, /pass needs a date, reviewer, and evidence reference/);

    writeFileSync(evidence, JSON.stringify({ observations: [{ id: 'F01', status: 'passed', observedAt: '2026-11-29', reviewer: 'fictional QA', evidenceRef: 'local fictional test record' }] }));
    const accepted = spawnSync(process.execPath, [runner, '--evidence', evidence], { cwd: project, encoding: 'utf8' });
    assert.equal(accepted.status, 0, accepted.stderr);
    const result = JSON.parse(readFileSync(report, 'utf8'));
    assert.equal(result.gates.find((gate: { id: string }) => gate.id === 'F01').status, 'passed');
    assert.equal(result.releaseVerdict, 'blocked');
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
});
