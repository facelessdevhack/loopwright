import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';
import { ciRun, fakeGitHub, LINUX_JOB, WINDOWS_JOB, type Run } from './ci-times-helpers.js';
import { readRepoFile } from './helpers.js';

const SCRIPT = resolve(__dirname, '../scripts/ci-times.mjs');
const { report } = await import(pathToFileURL(SCRIPT).href);

/** The report on a run whose Linux and Windows job each took `seconds`. */
const reportOfJobs = (seconds: number): string =>
  report({ url: 'u', jobs: [LINUX_JOB, WINDOWS_JOB].map((name) => ({ name, seconds, log: '' })) });

describe('CI time report of a run within the limit', () => {
  it('names a job when every job took zero seconds', () => {
    expect(reportOfJobs(0)).toContain(`**${LINUX_JOB}**, took 0 s`);
  });

  it('points to the page about CI test times', () => {
    expect(reportOfJobs(100)).toContain('docs/ci-test-times.md');
  });
});

function watch(run: Run) {
  const github = fakeGitHub({ runs: [run] });
  const r = spawnSync(process.execPath, [SCRIPT, String(run.id)], { env: github.env, encoding: 'utf8' });
  expect(r.status, r.stderr).toBe(0);
  return { out: r.stdout, world: github.read() };
}

describe('CI time reports at the same moment', () => {
  it('take turns without replacing a waiting one', () => {
    const yml = readRepoFile('.github/workflows/ci-times.yml');
    expect(yml).toMatch(/^concurrency:\n {2}group: ci-times\n {2}queue: max\n/m);
  });
});

// The stand-in gh is a shell script, which Windows cannot start by the name `gh`.
describe.skipIf(process.platform === 'win32')('CI time report of an unfinished run', () => {
  it('reads no log of a cancelled job, which may have none', () => {
    const { out } = watch(ciRun(1, 300, { conclusion: 'cancelled' }));
    expect(out).toContain(WINDOWS_JOB);
    expect(out).not.toContain('.test.ts');
  });

  it('writes nothing for a run without jobs', () => {
    const { out, world } = watch(ciRun(1, 100, { jobs: [], conclusion: 'cancelled' }));
    expect(out).toBe('');
    expect(world.writes).toEqual([]);
  });
});
