import { statSync } from 'node:fs';
import { posix } from 'node:path';
import { expect, it } from 'vitest';
import { headingsOf } from './docs-text.js';
import { readRepoFile, repoPath } from './helpers.js';

// https://github.com/Flet/github-slugger (how GitHub makes a heading's anchor)
const anchorOf = (heading: string) =>
  heading
    .replace(/^#+ /, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s_-]/gu, '')
    .replaceAll(' ', '-');

const leadsSomewhere = (page: string, target: string): boolean => {
  const [path, anchor] = target.split('#');
  const file = path ? posix.join(posix.dirname(page), path) : page;
  const isFile = statSync(repoPath(file), { throwIfNoEntry: false })?.isFile() ?? false;
  return isFile && (!anchor || headingsOf(readRepoFile(file)).map(anchorOf).includes(anchor));
};

it('every relative link and image of the README and the support page leads to a file and heading that exist', () => {
  const broken = ['README.md', 'docs/support.md'].flatMap((page) =>
    [...readRepoFile(page).matchAll(/(?:\]\(|(?:src|href)=")([^)"\s]+)/g)]
      .map(([, target]) => target!)
      .filter((target) => !/^[a-z]+:/i.test(target) && !leadsSomewhere(page, target))
      .map((target) => `${page}: ${target}`),
  );
  expect(broken).toEqual([]);
});

it.each([
  ['docs/workflow.md', '../README.md#how-it-works'],
  ['docs/installation.md', '../README.md#quick-start'],
])('the link from %s to %s still finds its heading', (page, target) => {
  expect(readRepoFile(page)).toContain(`](${target})`);
  expect(leadsSomewhere(page, target)).toBe(true);
});
