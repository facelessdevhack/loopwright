import { describe, expect, it } from 'vitest';
import { docPages, readRepoFile } from './helpers.js';
import { SECOND_PASS, secondPassLines } from './second-pass-mentions.js';

const BENCHMARKING = 'docs/benchmarking.md';

describe('docs without the second pass', () => {
  it('no doc outside the benchmarking page mentions two-pass review or the second pass', () => {
    const files = ['README.md', 'CLAUDE.md', ...docPages().filter((file) => file !== BENCHMARKING)];
    expect(secondPassLines(files)).toEqual([]);
  });

  it('the benchmarking answer sheet has no two-pass value', () => {
    const sheet = readRepoFile(BENCHMARKING)
      .split(/^## /m)
      .find((part) => part.startsWith('Answer sheet'));
    expect(sheet).toContain('The one question about the proposal');
    expect(sheet).not.toMatch(SECOND_PASS);
  });

  it('benchmarking keeps the measured numbers and says why the second pass was removed', () => {
    const text = readRepoFile(BENCHMARKING);
    expect(text).toMatch(
      /\| Second pass +\| \$0\.65, 1\.6 min \(10\) +\| no runs +\| 1\.7M tokens, 3\.4 min \(14\) +\|/,
    );
    const why = text
      .split(/\n\s*\n/)
      .filter((part) => /second pass/i.test(part) && /remov/i.test(part))
      .join('\n\n');
    expect(why).toMatch(/\b32\b/);
    expect(why).toMatch(/\b(no|none|zero|0|not one)\b/i);
    expect(why).toMatch(/ordinary|everyday/i);
    expect(why).toMatch(/cost/i);
  });
});
