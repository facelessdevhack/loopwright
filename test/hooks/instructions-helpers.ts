import { expect } from 'vitest';
import { writeFiles } from '../check-cost-helpers.js';
import { makeBareRepo, runLw } from './helpers.js';

export interface SizedFile {
  path: string;
  bytes: number;
}

/** What `lw.mjs instructions` prints, as JSON; every path is relative to the repository root, with forward slashes. */
export interface InstructionsReport {
  tools: Record<'claude' | 'codex' | 'junie' | 'pi', { files: SizedFile[]; total: number; limitsPassed: string[] }>;
  linkedDocs: SizedFile[];
  candidates: {
    kind: 'missing path' | 'missing npm script' | 'repeated entry';
    file: string;
    line: number;
    text: string;
  }[];
}

/** A repository without .loopwright/ that holds `files`. */
export function repoWith(files: Record<string, string>): string {
  const repo = makeBareRepo();
  writeFiles(repo, files);
  return repo;
}

export function instructions(repo: string, env?: Record<string, string>): InstructionsReport {
  const r = runLw(repo, ['instructions'], undefined, env);
  expect(r.code, r.stderr).toBe(0);
  return JSON.parse(r.stdout);
}
