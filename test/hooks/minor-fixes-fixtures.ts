import { expect } from 'vitest';
import { runLw } from './helpers.js';
import { write } from './lw-write-helpers.js';
import { largeSession, sessionCopy, trailSession } from './progress-trail-fixtures.js';
import { passSlice } from './reopen-slice-fixtures.js';
import { progressOf } from './task-file-fixtures.js';

type Session = ReturnType<typeof trailSession>;

export const ONE_PICKED = '1 to fix\nsrc/widget.ts:3 — an empty name is shown twice; open it with no name\n';

export const NONE_PICKED = 'none to fix\n';

export const minorAnswer = (answer: string) => ['add', 'minor-answer', ...(answer === NONE_PICKED ? ['--none'] : [])];

/** One review as the Review stage records it: its round line in the Review log, then the verdict. */
export function reviewRound(s: Session, result: 'pass' | 'fail', round: number, scope?: 'whole') {
  s.lw('stage', 'review');
  write(s.repo, ['add', 'round', ...(scope ? ['--scope', scope] : [])], `${result} — reviewed\n`);
  return s.lw('verdict', result, '--round', String(round));
}

export function answerMinor(s: Session, answer: string) {
  s.lw('await-user', 'minor findings');
  s.lw('resume');
  return progressOf(write(s.repo, minorAnswer(answer), answer));
}

export function nothingToBuild(s: Session, ...role: string[]) {
  const r = runLw(s.repo, ['brief', ...role]);
  expect(r.code, r.stderr).toBe(0);
  return JSON.parse(r.stdout).nothingToBuild;
}

/** A large task with every slice passed, before the whole-branch review. */
export const passedSlices = () =>
  sessionCopy('passed slices', () => {
    const s = largeSession();
    passSlice(s, 1);
    passSlice(s, 2);
    return s;
  });

/** A task brought to its final review: the task review without slices, the whole-branch review on a large task. */
export function finalReview(large: boolean, result: 'pass' | 'fail') {
  const scope = large ? ('whole' as const) : undefined;
  const session = sessionCopy(`final review ${large} ${result}`, () => {
    const s = large ? passedSlices() : trailSession();
    if (!large) s.lw('stage', 'build');
    reviewRound(s, result, 1, scope);
    return s;
  });
  return { ...session, scope };
}
