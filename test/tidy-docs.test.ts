import { describe, expect, it } from 'vitest';
import { lines, readRepoFile, readSkill } from './helpers.js';
import { sectionOf } from './skill-text.js';

const STOP_LIST = 'Where loopwright stops and waits for you';
const workflow = readRepoFile('docs/workflow.md');

describe('loopwright-tidy docs', () => {
  it('the README commands table has a row for it', () => {
    expect(lines(readRepoFile('README.md'), /^\|\s*`\/loopwright-tidy`\s*\|\s*\S/)).toHaveLength(1);
  });

  it('the installation doc lists it with the installed skills', () => {
    expect(readRepoFile('docs/installation.md')).toMatch(/loopwright-\{[^}]*\btidy\b[^}]*\}/);
  });

  it('the workflow doc has a section about it', () => {
    const sections = workflow.split(/^## /m).slice(1);
    expect(
      sections.filter((section) => !section.startsWith(STOP_LIST) && section.includes('`/loopwright-tidy`')),
    ).not.toEqual([]);
  });

  it('the enforcement doc names it', () => {
    expect(readRepoFile('docs/enforcement.md')).toContain('/loopwright-tidy');
  });

  it('the dogfood checklist has a check for it', () => {
    expect(lines(readRepoFile('docs/dogfood-checklist.md'), /^- \[ \] /, '/loopwright-tidy')).not.toEqual([]);
  });

  it('the flow skill names it next to the other skills outside the loop', () => {
    expect(sectionOf(readSkill('flow'), 'Run')).toContain('/loopwright-tidy');
  });
});

describe.each([
  ['the gates of the flow skill', () => sectionOf(readSkill('flow'), 'Gates: stop and wait for the user')],
  ['the stop list of the workflow doc', () => sectionOf(workflow, STOP_LIST)],
])('%s', (_name, list) => {
  it('names the approval question of loopwright-tidy', () => {
    expect(lines(list(), /^- /, 'loopwright-tidy', /\bapprove\b|\bapproval\b/i, /\b(list|entries)\b/i)).not.toEqual([]);
  });

  it('names the offer of loopwright-tidy at Done', () => {
    expect(lines(list(), /^- /, 'loopwright-tidy', /\bDone\b/, /\boffers?\b/i)).not.toEqual([]);
  });
});
