import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { contentRoot } from '../src/core/content.js';
import { lines, readSkill } from './helpers.js';
import { secondPassLines } from './second-pass-mentions.js';

const names = (folder: string) => readdirSync(join(contentRoot(), folder));

describe('shipped files without the second pass', () => {
  it('no skill, agent file, prompt or glossary copy mentions the two-pass setting or the second pass', () => {
    const files = [
      ...names('skills').map((skill) => `content/skills/${skill}/SKILL.md`),
      ...names('agents').map((file) => `content/agents/${file}`),
      ...names('prompts').map((file) => `content/prompts/${file}`),
      'GLOSSARY.md',
    ];
    expect(secondPassLines(files)).toEqual([]);
  });
});

describe('the passes of the Review skill', () => {
  const passes = readSkill('review').split('\n## Passes\n')[1]!.split('\n## ')[0]!;

  it('go from the blind pass or change review straight to the cross-agent pass, numbered without a gap', () => {
    const steps = [...passes.matchAll(/^(\d+)\. (?:\*\*([^*]+)\*\*)?/gm)];
    expect(steps.map(([, number, title]) => [number, title])).toEqual([
      ['1', undefined],
      ['2', 'Blind pass.'],
      ['3', 'Cross-agent pass'],
      ['4', undefined],
    ]);
  });

  it('refer to later steps by their new numbers', () => {
    expect(lines(passes, '**Picked minor findings.**')[0]).toMatch(/skip (?:step 3\b|the cross-agent pass)/);
    expect(lines(passes, 'missing starting context')[0]).toContain('missing starting context (step 4)');
  });
});
