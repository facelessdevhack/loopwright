import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { listContent } from '../src/core/content.js';
import { createTempGitRepo, readContent, readSkill, runCli } from './helpers.js';

const USER_ONLY = ['flow', 'fix', 'explore'];
const CALLABLE = ['plan', 'test', 'build', 'review', 'done', 'park', 'tidy'];
const ROLES = ['scout', 'tester', 'implementer', 'reviewer'];

const frontmatter = (text: string) => /^---\n([\s\S]*?)\n---/.exec(text)![1]!;
const description = (text: string) => /^description: (.*)$/m.exec(frontmatter(text))![1]!;
const CLAUDE_AND_PI_SETTING = /^disable-model-invocation: true$/m;
const CODEX_SETTING = /^policy:\n(?:[ \t]+.*\n)*?[ \t]+allow_implicit_invocation: false$/m;
const codexFile = (skill: string) => `loopwright-${skill}/agents/openai.yaml`;

describe.each(USER_ONLY)('the %s skill', (skill) => {
  it('can be started only by the user in claude code and pi', () => {
    expect(frontmatter(readSkill(skill))).toMatch(CLAUDE_AND_PI_SETTING);
  });

  it('can be started only by the user in codex', () => {
    expect(listContent('skills')).toContain(codexFile(skill));
    expect(readContent(`skills/${codexFile(skill)}`)).toMatch(CODEX_SETTING);
  });
});

describe.each(CALLABLE)('the %s skill', (skill) => {
  it('stays callable by a loopwright skill and says it is only for loopwright', () => {
    const text = readSkill(skill);
    expect(frontmatter(text)).not.toContain('disable-model-invocation');
    expect(listContent('skills')).not.toContain(codexFile(skill));
    expect(description(text)).toMatch(/\bonly when\b/i);
    expect(description(text)).toMatch(/\bthe user names\b/i);
    expect(description(text)).toMatch(/\bloopwright skill\b/i);
  });
});

it.each(ROLES)('the %s helper is described as only for loopwright skills', (role) => {
  expect(description(readContent(`agents/${role}.md`))).toMatch(/(?<![-\w])only\b[^.]*\bloopwright(['’]s)? skills?\b/i);
});

describe('an install', () => {
  it.each([
    ['in a repository', [] as string[], (repo: string) => repo],
    ['for the user', ['--global', '--force'], (_repo: string, home: string) => home],
  ])('%s keeps the settings that leave starting to the user', (_where, args, rootOf) => {
    const repo = createTempGitRepo();
    const home = mkdtempSync(join(tmpdir(), 'lw-home-'));
    const r = runCli(repo, ['init', ...args], { home });
    expect(r.exitCode, r.stderr).toBe(0);
    const installed = (rel: string) => readFileSync(join(rootOf(repo, home), rel), 'utf8');

    for (const skill of USER_ONLY) {
      expect(frontmatter(installed(`.claude/skills/loopwright-${skill}/SKILL.md`))).toMatch(CLAUDE_AND_PI_SETTING);
      expect(installed(`.agents/skills/${codexFile(skill)}`)).toMatch(CODEX_SETTING);
    }
  });
});
