import { expect, it } from 'vitest';
import { lines, readContent } from './helpers.js';
import { sectionOf } from './skill-text.js';

it('the pi rules have the agent tell the user the restart hint when the size is unknown', () => {
  const section = sectionOf(readContent('prompts/pi-sessions.md'), 'How full the conversation is');
  expect(
    lines(section, /\bunknown\b/i, /\b(tell|pass|say)\b/i, /\buser\b/i, /restart|start (pi|it) again/i),
  ).not.toEqual([]);
});
