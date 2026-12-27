import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ciRun, duration, fakeGitHub, WINDOWS_JOB, type Issue, type Run } from './ci-times-helpers.js';

const SCRIPT = resolve(__dirname, '../scripts/ci-times.mjs');

type GitHub = ReturnType<typeof fakeGitHub>;

/** Runs the script on the run `id` and returns what GitHub holds afterwards. */
function watch(github: GitHub, id: number) {
  const r = spawnSync(process.execPath, [SCRIPT, String(id)], {
    cwd: resolve(__dirname, '..'),
    env: github.env,
    encoding: 'utf8',
  });
  expect(r.status, r.stderr).toBe(0);
  const world = github.read();
  expect(world.unanswered).toEqual([]);
  return world;
}

const everything = (issue: Issue) => [issue.title, issue.body, ...issue.comments].join('\n');

const threeSlow = () => [ciRun(1, 601), ciRun(2, 602), ciRun(3, 603)];

/** The issue the script opens itself after three slow runs of main. */
function reported() {
  const github = fakeGitHub({ runs: threeSlow() });
  const { issues } = watch(github, 3);
  expect(issues).toHaveLength(1);
  return { github, issue: issues[0]! };
}

// The stand-in gh is a shell script, which Windows cannot start by the name `gh`.
describe.skipIf(process.platform === 'win32')('issue about slow CI on main', () => {
  it('opens one issue with the numbers when the slowest job of each of the last 3 runs took over 8 minutes', () => {
    const ubuntuSlowest = ciRun(3, 100);
    ubuntuSlowest.jobs[0]!.seconds = 602;
    const github = fakeGitHub({ runs: [ciRun(1, 400), ciRun(2, 601), ubuntuSlowest, ciRun(4, 603)] });
    const { issues } = watch(github, 4);
    expect(issues).toHaveLength(1);
    expect(issues[0]!.state).toBe('OPEN');
    expect(everything(issues[0]!)).toContain(WINDOWS_JOB);
    expect(everything(issues[0]!)).toMatch(duration(603_000));
  });

  it('updates the issue it opened before while that is still open', () => {
    const { github } = reported();
    github.change((world) => world.runs.push(ciRun(4, 777)));
    const { issues } = watch(github, 4);
    expect(issues).toHaveLength(1);
    expect(everything(issues[0]!)).toMatch(duration(777_000));
  });

  it('opens a new issue when the one it opened before is closed', () => {
    const { github, issue } = reported();
    github.change((world) => {
      world.issues[0]!.state = 'CLOSED';
      world.runs.push(ciRun(4, 777));
    });
    const { issues } = watch(github, 4);
    expect(issues).toHaveLength(2);
    expect(issues[0]).toEqual({ ...issue, state: 'CLOSED' });
    expect(issues[1]!.state).toBe('OPEN');
    expect(everything(issues[1]!)).toMatch(duration(777_000));
  });

  it('leaves an open issue that someone else opened alone', () => {
    const other: Issue = {
      number: 12,
      title: 'CI is slow on my fork',
      body: 'The slowest CI job takes 20 minutes there, see docs/ci-test-times.md.',
      state: 'OPEN',
      labels: ['ci'],
      comments: [],
      author: 'someone',
    };
    const github = fakeGitHub({ runs: threeSlow(), issues: [other] });
    const { issues } = watch(github, 3);
    expect(issues).toHaveLength(2);
    expect(issues[0]).toEqual(other);
  });

  it('counts only completed CI runs of pushes to main as the last 3', () => {
    const github = fakeGitHub({
      runs: [
        ciRun(1, 601),
        ciRun(2, 602, { conclusion: 'failure' }),
        ciRun(3, 100, { event: 'pull_request', branch: 'feature' }),
        ciRun(4, 100, { branch: 'try-a-change' }),
        ciRun(5, 100, { workflow: 'Publish to npm', event: 'workflow_run' }),
        ciRun(6, 603),
        ciRun(7, 100, { status: 'in_progress', conclusion: null }),
      ],
    });
    expect(watch(github, 6).issues).toHaveLength(1);
  });

  it.each<[string, Run[]]>([
    ['there are only 2 runs of main', [ciRun(1, 601), ciRun(2, 602)]],
    ['the latest run is within 8 minutes', [ciRun(1, 601), ciRun(2, 602), ciRun(3, 480)]],
    ['the run before the latest is within 8 minutes', [ciRun(1, 601), ciRun(2, 400), ciRun(3, 603)]],
    ['the third latest run is within 8 minutes', [ciRun(1, 601), ciRun(2, 400), ciRun(3, 602), ciRun(4, 603)]],
    [
      'slow runs of pull requests and other branches are the only third',
      [
        ciRun(1, 601),
        ciRun(2, 700, { event: 'pull_request', branch: 'feature' }),
        ciRun(3, 700, { branch: 'try-a-change' }),
        ciRun(4, 603),
      ],
    ],
    [
      'the run is of a pull request, however slow main is',
      [...threeSlow(), ciRun(4, 700, { event: 'pull_request', branch: 'feature' })],
    ],
  ])('writes no issue when %s', (_case, runs) => {
    const world = watch(fakeGitHub({ runs }), runs.at(-1)!.id);
    expect(world.writes).toEqual([]);
    expect(world.issues).toEqual([]);
  });
});
