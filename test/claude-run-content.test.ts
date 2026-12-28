import { describe, expect, it } from 'vitest';
import { lines, readContent, readRepoFile, readSkill } from './helpers.js';
import { sectionOf } from './skill-text.js';

const piSessions = readContent('prompts/pi-sessions.md');
const review = readSkill('review');
const config = readRepoFile('docs/configuration.md');
const SAME_PROMPT = /same prompt/i;
const LIKE_CODEX_REVIEW = /(like|as)\b[^.]*\bcodex[ -]review|Codex as the reviewer/i;
const THROUGH_CLAUDE = /claude-run|`claude` program|through `claude`/;

describe('the pi rules for a helper claude runs', () => {
  it('say to run claude-run with the same prompt when cli is claude', () => {
    expect(lines(piSessions, /claude-run <role>/, '`cli`', '`claude`', SAME_PROMPT)).not.toEqual([]);
  });

  it('say to wait for it like the Codex review', () => {
    expect(piSessions).toMatch(LIKE_CODEX_REVIEW);
  });

  it('say to tell the user the refused commands', () => {
    expect(lines(piSessions, '`denied`', /user/i)).not.toEqual([]);
  });

  it('say to tell the user why a configured model was left out', () => {
    expect(lines(piSessions, '`reason`', /\bmodel\b/, /\btell\b[^.]*\buser\b|\buser\b[^.]*\btold\b/i)).not.toEqual([]);
  });
});

describe('the stage skills for a helper claude runs', () => {
  it.each([
    ['plan', 'scout'],
    ['test', 'tester'],
    ['build', 'implementer'],
    ['review', 'reviewer'],
  ])('%s runs claude-run with the same prompt when cli is claude in pi', (skill, role) => {
    const named = new RegExp(`claude-run (${role}|<role>)`);
    expect(lines(readSkill(skill), named, '`cli`', '`claude`', /\bpi\b/, SAME_PROMPT)).not.toEqual([]);
  });

  it('review does so in a Codex session too', () => {
    expect(lines(review, /claude-run (reviewer|<role>)/, '`cli`', /Codex/, SAME_PROMPT)).not.toEqual([]);
  });

  // A Codex session does not read the pi rules.
  it('review says for Codex to wait like the Codex review and to tell the user the refused commands', () => {
    const rules = review + sectionOf(readSkill('flow'), 'Helper models');
    expect(lines(rules, /claude-run/, LIKE_CODEX_REVIEW)).not.toEqual([]);
    expect(lines(rules, '`denied`', /user/i)).not.toEqual([]);
  });

  it('review runs a call the Codex sandbox stopped claude in again outside it, before any rule for its result', () => {
    const rule = lines(
      review.replaceAll('. ', '.\n'),
      /Codex/,
      'claude auth status failed',
      '`brief`',
      '`claude-run`',
      /outside the sandbox/i,
      /approv/i,
      /\bbefore\b.*cannot run/i,
      /\bbefore\b.*fallback/i,
      /\bbefore\b.*\bskip/i,
    );
    expect(rule).not.toEqual([]);
  });

  it('plan passes the named scout model and the profile to claude-run', () => {
    expect(readSkill('plan')).toMatch(/claude-run (scout|<role>)(?=[^\n]*--name)(?=[^\n]*--profile)/);
  });

  it('review holds no hand-built claude -p command', () => {
    expect(review).not.toMatch(/claude -p\b/);
    expect(review).not.toContain('--allowedTools');
  });

  it('review runs the extra Claude pass with claude-run on the model of crossAgentReviewer.claude', () => {
    const pass = review.split('**Cross-agent pass**')[1]!.split(/\n\d+\. /)[0]!;
    expect(lines(pass, /claude-run reviewer\b/, '--name', 'crossAgentReviewer.claude')).not.toEqual([]);
  });
});

describe('docs/configuration.md on Claude models in pi', () => {
  const inPi = sectionOf(config, 'Helper models in pi');

  it('says that a Claude subscription does not work inside pi and names both ways to use Claude models', () => {
    const limit = lines(inPi, /subscription/i, /\bpi\b/);
    expect(limit.join('\n')).toMatch(/(not|n't) work (in|inside) pi/i);
    expect(inPi).toMatch(/API key/);
    expect(inPi).toMatch(THROUGH_CLAUDE);
    expect(inPi).not.toMatch(/so this needs a Claude API key/);
  });

  it('names the claude program for Claude names a task gives in pi', () => {
    const [row] = lines(sectionOf(config, 'Models for one task'), /^\| pi \|/);
    expect(row).toMatch(THROUGH_CLAUDE);
  });
});
