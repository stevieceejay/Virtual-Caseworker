import { execFile } from 'node:child_process';
import { join } from 'node:path';
import { promisify } from 'node:util';

const exec = promisify(execFile);
const cli = join(process.env.APPDATA ?? '', 'npm', 'node_modules', 'neon', 'dist', 'cli.js');

export async function neonCli(args: string[], timeout = 30000): Promise<string> {
  try {
    const result = await exec(process.execPath, [cli, ...args, '--no-analytics'], {
      timeout, maxBuffer: 1024 * 1024,
    });
    return result.stdout.trim();
  } catch (error) {
    const reason = error && typeof error === 'object' && 'killed' in error && error.killed
      ? 'timed out' : 'failed';
    const detail = error && typeof error === 'object' && 'stderr' in error &&
      typeof error.stderr === 'string' ? error.stderr.trim().slice(0, 400) : '';
    const safeDetail = /postgres(?:ql)?:\/\/|password|token|secret|authorization/i.test(detail)
      ? '[connection detail omitted]' : detail;
    throw new Error(`Neon ${args[0] ?? 'command'} ${reason}${safeDetail ? `: ${safeDetail}` : ''}; inspect the branch state before retrying.`);
  }
}

export type NeonBranch = {
  id: string;
  name: string;
  primary?: boolean;
  init_source?: string;
  parent_id?: string;
  expires_at?: string;
};

export async function neonBranches(projectId: string): Promise<NeonBranch[]> {
  const response = JSON.parse(await neonCli(['branches', 'list', '--project-id', projectId, '--output', 'json'])) as unknown;
  if (!Array.isArray(response)) throw new Error('Neon branch inventory was not a list.');
  return response as NeonBranch[];
}
