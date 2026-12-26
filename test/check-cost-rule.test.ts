import { describe, expect, it } from 'vitest';
import { lines, readRepoFile } from './helpers.js';

// Codex reads only this much of the file: https://learn.chatgpt.com/docs/agent-configuration/agents-md (project_doc_max_bytes, 32 KiB by default)
const CODEX_LIMIT = 32_768;

describe('the rule for the cost check in CLAUDE.md', () => {
  const start = Buffer.from(readRepoFile('CLAUDE.md')).subarray(0, CODEX_LIMIT).toString();
  const rule = lines(start, 'npm run check:cost', 'before Review').join('\n');

  it.each([
    ['runs before Review for every change under content/', /every change under `content\/`/],
    ['asks to explain growth in the pull request', /\bexplain\b.*\b(growth|grew|grows)\b.*\bpull request\b/i],
    ['asks for the benchmark with a model when wording may affect reasoning', /\bbenchmark\b.*\bwith a model\b/i],
    ['names wording changes that may affect reasoning', /\bwording\b.*\breasoning\b/i],
  ])('%s', (_name, words) => {
    expect(rule).toMatch(words);
  });
});
