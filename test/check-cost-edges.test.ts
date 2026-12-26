import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';
import { git, isolatedEnv, makeBareRepo } from './hooks/helpers.js';

const SCRIPT = resolve(__dirname, '../scripts/check-cost.mjs');
// The script is plain .mjs without types, so load it untyped.
const { baseCommit, median, row }: any = await import(pathToFileURL(SCRIPT).href);

describe('check:cost numbers', () => {
  it.each([
    [[5, 1, 9], 5],
    [[10, 1, 2, 4], 3],
  ])('the median of %j is %d', (values, middle) => {
    expect(median(values)).toBe(middle);
  });

  it.each([
    ['grew', 1000, 1234, /^a\.md +1,000 +1,234 +\+234$/],
    ['shrank', 1234, 1000, /^a\.md +1,234 +1,000 +-234$/],
    ['stayed the same', 7, 7, /^a\.md +7 +7 +0$/],
    ['is new', undefined, 7, /^a\.md +0 +7 +\+7 +added$/],
    ['is gone', 7, undefined, /^a\.md +7 +0 +-7 +removed$/],
  ])('shows a file that %s', (_name, old, now, line) => {
    expect(row('a.md', old, now)).toMatch(line);
  });
});

describe('check:cost base commit', () => {
  /** A branch whose history holds an older and a newer commit of main, and a commit of its own. */
  function branchRepo() {
    const repo = makeBareRepo();
    const commit = (message: string) => {
      git(repo, ['commit', '-q', '--allow-empty', '-m', message]);
      return git(repo, ['rev-parse', 'HEAD']);
    };
    const older = commit('older');
    const newer = commit('newer');
    git(repo, ['switch', '-q', '-c', 'work']);
    commit('work');
    return { repo, older, newer };
  }

  it('is the commit of origin/main when the local main is outdated', () => {
    const { repo, older, newer } = branchRepo();
    git(repo, ['update-ref', 'refs/remotes/origin/main', newer]);
    git(repo, ['update-ref', 'refs/heads/main', older]);
    expect(baseCommit(repo)).toBe(newer);
  });

  it('is the commit of the local main when origin/main is outdated', () => {
    const { repo, older, newer } = branchRepo();
    git(repo, ['update-ref', 'refs/remotes/origin/main', older]);
    expect(baseCommit(repo)).toBe(newer);
  });

  it('is missing without a local main, also when origin/main exists', () => {
    const { repo, newer } = branchRepo();
    git(repo, ['update-ref', 'refs/remotes/origin/main', newer]);
    git(repo, ['branch', '-q', '-D', 'main']);
    expect(() => baseCommit(repo)).toThrow('there is no branch named main to compare with');
  });
});

describe('check:cost when the state tool fails', () => {
  it('names the failed command, keeps the settings of the user out and removes its temporary folder', () => {
    const repo = makeBareRepo();
    const files = {
      'CLAUDE.md': 'x\n',
      'content/skills/a/SKILL.md': 'x\n',
      'content/agents/a.md': 'x\n',
      'content/prompts/a.md': 'x\n',
      'content/hooks/lw.mjs':
        'console.error(`broken, hooks ${process.env.LOOPWRIGHT_HOOKS}, home ${process.env.HOME}`);\nprocess.exit(3);\n',
    };
    for (const [file, text] of Object.entries(files)) {
      mkdirSync(dirname(join(repo, file)), { recursive: true });
      writeFileSync(join(repo, file), text);
    }
    git(repo, ['add', '-A']);
    git(repo, ['commit', '-q', '-m', 'content']);
    const temp = mkdtempSync(join(tmpdir(), 'lw-cost-temp-'));
    const env = isolatedEnv({ TMPDIR: temp, TEMP: temp, TMP: temp, LOOPWRIGHT_HOOKS: 'off' });
    // From a subfolder, as a maintainer may start it.
    const r = spawnSync(process.execPath, [SCRIPT], { cwd: join(repo, 'content'), encoding: 'utf8', env });

    expect(r.status).toBe(1);
    expect(r.stderr).toMatch(/^check-cost: .*start tasks\/cost\.md failed: broken, hooks undefined, home /);
    expect(r.stderr).not.toContain(env['HOME']);
    expect(readdirSync(temp)).toEqual([]);
  });
});
