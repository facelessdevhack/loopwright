#!/usr/bin/env node
// Records docs/assets/demo.gif, the demo in the README, from the example session in docs/assets/demo-session.txt.
// Maintainer tool for docs/writing-documentation-guidelines.md; not shipped in the package.
//
// Usage: node scripts/record-demo.mjs [path/to/agg]
//
// Needs agg, which turns a terminal recording into a GIF: https://github.com/asciinema/agg
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ASSETS = fileURLToPath(new URL('../docs/assets/', import.meta.url));

const TYPED = '\x1b[1;32m';
const STAGE = '\x1b[1;36m';
const RESET = '\x1b[0m';

// Seconds.
const PER_TYPED_CHARACTER = 0.05;
const PER_READ_CHARACTER = 0.028;
const BEFORE_TYPING = 0.8;
const AFTER_TYPING = 0.5;

/** The session as an asciicast v2 recording: https://docs.asciinema.org/manual/asciicast/v2/ */
export function buildCast(session) {
  const cast = [{ version: 2, width: 80, height: 24 }];
  let time = 0;
  const print = (data, pause) => {
    cast.push([Number(time.toFixed(3)), 'o', data]);
    time += pause;
  };
  for (const line of session.replace(/\n$/, '').split('\n')) {
    if (line.startsWith('> ')) {
      print(`${TYPED}> `, BEFORE_TYPING);
      for (const character of line.slice(2)) print(character, PER_TYPED_CHARACTER);
      print(`${RESET}\r\n`, AFTER_TYPING);
    } else {
      const text = line.replace(/^(?:Plan|Test|Build|Review|Done):/, `${STAGE}$&${RESET}`);
      print(`${text}\r\n`, line.length * PER_READ_CHARACTER);
    }
  }
  return cast.map((entry) => `${JSON.stringify(entry)}\n`).join('');
}

function main(agg = 'agg') {
  const folder = mkdtempSync(join(tmpdir(), 'loopwright-demo-'));
  try {
    const cast = join(folder, 'demo.cast');
    writeFileSync(cast, buildCast(readFileSync(join(ASSETS, 'demo-session.txt'), 'utf8')));
    const look = ['--theme', 'github-dark', '--font-size', '16', '--fps-cap', '15', '--last-frame-duration', '5'];
    execFileSync(agg, [...look, cast, join(ASSETS, 'demo.gif')], { stdio: 'inherit' });
  } finally {
    rmSync(folder, { recursive: true });
  }
}

// Run only as the entry point, so tests can import the functions.
if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  main(process.argv[2]);
}
