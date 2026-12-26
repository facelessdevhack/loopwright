import { describe, expect, it } from 'vitest';
import { HEADLESS, sorted } from './headless-rules.js';
import { lines, readContent, readSkill } from './helpers.js';
import { sectionOf } from './skill-text.js';

const ALL_PARTS =
  /\b(all|every|each)\b[^.]{0,60}\bparts?\b|\buntil\b[^.]{0,80}\bparts?\b|\bparts?\b[^.]{0,80}\b(all|every|last)\b/i;

const LOADERS: [string, () => string][] = [
  ...['plan', 'test', 'build', 'review', 'done'].map((name): [string, () => string] => [
    `the ${name} skill`,
    () => sectionOf(readSkill(name), 'Setup'),
  ]),
  ['the flow skill', () => sectionOf(readSkill('flow'), 'Resume')],
  ['the tester', () => sectionOf(readContent('agents/tester.md'), 'Input')],
  ['the implementer', () => sectionOf(readContent('agents/implementer.md'), 'Input')],
  ['the reviewer', () => sectionOf(readContent('prompts/reviewer.md'), 'Inputs')],
];

it.each(LOADERS)('%s reads every part of its starting context before it goes on', (_who, text) => {
  expect(lines(text(), ALL_PARTS, /\bcontext\b/, /\b(before|until|first)\b/i)).not.toEqual([]);
});

describe('headless command rules for the parts of a starting context', () => {
  const partsOf = (command: string) => [2, 3, 12].map((n) => `${command} --part ${n}`);
  const REVIEWER = ['context reviewer --pass blind', 'context reviewer --pass change'].flatMap(partsOf);
  const NOT_REVIEWER = ['context reviewer --pass second', 'context implementer', 'context main'].flatMap(partsOf);

  it.each<[keyof typeof HEADLESS, string[], string[]]>([
    ['tester', partsOf('context tester'), NOT_REVIEWER],
    ['implementer', partsOf('context implementer'), partsOf('context main')],
    ['reviewer', REVIEWER, NOT_REVIEWER],
    ['cross-agent reviewer', REVIEWER, NOT_REVIEWER],
  ])('let the %s read its own parts and no part of another role', (role, needed, forbidden) => {
    expect(sorted(HEADLESS[role], needed).allowed).toEqual(needed);
    expect(sorted(HEADLESS[role], forbidden).denied).toEqual(forbidden);
  });
});
