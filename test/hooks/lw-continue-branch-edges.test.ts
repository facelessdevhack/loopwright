import { describe, expect, it } from 'vitest';
import { git, runLw } from './helpers.js';
import { lw } from './lw-save-helpers.js';
import { settingsOf, taskText } from './lw-write-helpers.js';
import { write } from './pause-change-fixtures.js';
import { LOCKED, lockedTask } from './pause-fixtures.js';
import { status } from './stop-gate-helpers.js';
import { newTask } from './task-folder-fixtures.js';

it('continues the task when the commit of the pause was pruned, saying the new commits cannot be listed', () => {
  const repo = lockedTask();
  lw(repo, ['pause', 'later']);
  git(repo, ['commit', '-q', '--amend', '--allow-empty', '-m', 'rewritten']);
  git(repo, ['reflog', 'expire', '--expire=now', '--all']);
  git(repo, ['gc', '-q', '--prune=now']);

  const r = runLw(repo, ['continue', 'tasks/t.md']);

  expect(r.code, r.stderr).toBe(0);
  expect(r.stderr).toContain('the new commits cannot be listed');
  expect(JSON.parse(r.stdout).newCommits).toBeUndefined();
  expect(JSON.parse(r.stdout).canLeaveOut).toBeUndefined();
  expect(status(repo).task).toBe('tasks/t.md');
});

const headOf = (repo: string) => git(repo, ['rev-parse', 'HEAD']);
const resumeTask = (repo: string) => JSON.parse(lw(repo, ['continue', 'tasks/t.md']));

/** Commits one new file, leaving the task's uncommitted files in the folder. */
function commitOther(repo: string): void {
  write(repo, 'other.txt', 'x\n');
  git(repo, ['add', 'other.txt']);
  git(repo, ['commit', '-q', '-m', 'other work']);
}

/** `stage` of a task without commits of its own since its base commit. */
function uncommittedTask(stage: string): string {
  const repo = newTask();
  lw(repo, ['stage', stage]);
  return repo;
}

describe('whether the new work can be left out of the review', () => {
  it('can while the task has no commits of its own', () => {
    const repo = uncommittedTask('build');
    lw(repo, ['pause', 'later']);
    commitOther(repo);

    expect(resumeTask(repo).canLeaveOut).toBe(true);
  });

  it('is not printed when nothing changed', () => {
    const repo = uncommittedTask('build');
    lw(repo, ['pause', 'later']);

    expect(resumeTask(repo).canLeaveOut).toBeUndefined();
  });

  it('cannot once the task has committed, also from a branch without that commit', () => {
    const repo = lockedTask();
    const base = status(repo).baseCommit;
    lw(repo, ['pause', 'later']);
    commitOther(repo);
    expect(resumeTask(repo).canLeaveOut).toBeUndefined();

    lw(repo, ['pause', 'later']);
    git(repo, ['switch', '-q', '-c', 'other', base]);
    const printed = resumeTask(repo);

    expect(printed.branchChanged).toBeDefined();
    expect(printed.canLeaveOut).toBeUndefined();
  });
});

describe('leaving the new work out', () => {
  it('moves the base commit to HEAD and keeps the stage, the locks and the question open at the pause', () => {
    const repo = newTask();
    lw(repo, ['stage', 'test']);
    write(repo, LOCKED, 'x');
    lw(repo, ['lock', LOCKED]);
    lw(repo, ['stage', 'build']);
    lw(repo, ['await-user', 'a deviation']);
    const from = status(repo).baseCommit;
    lw(repo, ['pause', 'later', '--keep-changes']);
    commitOther(repo);

    resumeTask(repo);
    lw(repo, ['await-user', '--aside', 'after continue: other work']);
    lw(repo, ['save', 'answer'], 'leave it out\n');
    lw(repo, ['add', 'decision', '--tag', 'asked'], 'leave the other work out\nreason: not this task\n');
    lw(repo, ['resume']);
    const printed = JSON.parse(lw(repo, ['move-base', '--reason', 'not this task']));

    expect(printed).toEqual({
      task: 'tasks/t.md',
      stage: 'build',
      awaitingUser: 'a deviation',
      baseMoved: { from, to: headOf(repo) },
    });
    expect(status(repo).baseCommit).toBe(headOf(repo));
    expect(settingsOf(taskText(repo)).join('\n')).toContain(`base commit: ${headOf(repo)}`);
    expect(JSON.parse(lw(repo, ['check-locks']))).toMatchObject({ ok: true, forcedRestartAfterBuild: false });
  });

  it('keeps a task in Done, whose verdict still matches its unchanged work', () => {
    const repo = uncommittedTask('review');
    write(repo, 'mine.txt', 'work of the task\n');
    lw(repo, ['verdict', 'pass', '--round', '1']);
    lw(repo, ['stage', 'done']);
    commitOther(repo);

    lw(repo, ['move-base', '--reason', 'not this task']);

    const { stage, verdict } = status(repo);
    expect({ stage, fingerprint: verdict.fingerprint }).toEqual({
      stage: 'done',
      fingerprint: JSON.parse(lw(repo, ['fingerprint'])).fingerprint,
    });
    expect(settingsOf(taskText(repo)).join('\n')).toMatch(/stage: done$/m);
  });

  it('refuses without a reason', () => {
    const r = runLw(uncommittedTask('build'), ['move-base']);

    expect(r.code).toBe(1);
    expect(r.stderr).toContain('move-base requires --reason');
  });
});

/** The flow skill's question that interrupts the open one, up to the answer. */
function interrupt(repo: string, reason: string): void {
  lw(repo, ['await-user', '--aside', reason]);
  lw(repo, ['save', 'answer'], 'answer\n');
  lw(repo, ['resume']);
}

describe('the answer to a question open before a pause or continue', () => {
  const afterContinue = (command: string) => (repo: string) => {
    lw(repo, ['pause', 'later']);
    commitOther(repo);
    resumeTask(repo);
    interrupt(repo, 'after continue: other work');
    lw(repo, [command, '--reason', 'the answer']);
  };

  it.each([
    ['the new work is left out', afterContinue('move-base')],
    ['the new work is included', afterContinue('keep-base')],
    [
      'the uncommitted changes are committed to a new working branch before the pause',
      (repo: string) => {
        write(repo, 'mine.txt', 'work of the task\n');
        interrupt(repo, 'uncommitted changes before a pause');
        git(repo, ['config', 'user.name', 'Test']);
        git(repo, ['config', 'user.email', 't@example.com']);
        lw(repo, ['branch', 'work']);
        lw(repo, ['commit', '--prepare']);
        lw(repo, ['commit'], 'Work of the task\n');
        lw(repo, ['pause', 'later']);
        resumeTask(repo);
      },
    ],
  ])('still counts as the choice of the user when %s', (_name, sequence) => {
    const repo = lockedTask();
    lw(repo, ['await-user', 'a deviation']);
    sequence(repo);

    lw(repo, ['resume']);
    lw(repo, ['reopen', 'test', 'the criterion was wrong']);
    lw(repo, ['lock', LOCKED]);

    const locks = JSON.parse(lw(repo, ['check-locks']));
    expect(locks.lockedAfterBuild).toEqual([]);
    expect(locks.relockedAfterReopen.map((r: { path: string }) => r.path)).toEqual([LOCKED]);
  });
});
