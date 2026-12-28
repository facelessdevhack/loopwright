import { describe, expect, it } from 'vitest';
import { PROFILE_NAMES } from '../src/core/profiles.js';
import { docSection, tableRows } from './docs-text.js';
import { runCli } from './helpers.js';

const rows = tableRows(docSection('docs/installation.md', 'Flags'));

describe('flag table of the installation page', () => {
  it('has a row for every flag in the help text', () => {
    const help = runCli(process.cwd(), ['--help']).stdout;
    const flags = [...help.matchAll(/^\s+(?:(-\w), )?(--[\w-]+)/gm)].flatMap(([, short, long]) =>
      short ? [short, long!] : [long!],
    );
    expect(flags).toEqual(expect.arrayContaining(['--profile', '-v', '-h']));
    const listed = rows.map(([cell]) => cell).join(' ');
    expect(flags.filter((flag) => !new RegExp(`(?<![\\w-])${flag}(?![\\w-])`).test(listed))).toEqual([]);
  });

  it('says which profiles there are, what keeps the choice and where they are explained', () => {
    const [, effect] = rows.find(([cell]) => cell!.startsWith('`--profile <name>`'))!;
    for (const name of PROFILE_NAMES) expect(effect).toContain(`\`${name}\``);
    expect(effect).toMatch(/`update` keeps the recorded profile/);
    expect(effect).toMatch(/`init` again without the flag goes back to `balanced`/);
    expect(effect).toContain('](configuration.md#effort-profiles)');
  });
});
