#!/usr/bin/env node
// Time report of one CI run, and an issue while runs on main stay slow; run by .github/workflows/ci-times.yml.
// Prints the report as Markdown. Reads GitHub through gh.
//
// Usage: node scripts/ci-times.mjs <run id>
import { execFileSync } from 'node:child_process';
import { realpathSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { stripVTControlCharacters } from 'node:util';

const LIMIT_MINUTES = 8;
// This many runs of main in a row over the limit, so that one slow GitHub machine is not enough.
const SLOW_RUNS = 3;
const SLOWEST_FILES = 10;
const PAGE = 'docs/ci-test-times.md';
const ALLOW_COLORS = '--allow-escape-sequences';
const TITLE = `CI is slow: the slowest job takes more than ${LIMIT_MINUTES} minutes`;
// Finds the issue this script opened before, also after someone renamed it.
const MARKER = '<!-- ci-times -->';
// vitest's line for a finished test file, as a job log holds it: time of the line, sign, path, test count, duration.
const TEST_FILE = /^\S+Z +\S +(\S+\.test\.\w+) \(\d+ tests?[^)]*\) (\d+)ms/gm;

const duration = (seconds) => {
  const s = Math.round(seconds);
  return s < 60 ? `${s} s` : `${Math.floor(s / 60)} min ${s % 60} s`;
};

// -Infinity: a job is named also when every job took zero seconds.
const slowestJob = (jobs) => jobs.reduce((a, b) => (b.seconds > a.seconds ? b : a), { seconds: -Infinity });
const isSlow = (job) => job.seconds > LIMIT_MINUTES * 60;

/** The Markdown report of a run: `{ url, jobs: [{ name, seconds, log }] }`. */
export function report({ url, jobs }) {
  const job = slowestJob(jobs);
  // A test file runs on each system and Node version; its slowest run counts.
  const files = new Map();
  for (const { log } of jobs) {
    for (const [, file, ms] of stripVTControlCharacters(log).matchAll(TEST_FILE)) {
      files.set(file, Math.max(Number(ms), files.get(file) ?? 0));
    }
  }
  const slowest = [...files].sort(([, a], [, b]) => b - a).slice(0, SLOWEST_FILES);
  return [
    '## CI time report',
    '',
    `The slowest job of [this run](${url}), **${job.name}**, took ${duration(job.seconds)}: ` +
      `${isSlow(job) ? 'over' : 'within'} the limit of ${LIMIT_MINUTES} minutes.`,
    '',
    isSlow(job)
      ? `What to do: read "When to look again" in ${PAGE}, then speed up the slowest test files or split the tests again.`
      : `What to do: nothing. ${PAGE} holds the timings and how CI watches its speed.`,
    ...(slowest.length
      ? [
          '',
          '### Slowest test files',
          '',
          '| Test file | Time |',
          '|---|---|',
          ...slowest.map(([file, ms]) => `| ${file} | ${duration(ms / 1000)} |`),
        ]
      : []),
    '',
  ].join('\n');
}

// With stderr piped, the message of a failed call holds what gh printed there.
const gh = (args, input) =>
  execFileSync('gh', args, { encoding: 'utf8', input, maxBuffer: 64 * 1024 * 1024, stdio: 'pipe' });
// gh fills in {owner} and {repo} from the checkout.
const actions = (path) => gh(['api', `repos/{owner}/{repo}/actions/${path}`]);

/** The log of a job. Newer versions of gh refuse its color codes without an option that older ones do not know. */
function logOf(jobId) {
  const path = `repos/{owner}/{repo}/actions/jobs/${jobId}/logs`;
  try {
    return gh(['api', path]);
  } catch (e) {
    if (!e.message.includes(ALLOW_COLORS)) throw e;
    return gh(['api', ALLOW_COLORS, path]);
  }
}

const jobsOf = (runId) =>
  JSON.parse(actions(`runs/${runId}/jobs?per_page=100`)).jobs.map((job) => ({
    id: job.id,
    name: job.name,
    conclusion: job.conclusion,
    seconds: (Date.parse(job.completed_at) - Date.parse(job.started_at)) / 1000,
  }));

/** Opens or updates the issue when the last runs of main were all over the limit. */
function reportSlowMain(latestReport) {
  const { workflow_runs: runs } = JSON.parse(
    actions(`workflows/ci.yml/runs?branch=main&event=push&status=completed&per_page=${SLOW_RUNS}`),
  );
  if (runs.length < SLOW_RUNS) return;
  const slowest = runs.map((run) => ({ url: run.html_url, job: slowestJob(jobsOf(run.id)) }));
  if (!slowest.every(({ job }) => isSlow(job))) return;

  const body = [
    MARKER,
    `The slowest job of each of the last ${SLOW_RUNS} CI runs on main took more than ${LIMIT_MINUTES} minutes.`,
    '',
    ...slowest.map(({ url, job }) => `- [${job.name}](${url}): ${duration(job.seconds)}`),
    '',
    latestReport,
  ].join('\n');
  const open = JSON.parse(gh(['issue', 'list', '--state', 'open', '--limit', '1000', '--json', 'number,body,author']));
  // Only an issue of the workflow's own account, so that nobody else's text is overwritten.
  const mine = open.find((issue) => issue.author.login === 'app/github-actions' && issue.body.includes(MARKER));
  const target = mine ? ['edit', String(mine.number)] : ['create', '--title', TITLE, '--label', 'maintenance,ci'];
  gh(['issue', ...target, '--body-file', '-'], body);
}

function main(runId) {
  const run = JSON.parse(actions(`runs/${runId}`));
  const all = jobsOf(runId);
  // A run cancelled early or one that failed to start has no jobs, so nothing to report.
  if (!all.length) return;
  // A cancelled or skipped job may have no log to fetch.
  const jobs = all.map((job) => ({
    ...job,
    log: ['success', 'failure'].includes(job.conclusion) ? logOf(job.id) : '',
  }));
  const text = report({ url: run.html_url, jobs });
  process.stdout.write(text);
  if (run.event === 'push' && run.head_branch === 'main') reportSlowMain(text);
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  main(process.argv[2]);
}
