import { describe, expect, it } from 'vitest';
import { clauses, lines, readSkill, sentences } from './helpers.js';

const review = readSkill('review');
const [inLockedTest] = lines(review, /^\s*- Picked, inside a locked test/);

const FULL = /full (review|one)/i;
const ANOTHER_GO_BACK =
  /\b(another|a second|a further|a later|any other|every other)\s+(go-back|go back|return|`reopen)/i;

describe('the review after picked minor findings in the review skill', () => {
  it('is one change review also after the go-back to Test for a pick inside a locked test', () => {
    expect(inLockedTest).toMatch(/change review/);
  });

  it('is nowhere called a full review because the task went back to Test for the picks', () => {
    const saysFull = /\b(that|this) review is (a )?full\b|full review after (a|the|that) (return|go-back) to Test/i;
    expect(clauses(review).filter((c) => saysFull.test(c))).toEqual([]);
    expect(clauses(inLockedTest!).filter((c) => FULL.test(c) && !ANOTHER_GO_BACK.test(c))).toEqual([]);
  });

  it('is a full one after another go-back before the fixes are reviewed', () => {
    const rule = sentences(review).filter(
      (s) => ANOTHER_GO_BACK.test(s) && /\b(before|until)\b/i.test(s) && /full (review|one)|blind pass/i.test(s),
    );
    expect(rule).not.toEqual([]);
  });
});
