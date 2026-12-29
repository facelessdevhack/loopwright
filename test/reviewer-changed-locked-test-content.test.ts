import { describe, expect, it } from 'vitest';
import { lines, readContent, sentences } from './helpers.js';
import { sectionOf } from './skill-text.js';

const reviewer = readContent('prompts/reviewer.md');
const picked = sectionOf(reviewer, 'Picked minor findings');
const sentenceLines = sentences(picked).join('\n');

describe('locked tests that the fixes of picked minor findings changed, in the reviewer procedure', () => {
  it('are each checked to still check their acceptance criterion, removed ones too', () => {
    expect(picked).toMatch(/locked test/i);
    expect(picked).toMatch(/chang\w+[^.]*remov\w+|remov\w+[^.]*chang\w+/i);
    expect(picked).toMatch(/acceptance criterion/i);
    expect(picked).toMatch(/still (checks?|checked|tests?|tested|covers?|covered)/i);
  });

  it('are judged by what review-diff shows as removed or loosened, and in a full review by the current test', () => {
    expect(lines(sentenceLines, 'review-diff', /removed/i, /loosen/i)).not.toEqual([]);
    expect(lines(sentenceLines, /full review|blind pass/i, /current/i)).not.toEqual([]);
  });

  it('give findings that are sorted by the existing rules, with no new kind that blocks', () => {
    expect(picked).toMatch(
      /\b(existing|same|usual) (rules|list)\b|\b(like|as) any other finding\b|\b(rules|list) (under|of|in) Blocking\b|\bstep 6\b/i,
    );
    const blocksWithoutScenario = reviewer
      .split('These block without a scenario:\n')[1]!
      .split('- **Undecided**')[0]!
      .trim()
      .split('\n')
      .map((l) => l.trim());
    expect(blocksWithoutScenario).toEqual([
      '- an acceptance criterion with no test at all (a weak one is minor);',
      "- a security hole, or lost data (the user's own code, files or stored data gone for good), even when unlikely, once you can name how it is reached;",
      '- a changed or missing locked test;',
      '- a failing check, with the exceptions of step 4;',
      '- a minor finding the user picked to be fixed whose fix is missing or only partial ("Picked minor findings" below);',
      '- on a fix task, a change that only hides the symptom ("Fix tasks" below).',
    ]);
  });
});
