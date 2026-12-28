import { statSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { stripVTControlCharacters } from 'node:util';
import { describe, expect, it } from 'vitest';
import { fencedBlocks } from './docs-text.js';
import { lines, readRepoFile, repoPath } from './helpers.js';

const GIF = 'docs/assets/demo.gif';
const session = () => readRepoFile('docs/assets/demo-session.txt').replace(/\n$/, '');

describe('demo in the README', () => {
  const opening = readRepoFile('README.md').split('\n## Why\n')[0]!;
  const image = /!\[[^\]]*\w[^\]]*\]\(docs\/assets\/demo\.gif\)/;
  const foldOut = /<details[^>]*>[\s\S]*?<\/details>/;

  it('shows the recording after the opening paragraph and calls it an example session', () => {
    const [before, after] = opening.split(image);
    expect(before).toContain('like a careful team');
    expect(after).toBeDefined();
    expect((before! + after!).replace(foldOut, '')).toMatch(/example session/i);
  });

  it('shows the same session as text in a fold-out block below the recording', () => {
    const [block] = foldOut.exec(opening.split(image)[1] ?? '') ?? [];
    expect(block).toBeDefined();
    expect(fencedBlocks(block!)).toEqual([{ language: 'text', body: `${session()}\n` }]);
  });

  it('is a GIF of at most two million bytes', () => {
    expect(statSync(repoPath(GIF)).size).toBeLessThanOrEqual(2_000_000);
    expect(readRepoFile(GIF).slice(0, 4)).toBe('GIF8');
  });
});

describe('example session', () => {
  it('fits a terminal of 80 columns in at most 40 lines', () => {
    const all = session().split('\n');
    expect(all.length).toBeLessThanOrEqual(40);
    expect(all.filter((line) => line.length > 80)).toEqual([]);
  });

  it('starts from a typed command and offers a recommended option', () => {
    expect(session()).toMatch(/^> \/loopwright-flow/m);
    expect(lines(session(), /^(?!> )/, '(recommended)')).not.toEqual([]);
  });

  it('locks the tests and stops an edit of one with the message of the guard', () => {
    const guard = 'is a locked acceptance test';
    expect(session()).toContain(guard);
    expect(session().replace(guard, '')).toMatch(/\blocked\b/);
  });

  it('goes from a review with a blocking finding to a later one that passes', () => {
    expect(session()).toMatch(/review[\s\S]*?(?<!\bno )\bblocking\b[\s\S]*review[\s\S]{0,160}?\bpass(?:es|ed)?\b/i);
  });

  it('commits after the passing review, once the user types a yes to the commit question', () => {
    const passed = /review[\s\S]{0,160}?\bpass(?:es|ed)?\b[\s\S]*/;
    const question = /^(?!> ).*\bcommit\b.*\?\n(?:(?!> ).*\n)*/;
    const approval = /> (?:yes|ok)\b.*\n[\s\S]*\bcommitted\b/;
    expect(session()).toMatch(new RegExp(passed.source + question.source + approval.source, 'im'));
  });

  it('holds no task id and no internal command', () => {
    expect(session()).not.toMatch(/\b(?:AC|D|W|S|R|U)\d+\b/);
    expect(session()).not.toContain('lw.mjs');
  });
});

describe('buildCast', () => {
  const SHORT = 'Welcome\n> hi, you\n\nDone: 1 file\n> yes\n';

  const cast = async (text: string) => {
    // The script is plain .mjs without types, so load it untyped.
    const { buildCast }: any = await import(pathToFileURL(repoPath('scripts/record-demo.mjs')).href);
    const [header, ...events] = (buildCast(text) as string)
      .trimEnd()
      .split('\n')
      .map((line) => JSON.parse(line));
    return { header, events };
  };
  const shown = (events: [number, string, string][]) => events.map(([, , data]) => stripVTControlCharacters(data));

  // https://docs.asciinema.org/manual/asciicast/v2/
  it('writes an asciicast v2 header and output events in time order', async () => {
    const { header, events } = await cast(SHORT);
    expect(header).toMatchObject({ version: 2, width: 80, height: expect.any(Number) });
    expect(events).not.toEqual([]);
    for (const event of events) expect(event).toEqual([expect.any(Number), 'o', expect.any(String)]);
    const times = events.map(([time]) => time);
    expect(times).toEqual([...times].sort((a, b) => a - b));
  });

  it.each([
    ['a short session', () => SHORT],
    ['the example session', session],
  ])('shows every line of %s in order', async (_name, text) => {
    const output = shown((await cast(text())).events)
      .join('')
      .replaceAll('\r\n', '\n');
    let from = 0;
    for (const line of text().split('\n')) {
      const at = output.indexOf(line, from);
      expect(at, line).toBeGreaterThanOrEqual(0);
      from = at + line.length;
    }
  });

  it('types a line of the user one character per event', async () => {
    const pieces = shown((await cast(SHORT)).events)
      .filter((data) => data !== '')
      .map((data) => JSON.stringify(data));
    for (const typed of ['hi, you', 'yes'])
      expect(pieces.join(' ')).toContain([...typed].map((char) => JSON.stringify(char)).join(' '));
  });

  it('gives the same text for the example session on every call', async () => {
    expect(await cast(session())).toEqual(await cast(session()));
  });
});
