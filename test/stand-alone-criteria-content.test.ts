import { describe, expect, it } from 'vitest';
import { lines, readSkill } from './helpers.js';
import { sectionOf } from './skill-text.js';

describe('the plan step that writes out what a criterion names', () => {
  const proposal = () => sectionOf(readSkill('plan'), '6. Proposal');
  const step = () => lines(proposal(), /list, rule or format/i).join('\n');

  it('comes before the user confirms the proposal and says it is done before the proposal is shown', () => {
    expect(step()).toMatch(/before[^.]*(proposal|show)/i);
    expect(proposal().indexOf(step())).toBeLessThan(proposal().indexOf('The user confirms or edits each item'));
  });

  it.each([
    ['covers what a criterion names', /criteri/i],
    ['writes it into the task file', /task file/i],
    ['copies the wording from its source', /cop(y|ied)[^.]*(wording|source)|(wording|source)[^.]*cop(y|ied)/i],
    ['allows the goal', /\bgoal\b/i],
    ["allows a decision's sentence", /decision/i],
    ['does not accept a link alone', /\b(never|not)\b[^.]*\blink/i],
    ['does not accept a reason line, which the tester does not get', /reason:[\s\S]*tester|tester[\s\S]*reason:/i],
  ])('%s', (_name, phrase) => {
    expect(step()).toMatch(phrase);
  });
});
