import { readFileSync, rmSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { commitAll } from './fingerprint-submodule-helpers.js';
import { git, runLw } from './helpers.js';
import { lw } from './lw-save-helpers.js';
import { changeableTask, folderState, stashes, statusOf, write } from './pause-change-fixtures.js';
import { refusesWith } from './refusal-helpers.js';
import { status } from './stop-gate-helpers.js';

const pauseWithStash = (repo: string) => JSON.parse(lw(repo, ['pause', 'later', '--stash']));

it('refuses --stash together with --keep-changes and changes nothing', () => {
  const repo = changeableTask();
  write(repo, 'changed.txt', 'two\n');
  const before = folderState(repo);

  refusesWith(repo, ['pause', 'later', '--stash', '--keep-changes'], /unused --keep-changes/);

  expect(folderState(repo)).toEqual(before);
});

it("refuses --stash for uncommitted files of loopwright's own install, which --keep-changes leaves in place", () => {
  const repo = changeableTask();
  const own = '.agents/loopwright/hooks/lw.mjs';
  write(repo, own, 'tool\n');
  write(repo, '.loopwright/manifest.json', JSON.stringify({ version: 1, files: [{ path: own }] }));
  write(repo, 'changed.txt', 'two\n');
  const before = folderState(repo);

  refusesWith(repo, ['pause', 'later', '--stash'], /loopwright's own files.*commit them or use --keep-changes/);

  expect(folderState(repo)).toEqual(before);
  lw(repo, ['pause', 'later', '--keep-changes']);
  expect(folderState(repo)).toEqual(before);
});

describe('a submodule that moved or is gone', () => {
  it.each([
    [
      'at another commit',
      (repo: string) => {
        write(repo, 'sub/a.txt', 'two\n');
        commitAll(join(repo, 'sub'), 'work inside');
      },
    ],
    ['deleted', (repo: string) => rm(join(repo, 'sub'), { recursive: true, force: true })],
  ])('counts as an uncommitted change that --stash refuses: %s', async (_name, make) => {
    const repo = changeableTask();
    await make(repo);

    refusesWith(repo, ['pause', 'later'], /^sub$/m);
    refusesWith(repo, ['pause', 'later', '--stash'], /submodule/);
  });
});

describe('continue with a stash', () => {
  it('stages again what was staged', () => {
    const repo = changeableTask();
    write(repo, 'changed.txt', 'staged\n');
    git(repo, ['add', 'changed.txt']);
    write(repo, 'changed.txt', 'staged, then changed\n');
    const before = folderState(repo);
    pauseWithStash(repo);

    lw(repo, ['continue', 'tasks/t.md']);

    expect(folderState(repo)).toEqual(before);
  });

  it('keeps a staged change of the user as it was when the stash conflicts with it', () => {
    const repo = changeableTask();
    write(repo, 'changed.txt', 'work of the task\n');
    write(repo, 'doomed.txt', 'work of the task\n');
    const { stash } = pauseWithStash(repo);
    write(repo, 'changed.txt', 'staged work of the user\n');
    git(repo, ['add', 'changed.txt']);
    const before = folderState(repo);

    const printed = JSON.parse(lw(repo, ['continue', 'tasks/t.md']));

    expect(printed.stash).toEqual({ kept: stash });
    expect(folderState(repo)).toEqual(before);
    expect(readFileSync(join(repo, 'changed.txt'), 'utf8')).toBe('staged work of the user\n');
  });

  it('continues the task and puts nothing back when the stash was dropped by hand', () => {
    const repo = changeableTask();
    write(repo, 'changed.txt', 'two\n');
    pauseWithStash(repo);
    git(repo, ['stash', 'drop', '-q']);

    const r = runLw(repo, ['continue', 'tasks/t.md']);

    expect(r.code, r.stderr).toBe(0);
    expect(JSON.parse(r.stdout).stash).toBeUndefined();
    expect(r.stderr).toContain('no longer in git stash list');
    expect(statusOf(repo)).toBe('');
    expect(status(repo).task).toBe('tasks/t.md');
    expect(stashes(repo)).toEqual([]);
  });
});

/** Commits `text` as the whole content of `file`, leaving every other change in the folder. */
function commitFile(repo: string, file: string, text: string): void {
  write(repo, file, text);
  git(repo, ['add', file]);
  git(repo, ['commit', '-q', '-m', 'work in the meantime']);
}

const textOf = (repo: string, file: string) => readFileSync(join(repo, file), 'utf8');

describe('continue with a stash and ignored files', () => {
  it('keeps a file that the stash makes visible when git cannot apply it', () => {
    const repo = changeableTask();
    write(repo, '.gitignore', '# no rules\n');
    write(repo, 'changed.txt', 'work of the task\n');
    const { stash } = pauseWithStash(repo);
    write(repo, 'user.log', 'notes of the user\n');
    commitFile(repo, 'changed.txt', 'conflicting\n');

    const printed = JSON.parse(lw(repo, ['continue', 'tasks/t.md']));

    expect(printed.stash).toEqual({ kept: stash });
    expect(textOf(repo, 'user.log')).toBe('notes of the user\n');
    expect(statusOf(repo)).toBe('');
  });

  it.each([
    ['at the same path', 'new.log', 'new.log'],
    ['in a folder where the stash puts a file', 'new.log', 'new.log/user.log'],
    ['where the stash needs a folder', 'dir/new.txt', 'dir'],
  ])('keeps the stash rather than overwrite an ignored file %s', (_name, stashed, ignored) => {
    const repo = changeableTask();
    write(repo, stashed, 'work of the task\n');
    git(repo, ['add', '-f', stashed]);
    const { stash } = pauseWithStash(repo);
    rmSync(join(repo, 'dir'), { recursive: true, force: true });
    write(repo, '.git/info/exclude', 'dir\n');
    write(repo, ignored, 'notes of the user\n');

    const r = runLw(repo, ['continue', 'tasks/t.md']);

    expect(r.code, r.stderr).toBe(0);
    expect(JSON.parse(r.stdout).stash).toEqual({ kept: stash });
    expect(r.stderr).toContain(`git stash apply --index ${stash}`);
    expect(r.stderr).toContain(ignored);
    expect(textOf(repo, ignored)).toBe('notes of the user\n');
    expect(stashes(repo)).toEqual([stash]);
  });

  it('lists a file where the stash holds an untracked one', () => {
    const repo = changeableTask();
    write(repo, 'zzdir/untracked.txt', 'work of the task\n');
    const { stash } = pauseWithStash(repo);
    write(repo, 'zzdir/untracked.txt', 'notes of the user\n');

    const r = runLw(repo, ['continue', 'tasks/t.md']);

    expect(JSON.parse(r.stdout).stash).toEqual({ kept: stash });
    expect(r.stderr).toMatch(/files that git does not track[^\n]*\nzzdir\/untracked\.txt$/m);
    expect(textOf(repo, 'zzdir/untracked.txt')).toBe('notes of the user\n');
  });

  it('keeps a file that another program makes while git cannot apply the stash', () => {
    const repo = changeableTask();
    write(repo, 'changed.txt', 'work of the task\n');
    write(repo, 'zzdir/untracked.txt', 'work of the task\n');
    pauseWithStash(repo);
    commitFile(repo, 'changed.txt', 'conflicting\n');
    // A filter runs while git writes the file: it stands in for the other program.
    write(repo, '.git/info/attributes', 'changed.txt filter=other\n');
    git(repo, ['config', 'filter.other.smudge', 'cat; [ -e .git/ran ] || { : > .git/ran; echo notes > other.log; }']);

    lw(repo, ['continue', 'tasks/t.md']);

    expect(textOf(repo, 'other.log')).toBe('notes\n');
    expect(statusOf(repo)).toBe('');
  });

  it('puts the stash back next to ignored files it does not touch', () => {
    const repo = changeableTask();
    write(repo, 'changed.txt', 'two\n');
    pauseWithStash(repo);
    write(repo, 'user.log', 'notes of the user\n');

    expect(JSON.parse(lw(repo, ['continue', 'tasks/t.md'])).stash).toBe('applied');
    expect(textOf(repo, 'changed.txt')).toBe('two\n');
  });
});
