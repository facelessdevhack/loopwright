import { lines, readRepoFile } from './helpers.js';

export const SECOND_PASS =
  /two-pass|second(?: review)? pass|pass second|\|second|👀|checks twice|checks the change twice|pass prints the implementer report/i;

export const secondPassLines = (files: string[]) =>
  files.flatMap((file) => lines(readRepoFile(file), SECOND_PASS).map((line) => `${file}: ${line}`));
