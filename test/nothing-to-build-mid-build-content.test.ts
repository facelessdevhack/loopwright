import { describe, expect, it } from 'vitest';
import { docSection } from './docs-text.js';
import { lines, readRepoFile, readSkill } from './helpers.js';
import { sectionOf } from './skill-text.js';

const MID_BUILD = /\bmiddle of (a )?Build\b|\bmid-Build\b|\b(during|from|in) (a |that )?Build\b|\bwhile Build\b/i;
const TO_TEST = /\b(back|go-back|return(s|ed)?) to Test\b/i;
const ALL_DONE = /\b(every|all)\b[^.;]{0,30}\bwork items?\b[^.;]{0,30}\bdone\b|\bno work item\b[^.;]{0,20}\bopen\b/i;

describe('the Build skill after a locked test is corrected in the middle of Build', () => {
  const steps = sectionOf(readSkill('build'), 'Steps');
  const decision = () => lines(steps, '`nothingToBuild`')[0]!;

  it('names both cases of `nothingToBuild`: picked minor findings in locked tests, and that go-back', () => {
    expect(decision()).toMatch(/\bminor findings?\b[^.]*\blocked test/i);
    expect(decision()).toMatch(TO_TEST);
    expect(decision()).toMatch(MID_BUILD);
    expect(decision()).toMatch(ALL_DONE);
  });

  it.each([
    ['the slice being built', '`--slice S<n>`', /\bslice being built\b/i],
    ['whole-branch work', '`--slice whole`', /\bwhole[- ]branch\b/i],
  ])('gives the work item of a failed check the slice of %s', (_name, flag, scope) => {
    const [step] = lines(steps, /\bcheck fails\b/i, 'add work-item');
    const clauses = step!.split(/[.;,]\s+| and /);
    expect(clauses.filter((c) => c.includes(flag) && scope.test(c))).not.toEqual([]);
  });
});

describe('docs on a locked test corrected in the middle of Build', () => {
  it('the enforcement doc says when `brief implementer` has `nothingToBuild` after that go-back', () => {
    const found = lines(docSection('docs/enforcement.md', 'State output'), '`nothingToBuild`').join('\n');
    expect(found).toMatch(TO_TEST);
    expect(found).toMatch(MID_BUILD);
    expect(found).toMatch(/\b(re-?)?lock(ed)?\b[^.]{0,20}\bunlock(ed)?\b|\blocked again\b|\bre-?locked\b/i);
    expect(found).toMatch(/\bwork items?\b/i);
  });

  it('the enforcement doc no longer says the field is left out after any second return to Test', () => {
    expect(readRepoFile('docs/enforcement.md')).not.toMatch(/\bafter a second return to Test\s*[,.]/i);
  });

  it('the workflow doc says Build then runs the checks without the implementer', () => {
    const found = lines(
      readRepoFile('docs/workflow.md'),
      TO_TEST,
      MID_BUILD,
      /\blocked test\b/i,
      /\bchecks\b[^.]{0,60}\bwithout\b[^.]{0,20}\bimplementer\b|\bwithout\b[^.]{0,20}\bimplementer\b[^.]{0,60}\bchecks\b/i,
    );
    expect(found).not.toEqual([]);
  });

  it('the workflow doc says a finding names every place of the same problem', () => {
    const found = lines(
      readRepoFile('docs/workflow.md'),
      /\bsame problem\b/i,
      /\b(every|all|each)\b[^.]{0,30}\bplaces?\b/i,
      /\b(findings?|reviewer)\b/i,
    );
    expect(found).not.toEqual([]);
  });

  it('the dogfood checklist has a step that tries it', () => {
    const found = lines(
      readRepoFile('docs/dogfood-checklist.md'),
      /^- \[ \] /,
      TO_TEST,
      MID_BUILD,
      /\blocked test\b/i,
      /\b(no|without( starting)?( the| an)?|does not start( the)?) implementer\b/i,
    );
    expect(found).not.toEqual([]);
  });
});
