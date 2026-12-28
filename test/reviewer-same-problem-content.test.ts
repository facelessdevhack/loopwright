import { describe, expect, it } from 'vitest';
import { lines, readContent, readSkill } from './helpers.js';
import { sectionOf } from './skill-text.js';

const reviewer = readContent('prompts/reviewer.md');

/** The first Procedure line about the same problem, with the deeper-indented lines under it. */
function rule(): string {
  const all = sectionOf(reviewer, 'Procedure').split('\n');
  const start = all.findIndex((l) => /same problem/i.test(l));
  expect(start, 'a Procedure line about the same problem').toBeGreaterThan(-1);
  const indent = (l: string) => l.search(/\S/);
  const rest = all.slice(start + 1);
  const end = rest.findIndex((l) => indent(l) <= indent(all[start]!));
  return [all[start], ...(end < 0 ? rest : rest.slice(0, end))].join('\n');
}

const sentences = (...needles: RegExp[]) =>
  rule()
    .split(/(?<=\.)\s+|\n/)
    .filter((s) => needles.every((n) => n.test(s)));

describe('a problem the reviewer finds in several places', () => {
  it('is looked for in the rest of the change before it is reported', () => {
    const line = rule().split('\n')[0]!;
    expect(line).toMatch(/\brest of the change\b|\b(elsewhere|anywhere else) in the change\b/i);
    expect(line).toMatch(/\bbefore\b[^.]{0,30}\breport/i);
  });

  it('is looked for in every other changed file, also one not opened yet', () => {
    const line = rule().split('\n')[0]!;
    expect(line).toMatch(/\b(every|each|all)\b[^.]{0,20}\bchanged files?\b/i);
    expect(line).toMatch(/\bnot (yet )?(opened|read)\b|\bunopened\b/i);
  });

  it('is looked for with blocking, undecided and minor findings alike', () => {
    expect(rule().split('\n')[0]).toMatch(
      /\b(every|each|any|all)\b[^.]{0,25}\b(kinds?|findings?|candidates?)\b|blocking\b.*\bundecided\b.*\bminor\b/i,
    );
  });

  it('is reported as one finding', () => {
    expect(rule()).toMatch(/\bone finding\b/i);
  });

  it('has its first place as `location`', () => {
    expect(rule()).toMatch(/`location`[^.;]{0,40}\bfirst\b|\bfirst\b[^.;]{0,40}`location`/i);
  });

  it('has every other place listed as `path:line` in `proof`', () => {
    expect(sentences(/`proof`/, /`path:line`/, /\b(every|all|each)\b[^.]{0,20}\b(other|further)\b/i)).not.toEqual([]);
  });
});

describe('places the reviewer keeps in separate findings', () => {
  const apart = /\b(two|separate|apart|own|one (finding )?(each|per))\b/i;

  it('are those inside locked tests and those outside them', () => {
    expect(sentences(/\blocked tests?\b/i, /\b(outside|others?|rest)\b/i, apart)).not.toEqual([]);
  });

  it('are each changed, missing, re-locked or unlocked locked test', () => {
    expect(sentences(/\bchanged\b/i, /\bmissing\b/i, /\bre-?locked\b/i, /\bunlocked\b/i, apart)).not.toEqual([]);
  });

  it('are those that need different handling, such as a blocking one and a minor one', () => {
    expect(sentences(/\bhandl\w*|\bone blocks\b|\bonly (a )?minor\b/i, apart)).not.toEqual([]);
  });
});

describe('the same problem in a change review', () => {
  const changeReview = sectionOf(reviewer, 'Change review (round 2 or later)');
  const found = () => lines(changeReview, /same problem/i).join('\n');

  it('is looked for in the whole change', () => {
    expect(found()).toMatch(/\b(whole|rest of the) (change|diff)\b/i);
  });

  it('is looked for only when found in the lines that review judges, and nothing else joins the review', () => {
    expect(found()).toMatch(/\bonly\b[^.]{0,80}(\bjudg|\bchanged lines\b|review-diff)/i);
    expect(changeReview).toMatch(
      /do not review again\b[^\n]*`review-diff` does not show|\b(everything|anything|nothing) else\b[^\n]*review-diff/i,
    );
  });
});

describe('the Review skill and a finding with several places', () => {
  const outcome = sectionOf(readSkill('review'), 'Outcome');
  const everyPlace = /\b(every|all|each)\b[^.;]{0,30}\bplaces?\b|\bplaces\b[^.;]{0,20}\b(every|all|each)\b/i;

  it.each([
    ['shows the user every place of a minor finding', /minor findings as one list/i],
    ['shows the user every place of an undecided finding', /Only \*\*Undecided\*\* left/],
    ['names every place in the work item of a picked finding', /Picked, outside locked tests/],
  ])('%s', (_name, step) => {
    const [line] = lines(outcome, step);
    expect(line).toMatch(everyPlace);
  });
});
