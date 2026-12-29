import { describe, expect, it } from 'vitest';
import { lines, readSkill } from './helpers.js';
import { itemsOf, sectionOf } from './skill-text.js';

const step = (needle: RegExp) =>
  itemsOf(sectionOf(readSkill('flow'), 'Pause and continue')).find((item) => needle.test(item)) ?? '';

describe('the choice to commit to a working branch before a pause', () => {
  const choice = step(/^- Commit them to a working branch/);

  it('reads the reason of commit --check, which always exits 0', () => {
    expect(choice).toMatch(/commit --check`: it always exits 0 and prints only `branch` and `reason`/);
  });

  it('has a branch name to propose before it asks', () => {
    expect(choice).toMatch(/name for a new working branch[^\n]*Put that branch[^\n]*into the question/);
    expect(choice).toMatch(/`reason` was not null, run [^\n]*branch <name>/);
  });
});

describe('the Gates rule of the flow skill', () => {
  it('allows the commit the user approves under Pause', () => {
    const gates = sectionOf(readSkill('flow'), 'Gates: stop and wait for the user');

    expect(lines(gates, /Commit only through [^\n]*the commit under "Pause", after the user approves/)).not.toEqual([]);
  });
});

describe('the question after a continued task finds new work', () => {
  it('offers to leave it out only when continue says it can, and says why otherwise', () => {
    expect(lines(readSkill('flow'), /only when `continue` printed `canLeaveOut`, leave it out/)).not.toEqual([]);
    expect(lines(readSkill('flow'), /Without `canLeaveOut`, say[^\n]*commits of its own/)).not.toEqual([]);
  });

  it('leaves it out with move-base, which keeps an open question', () => {
    expect(lines(readSkill('flow'), /Leave it out → run [^\n]*move-base --reason[^\n]*open question stay/)).not.toEqual(
      [],
    );
  });
});
