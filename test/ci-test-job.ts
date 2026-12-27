import { readRepoFile } from './helpers.js';

export const CI = readRepoFile('.github/workflows/ci.yml');

/** The text of the job `test` in ci.yml, without comment lines. */
export const testJob = CI.slice(CI.indexOf('\n  test:'))
  .split('\n')
  .filter((l) => !/^\s*#/.test(l))
  .join('\n');
export const steps = testJob
  .slice(testJob.indexOf('    steps:'))
  .split(/\n(?=      - )/)
  .slice(1);
export const testStep = () => steps.findIndex((s) => /run: .*--shard/.test(s));
