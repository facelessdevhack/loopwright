import { pathToFileURL } from 'node:url';
import { stripVTControlCharacters } from 'node:util';
import { expect, it } from 'vitest';
import { repoPath } from './helpers.js';

it('keeps the spaces and blank lines at the end of the session and drops only the final newline', async () => {
  // The script is plain .mjs without types, so load it untyped.
  const { buildCast }: any = await import(pathToFileURL(repoPath('scripts/record-demo.mjs')).href);
  const [, ...events] = (buildCast('Shall I start?\n> yes  \n\n') as string).trimEnd().split('\n');
  const output = events.map((event) => JSON.parse(event)[2]).join('');
  expect(stripVTControlCharacters(output)).toBe('Shall I start?\r\n> yes  \r\n\r\n');
});
