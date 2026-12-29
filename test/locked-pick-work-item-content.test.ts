import { describe, expect, it } from 'vitest';
import { lines, readSkill } from './helpers.js';

const ADD = /add work-item --tag locked-test --from Reviewer --round <round[^>]*>/;

describe('a picked minor finding inside a locked test', () => {
  const bullet = lines(readSkill('review'), /^\s*- Picked, inside a locked test/);

  it('gets one work item labeled locked-test per finding from the review skill, under the whole branch on a large task', () => {
    expect(bullet).toHaveLength(1);
    expect(bullet[0]).toMatch(ADD);
    expect(bullet[0]).toMatch(/\bwork item (per|for each)\b|\b(per|for each)\b[^.;]{0,60}\bwork item\b/i);
    expect(bullet[0]!.slice(bullet[0]!.search(ADD))).toContain('--slice whole');
  });

  it('has its work item added before the go-back to Test', () => {
    expect(bullet[0]).toMatch(ADD);
    expect(bullet[0]!.search(ADD)).toBeLessThan(bullet[0]!.indexOf('reopen test "'));
  });

  it('gets a labeled work item from the plan skill when siblings are included', () => {
    const [included] = lines(readSkill('plan'), /^- Back in Plan with included siblings/);
    expect(included).toContain('inside a locked test');
    expect(included).toMatch(ADD);
    expect(included).not.toMatch(/\bgets no work item\b/);
  });
});
