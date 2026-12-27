import { expect, it } from 'vitest';
import { lines, readRepoFile } from './helpers.js';

it('the docs name the heading of a finished slice as lost to a hand edit, next to the repeated decision line', () => {
  const [paragraph, ...more] = lines(readRepoFile('docs/enforcement.md'), /hand edit/i, 'decisions.md');
  expect(more).toEqual([]);
  expect(paragraph).toMatch(/heading[^.]*slice|slice[\s\S]*heading/i);
  expect(paragraph).toMatch(/(every|each) write/i);
});
