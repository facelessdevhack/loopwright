import { spawnSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import { docSection } from './docs-text.js';
import { lines, readContent, readRepoFile, repoPath } from './helpers.js';
import { MODES, piTarget } from './pi-install-helpers.js';

const TASKCREW = 'https://github.com/xuansontrinh/pi-extensions/tree/main/taskcrew';
const EVENT = '`subagents:capabilities`';

function expectAdvice(text: string) {
  expect(text).toMatch(/extension that starts/);
  expect(text).toContain('tested with TaskCrew');
  expect(text).toContain(TASKCREW);
  expect(text).toMatch(/another \w+ works too when it loads the `extensions` an agent file lists and confirms/);
  expect(text).toContain(EVENT);
  // The event keeps its name; no extension is called by it.
  expect(text.replaceAll(EVENT, '')).not.toMatch(/`subagents`|as subagents\b/);
}

describe('the pi line of the install summary', () => {
  it.each(MODES)('names TaskCrew and what another extension needs, on one line, in %s mode', (mode) => {
    const [line, ...more] = lines(piTarget(mode).run(['init']), 'pi: start the workflow');
    expect(more).toEqual([]);
    expectAdvice(line!);
  });
});

describe('the pi rules on the extension that starts helpers', () => {
  const rules = readContent('prompts/pi-sessions.md');

  it('say which extension to install when no tool starts helpers', () => {
    expectAdvice(lines(rules, 'The session has no tool for that').join('\n'));
  });

  it('name the event in the fix for unconfirmed helpers', () => {
    const [fix = ''] = lines(rules, '`helpers-unconfirmed` →');
    expect(fix.split('`helpers-unconfirmed` →')[1]!.split(';')[0]).toContain(EVENT);
  });

  it('name no tool or command of TaskCrew', () => {
    expect(rules.replaceAll(TASKCREW, '')).not.toMatch(/`subagent`|\/taskcrew/);
  });
});

describe('links to the extension', () => {
  it('leave none to its old folder in a tracked file', () => {
    const found = spawnSync(
      'git',
      [
        'grep',
        '-nIE',
        'pi-extensions/(blob|tree)/main/subagents',
        '--',
        'content',
        'src',
        'docs',
        'scripts',
        'test',
        'README.md',
        'CLAUDE.md',
      ],
      { cwd: repoPath('.'), encoding: 'utf8' },
    );
    expect(found.stdout).toBe('');
    // 1 is git grep's "no match"; anything else means it did not search.
    expect(found.status).toBe(1);
  });

  it.each([
    ['content/pi/helper-files.mjs', 'Agent profiles, Require Pi extensions'],
    ['content/pi/protections.mjs', 'Require Pi extensions'],
    ['src/core/targets.ts', 'Agent profiles'],
    ['src/generate/agents.ts', 'Agent profiles'],
    ['test/pi-agents.test.ts', 'Agent profiles'],
    ['test/pi-helper-files.test.ts', 'Agent profiles'],
    ['test/pi-session-helpers.ts', 'Require Pi extensions'],
  ])('in %s go to the TaskCrew README and cite its current sections', (file, sections) => {
    const links = lines(readRepoFile(file), /^\s*(\/\/|\*|\/\*\*).*github\.com\/xuansontrinh\/pi-extensions/);
    const cited = links.map((link) => link.match(/pi-extensions\/blob\/main\/taskcrew\/README\.md \(([^):]*)/)?.[1]);
    expect(cited).toEqual([sections]);
  });
});

describe('the manual pi test', () => {
  const section = docSection('docs/dogfood-checklist.md', 'pi');

  it('says where TaskCrew shows the model and effort of a helper', () => {
    const [scout = ''] = lines(section, 'the scout starts as');
    expect(scout).toContain('TaskCrew shows the model and the effort (its thinking level)');
    expect(scout).toContain('in its task inspector (`/taskcrew`)');
    expect(scout).toContain('in the results in the chat once the helpers finish');
    expect(scout).not.toMatch(/above the editor/);
  });

  it('asks for any extension that starts helpers', () => {
    expect(lines(section, 'You need pi').join('\n')).toContain('an extension that starts helpers, such as TaskCrew');
  });

  it('says to install the dependencies of the extension before the check', () => {
    const [before] = section.split('npm run check:pi --');
    expect(before).toMatch(/install the extension's dependencies before the check/i);
  });
});

it('the enforcement reference says the approval of helper agents is particular to TaskCrew', () => {
  const [approval = ''] = lines(docSection('docs/enforcement.md', 'pi protections'), /\bapprove\b/, 'TaskCrew');
  expect(approval).toContain('how TaskCrew does it, and another extension may differ');
});
