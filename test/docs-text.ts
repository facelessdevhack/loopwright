import { expect } from 'vitest';
import { readRepoFile } from './helpers.js';
import { sectionOf } from './skill-text.js';

/** The body of a `## ` section of a docs page; fails by name when the page does not have it. */
export const docSection = (file: string, heading: string): string => {
  const text = readRepoFile(file);
  expect(text, `${file} has the section`).toContain(`\n## ${heading}\n`);
  return sectionOf(text, heading);
};

const FENCED = /^```(\w*)\n([\s\S]*?)^```$/gm;

export const fencedBlocks = (text: string): { language: string; body: string }[] =>
  [...text.matchAll(FENCED)].map(([, language, body]) => ({ language: language!, body: body! }));

/** The heading lines of a page, `#` marks included; a comment in a code block is not a heading. */
export const headingsOf = (text: string): string[] => text.replace(FENCED, '').match(/^#{1,6} .+$/gm) ?? [];

/** The cells of each table row, header first, without the separator row. */
export const tableRows = (text: string): string[][] =>
  (text.match(/^\|.*\|$/gm) ?? [])
    .filter((row) => !/^[|\s:-]+$/.test(row))
    .map((row) =>
      row
        .slice(1, -1)
        .split('|')
        .map((cell) => cell.trim()),
    );
