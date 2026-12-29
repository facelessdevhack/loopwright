import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { addWorktree } from '../checkout-name-helpers.js';
import { makeRepo, runLw } from './helpers.js';
import { lw } from './lw-save-helpers.js';
import { settingsOf, taskText } from './lw-write-helpers.js';
import { LOCKED, has, lockedTask } from './pause-fixtures.js';
import { refusesWith } from './refusal-helpers.js';
import { status } from './stop-gate-helpers.js';

function seed(repo: string, rel: string, text: string): void {
  const file = join(repo, '.loopwright', rel);
  mkdirSync(join(file, '..'), { recursive: true });
  writeFileSync(file, text);
}

const OTHER = '# Other\n\nstatus: done\n';

describe('a move never overwrites a task file of the same name', () => {
  it('refuses a pause when paused/ holds that name', () => {
    const repo = lockedTask();
    seed(repo, 'tasks/paused/t.md', OTHER);

    refusesWith(repo, ['pause', 'later'], /tasks\/paused\/t\.md already exists/);
  });

  it('refuses to continue when tasks/ holds that name', () => {
    const repo = lockedTask();
    lw(repo, ['pause', 'later']);
    seed(repo, 'tasks/t.md', OTHER);

    refusesWith(repo, ['continue', 'tasks/paused/t.md'], /tasks\/t\.md already exists/);
  });

  it('leaves a closed file in tasks/ with a warning when completed/ holds that name', () => {
    const repo = makeRepo();
    seed(repo, 'tasks/old.md', '# Old\n\nstatus: done\n');
    seed(repo, 'tasks/completed/old.md', OTHER);

    const r = runLw(repo, ['start', 'tasks/t.md'], 'Title\n');

    expect(r.code, r.stderr).toBe(0);
    expect(r.stderr).toContain('stays where it is');
    expect(taskText(repo, 'tasks/completed/old.md')).toBe(OTHER);
    expect(has(repo, 'tasks/old.md')).toBe(true);
  });
});

describe('pause and continue', () => {
  it('writes a reason given over several lines as one header line', () => {
    const repo = lockedTask();

    lw(repo, ['pause', 'waiting for\nthe new API']);

    expect(settingsOf(taskText(repo, 'tasks/paused/t.md')).join('\n')).toMatch(
      /^(\S+ )?paused: waiting for the new API$/m,
    );
  });

  it('says so when a forced start finds no file of the old task to pause', () => {
    const repo = makeRepo();
    lw(repo, ['start', 'tasks/missing.md']);

    const r = runLw(repo, ['start', '--force'], 'Next thing\n');

    expect(r.code, r.stderr).toBe(0);
    expect(r.stderr).toContain('tasks/missing.md is missing, so it is not paused');
  });
});

describe('starting a completed task again', () => {
  const completedTask = (): string => {
    const repo = lockedTask();
    lw(repo, ['set', 'status', 'done']);
    lw(repo, ['done']);
    return repo;
  };

  it('brings it back with its task folder, active at Plan and listed as in progress', () => {
    const repo = completedTask();

    lw(repo, ['start', 'tasks/t.md']);

    expect(status(repo).task).toBe('tasks/t.md');
    expect(has(repo, 'tasks/t/decisions.md')).toBe(true);
    expect(has(repo, 'tasks/completed/t.md')).toBe(false);
    const settings = settingsOf(taskText(repo, 'tasks/t.md')).join('\n');
    expect(settings).toMatch(/^(\S+ )?status: active$/m);
    expect(settings).toMatch(/^(\S+ )?stage: plan$/m);
    expect(JSON.parse(lw(repo, ['tasks'])).inProgress).toMatchObject([{ task: 'tasks/t.md', stage: 'plan' }]);
  });

  it('is paused with its records by a forced start of another task', () => {
    const repo = completedTask();
    lw(repo, ['start', 'tasks/t.md']);
    lw(repo, ['stage', 'test']);
    lw(repo, ['lock', LOCKED]);

    lw(repo, ['start', '--force'], 'Next thing\n');
    lw(repo, ['done']);
    lw(repo, ['continue', 'tasks/paused/t.md']);

    expect(status(repo).lockedTests).toMatchObject([{ path: LOCKED }]);
  });

  it.each([
    ['file', 'tasks/t.md'],
    ['task folder', 'tasks/t/notes.md'],
  ])('refuses and changes nothing when tasks/ holds a %s of its name', (_, taken) => {
    const repo = completedTask();
    seed(repo, taken, OTHER);

    refusesWith(repo, ['start', 'tasks/completed/t.md'], /tasks[\\/]t(\.md)? already exists/);
  });
});

describe('set status with a closed status on a file of another worktree', () => {
  it('moves a stub to completed/ there, and leaves the task in progress of that worktree in place', () => {
    const repo = makeRepo();
    const wt = addWorktree(repo, 'wt', 'feat');
    lw(wt, ['start', 'tasks/w.md'], 'In progress\n');
    const { stub } = JSON.parse(lw(wt, ['park', 'Some idea']));
    const file = (rel: string) => join(wt, '.loopwright', rel);

    lw(repo, ['set', 'status', 'dropped', '--file', file(stub)]);
    lw(repo, ['set', 'status', 'stopped', '--file', file('tasks/w.md')]);

    expect(has(wt, stub)).toBe(false);
    expect(has(wt, stub.replace('tasks/', 'tasks/completed/'))).toBe(true);
    expect(has(wt, 'tasks/w.md')).toBe(true);
  });
});
