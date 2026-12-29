import { describe, expect, it } from 'vitest';
import { docSection, fencedBlocks } from './docs-text.js';
import { clauses, lines, readRepoFile, sentences } from './helpers.js';

const CHANGES_ONLY = /changed lines|change review|changes since|what changed|only the changes|changes only/i;
const OTHER_GO_BACK = /\b(other|another)\b[^.]{0,30}(go(es|ing)?[- ]back|return)/i;
const FULL = /full (review|one)/i;

const otherGoBackRule = (text: string) => sentences(text).filter((s) => OTHER_GO_BACK.test(s) && FULL.test(s));

const workflow = docSection('docs/workflow.md', 'Review, step by step');
const diagram = fencedBlocks(workflow)
  .find((b) => b.language === 'mermaid')!
  .body.replace(/<br\/?>/g, ' ');

describe('the review after picked minor findings in the docs', () => {
  it('looks at the changed lines in the workflow diagram, and other go-backs lead to a full review', () => {
    expect(lines(diagram, 'pick -- "some"')[0]).toMatch(CHANGES_ONLY);
    const fullReview = lines(diagram, /full review/i);
    expect(fullReview).not.toEqual([]);
    for (const node of fullReview) expect(node).toMatch(/\bother\b|except|unless|picked/i);
  });

  it('looks at the changed lines after the return to Test in the workflow text', () => {
    const picks = workflow.split('\n\n').find((p) => p.includes('`🔒 [locked-test]`'))!;
    expect(sentences(picks).filter((s) => /locked test|\bTest\b/.test(s) && CHANGES_ONLY.test(s))).not.toEqual([]);
    expect(picks).not.toMatch(/that review a full one/);
  });

  it('is followed in the workflow text by a full review after every other go-back to Plan or Test', () => {
    expect(otherGoBackRule(workflow).filter((s) => /Plan/.test(s) && /Test/.test(s))).not.toEqual([]);
    expect(workflow).not.toMatch(/after any go-back[^.]*full review/);
  });

  it('is described on the enforcement page, with a full review after every other go-back', () => {
    const enforcement = readRepoFile('docs/enforcement.md');
    expect(
      lines(enforcement, /minor finding/i, /(back|return(s|ed|ing)?) to Test\b|`reopen test`/i, CHANGES_ONLY),
    ).not.toEqual([]);
    expect(otherGoBackRule(enforcement)).not.toEqual([]);
  });

  it('is on the manual checklist, with a full review after every other go-back', () => {
    const checklist = readRepoFile('docs/dogfood-checklist.md');
    const [item] = lines(checklist, /^- \[ \] Minor review findings/);
    expect(item).toMatch(/locked test/);
    expect(item).toMatch(CHANGES_ONLY);
    expect(clauses(item!).filter((c) => FULL.test(c) && !OTHER_GO_BACK.test(c))).toEqual([]);
    expect(otherGoBackRule(checklist)).not.toEqual([]);
  });
});
