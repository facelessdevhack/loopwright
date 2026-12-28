import { describe, expect, it } from 'vitest';
import { lines, readContent, readSkill } from './helpers.js';
import { sectionOf } from './skill-text.js';

const TAG = 'agent-decided';

const linesOnTag = (text: string) => lines(text, TAG).join('\n');

describe('when the agent may decide by itself', () => {
  const rules = () =>
    readContent('prompts/decision-labels.md')
      .split('\n\n')
      .filter((block) => block.includes(TAG))
      .join('\n');

  it.each([
    ['in any stage', /any stage/i],
    ['only for a small detail', /\bonly\b[\s\S]*small (detail|choice)|small (detail|choice)[\s\S]*\bonly\b/i],
    ['that follows from the goal', /follows? from[^.]*\bgoal\b/i],
    ['or from an earlier decision', /follows? from[^.]*earlier decision/i],
    ['or from the code', /follows? from[^.]*\bcode\b/i],
    ['asking about what users see', /users? (can )?see/i],
    ['asking about a name others use', /names? (that )?others use/i],
    ['asking about the scope', /\bscope\b/i],
    ['by asking', /\bask(s|ed)?\b/i],
  ])('is said by the decision labels: %s', (_name, phrase) => {
    expect(rules()).toMatch(phrase);
  });
});

describe('where the user sees the decisions the agent made', () => {
  it('lists them at the plan confirmation and still sends the low-impact batch', () => {
    const plan = readSkill('plan');
    expect(linesOnTag(sectionOf(plan, '6. Proposal'))).toMatch(/\b(list|show|name)/i);
    expect(sectionOf(plan, '5. Low-impact batch')).toContain('Send all low-impact items in ONE numbered message');
  });

  it('names those of a stage in the message that ends it, without a stop', () => {
    const step = linesOnTag(readSkill('flow'));
    expect(step).toMatch(
      /ends? (a|the|that|each|every) stage|stage ends|end of (a|the|each|that) stage|after each stage/i,
    );
    expect(step).toMatch(/without (a )?stop(ping)?\b|\bno stop\b|\b(not|never) stop\b|without waiting/i);
  });

  it('repeats them all in Done as a short record, without a question', () => {
    const step = linesOnTag(readSkill('done'));
    expect(step).toMatch(/\b(all|every)\b/i);
    expect(step).toMatch(/\brecord\b/i);
    expect(step).toMatch(/without (a |any )?question|\bno question\b|ask(s|ing)? nothing|without asking|not ask/i);
  });

  it('lets the reviewer report a finding against one of them', () => {
    const rule = linesOnTag(readContent('prompts/reviewer.md'));
    expect(rule).toMatch(/report/i);
    expect(rule).toMatch(/not (keep|stop|prevent|rule out)|\bexcept\b|\bunless\b|\bstill\b|\banyway\b/i);
  });
});
