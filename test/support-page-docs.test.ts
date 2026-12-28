import { describe, expect, it } from 'vitest';
import { docSection, tableRows } from './docs-text.js';
import { lines, readRepoFile } from './helpers.js';

describe('README support section', () => {
  it('states the status of each tool in at most three lines, without a table', () => {
    const support = docSection('README.md', 'Support');
    for (const phrase of ['Tested on Claude Code', 'active development', 'work in progress'])
      expect(support).toContain(phrase);
    expect(support.split('\n').filter((line) => line.trim() !== '').length).toBeLessThanOrEqual(3);
    expect(tableRows(support)).toEqual([]);
  });

  it.each(['Support', 'Learn more'])('links the support page under %s', (heading) => {
    expect(docSection('README.md', heading)).toContain('](docs/support.md');
  });
});

describe('support page', () => {
  const page = () => readRepoFile('docs/support.md');

  it('compares the features in Claude Code, Codex and pi', () => {
    const [header, ...rows] = tableRows(page());
    expect(header!.slice(1)).toEqual(['Claude Code', 'Codex', 'pi']);
    expect(rows.map(([feature]) => feature)).toEqual(
      [
        'Skills install',
        'Subagents',
        'Hook enforcement',
        'Plain-words rules',
        'Structured questions',
        'Codex as the reviewer',
        'Cross-agent review',
        'Global install',
      ].map((feature) => expect.stringMatching(new RegExp(`^${feature}`))),
    );
  });

  it('names the question check as a Claude Code protection', () => {
    const [feature, claudeCode, codex, pi] = tableRows(page()).find(([cell]) => cell!.startsWith('Hook enforcement'))!;
    expect(`${feature} ${claudeCode}`).toMatch(/question check/i);
    expect(`${codex} ${pi}`).not.toMatch(/question check/i);
  });

  it('says how to start in pi, from which version and with which extension', () => {
    expect(page()).toContain('/skill:loopwright-flow');
    expect(lines(page(), /\bpi\b/, '1.11.0')).not.toEqual([]);
    expect(page()).toContain('https://github.com/xuansontrinh/pi-extensions');
  });

  it('says which Codex version ran single helpers and that no whole task has run there', () => {
    expect(page()).toContain('0.179.0');
    expect(page()).toMatch(/no whole task has (?:yet )?(?:been )?run in a real Codex session/i);
  });

  it('links its neighbor pages relative to docs/', () => {
    expect(page()).toContain('](enforcement.md#pi-protections-wip)');
    expect(page()).toContain('](configuration.md#helper-models-in-pi-wip)');
    expect(page()).not.toContain('](docs/');
  });
});
