import { expect, it } from 'vitest';
import { readContent } from './helpers.js';
import { sectionOf } from './skill-text.js';

it('the tester reads AGENTS.md and the docs it links before it writes tests', () => {
  const [beforeWriting, writing] = sectionOf(readContent('agents/tester.md'), 'Steps').split('write one or more tests');
  expect(writing).toBeDefined();
  expect(beforeWriting).toMatch(/\bread `AGENTS\.md`[^\n]*\bdocs\b[^\n]*\blinks?\b/i);
});
