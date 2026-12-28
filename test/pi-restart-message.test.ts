import { createHash } from 'node:crypto';
import { readdirSync, rmSync, writeFileSync } from 'node:fs';
import { isAbsolute, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { readJson, runCli } from './helpers.js';
import { MODES, piTarget, restartLines } from './pi-install-helpers.js';

const RESTART =
  '⚠ If pi is running, quit it and start it again: it still runs the old loopwright extension, and `/new` and `/reload` do not replace it.';
const REMOVED =
  '⚠ If pi is running, quit it and start it again: it still runs the removed loopwright extension, and `/new` and `/reload` do not unload it.';

type Mode = (typeof MODES)[number];
type Target = ReturnType<typeof piTarget>;

const installed = (mode: Mode, ...flags: string[]) => {
  const target = piTarget(mode);
  target.run(['init', ...flags]);
  return target;
};

/** Writes `path` and records it in the manifest, as an earlier version that shipped this text would have. */
function installedByEarlierVersion({ repo, home }: Target, mode: Mode, path: string) {
  const manifestPath = join(
    mode === 'repo' ? join(repo, '.loopwright') : join(home, '.config/loopwright'),
    'manifest.json',
  );
  const manifest = readJson(manifestPath);
  const text = '// an earlier version\n';
  writeFileSync(path, text);
  const sha256 = createHash('sha256').update(text).digest('hex');
  const entry = manifest.files.find(
    (f: { path: string }) => (isAbsolute(f.path) ? f.path : join(repo, f.path)) === path,
  );
  if (entry) entry.sha256 = sha256;
  else
    manifest.files.push({ path: mode === 'repo' ? path.slice(repo.length + 1).replaceAll('\\', '/') : path, sha256 });
  writeFileSync(manifestPath, JSON.stringify(manifest));
}

const CHANGES: [change: string, make: (target: Target, mode: Mode) => void][] = [
  ['has older content', (t, mode) => installedByEarlierVersion(t, mode, join(t.extension, 'protections.mjs'))],
  ['is missing', (t) => rmSync(join(t.extension, 'protections.mjs'))],
  ['is no longer shipped', (t, mode) => installedByEarlierVersion(t, mode, join(t.extension, 'gone.mjs'))],
];

describe.each(MODES)('the restart warning of a %s install', (mode) => {
  describe.each(['update', 'init'])('%s', (command) => {
    it.each(CHANGES)('follows the install when a file of the pi extension %s', (_change, make) => {
      const target = installed(mode);
      make(target, mode);
      const out = target.run([command]);
      expect(restartLines(out)).toEqual([RESTART]);
      const done = /✔ loopwright (installed|updated)\./;
      expect(out).toMatch(done);
      expect(out.indexOf(RESTART)).toBeGreaterThan(out.search(done));
    });
  });

  it('comes from the uninstall that removes the pi extension, not from its dry run', () => {
    const { run } = installed(mode);
    expect(restartLines(run(['uninstall', '--dry-run']))).toEqual([]);
    const out = run(['uninstall']);
    expect(restartLines(out)).toEqual([REMOVED]);
    expect(out).toContain('loopwright uninstalled.');
  });

  it('comes only from an uninstall that removes a file of the pi extension', () => {
    const { run, extension } = installed(mode, '--no-hook');
    expect(restartLines(run(['uninstall']))).toEqual([]);

    run(['init']);
    for (const file of readdirSync(extension)) writeFileSync(join(extension, file), 'mine\n');
    expect(restartLines(run(['uninstall']))).toEqual([]);

    rmSync(extension, { recursive: true });
    run(['init']);
    expect(restartLines(run(['uninstall']))).toEqual([REMOVED]);
  });
});

describe('a global run that asks first', () => {
  const answer = (target: Target, command: string, input: string) =>
    runCli(target.repo, [command, '--global'], { home: target.home, input }).stdout;

  it('warns once, after the change is accepted', () => {
    const target = installed('global');
    installedByEarlierVersion(target, 'global', join(target.extension, 'protections.mjs'));
    const out = answer(target, 'update', 'y\n');
    expect(restartLines(out)).toEqual([RESTART]);
    expect(out).toContain('loopwright updated.');
    expect(out.indexOf(RESTART)).toBeGreaterThan(out.indexOf('loopwright updated.'));
  });

  it('warns after an accepted uninstall', () => {
    const out = answer(installed('global'), 'uninstall', 'y\n');
    expect(restartLines(out)).toEqual([REMOVED]);
  });

  it('does not warn when the change is declined, its preview included', () => {
    const target = installed('global');
    installedByEarlierVersion(target, 'global', join(target.extension, 'protections.mjs'));
    const out = answer(target, 'update', 'n\n');
    expect(out).toContain('No changes made.');
    expect(restartLines(out)).toEqual([]);
  });
});

function expectNoWarning(out: string, done: string) {
  expect(restartLines(out)).toEqual([]);
  expect(out).toContain(done);
  expect(out).toContain('pi (WIP): start the workflow');
}

describe.each(MODES)('a %s install that leaves the pi extension of a running pi as it was', (mode) => {
  it('does not warn after a first install or a run that changes nothing', () => {
    const { run } = piTarget(mode);
    const first = run(['init']);
    expectNoWarning(first, 'loopwright installed.');
    if (mode === 'repo') expect(first).toContain('Codex: trust this project');
    for (const command of ['init', 'update']) expectNoWarning(run([command]), 'loopwright is already up to date.');
  });

  it('does not warn when the extension is installed for the first time over an install without hooks', () => {
    const { run } = installed(mode, '--no-hook');
    expectNoWarning(run(['init']), 'loopwright installed.');
  });

  it('does not warn when only files outside the extension folder change, a pi agent file included', () => {
    const target = installed(mode);
    installedByEarlierVersion(target, mode, target.agentPath('tester'));
    rmSync(target.agentPath('scout'));
    installedByEarlierVersion(target, mode, join(target.dir, 'agents/loopwright-gone.md'));
    const out = target.run(['update']);
    expect(out).toContain(`update ${target.agentPath('tester')}`);
    expectNoWarning(out, 'loopwright updated.');
  });

  it('does not warn on a dry run', () => {
    const target = installed(mode);
    installedByEarlierVersion(target, mode, join(target.extension, 'protections.mjs'));
    const out = target.run(['update', '--dry-run']);
    expect(out).toContain('Would update');
    expectNoWarning(out, 'pi (WIP)');
  });
});

it('does not warn when the only differing extension file was edited by the user and is kept', () => {
  const { run, extension } = installed('repo');
  writeFileSync(join(extension, 'index.js'), 'mine\n');
  const out = run(['update'], 'n\n');
  expect(out).toContain('Kept your modified');
  expectNoWarning(out, 'loopwright is already up to date.');
});
