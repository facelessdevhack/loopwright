// The report `lw.mjs instructions` prints: the instruction files each tool loads from the repository when a session
// starts, the docs they link, and candidates to look at. It only reads.
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, globSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, extname, isAbsolute, join, posix, relative, resolve, sep } from 'node:path';
import { MAX_BUFFER, realpathResolve } from './lib.mjs';

const LIMITS_KIB = { claude: [16], codex: [16, 32], junie: [16], pi: [16] };
const IMPORT_HOPS = 4;
const FRONTMATTER = /^\uFEFF?---\n([\s\S]*?)\n---[ \t]*(?:\n|$)/;
const CODE_SPAN = /(?<!`)(`+)(?!`)(.+?)(?<!`)\1(?!`)/g;
const SHELL = /^(?:bash|sh|shell|zsh|console)\b/;

const inside = (folder, path) => {
  const rel = relative(folder, path);
  return !/^\.\.(?:[\\/]|$)/.test(rel) && !isAbsolute(rel);
};

const pathFrom = (root, path) => relative(root, path).split(sep).join('/');

/**
 * The file at `path`, or undefined when there is none or it lies outside the repository. Behind a symlink, `path` is the
 * name a tool loads and `source` the file to edit.
 */
function fileAt(root, path) {
  if (!existsSync(path) || !statSync(path).isFile()) return undefined;
  const source = pathFrom(realpathResolve(root), realpathResolve(path));
  if (!inside(root, resolve(root, source))) return undefined;
  const content = readFileSync(path);
  const text = content.toString('utf8').replace(/\r\n/g, '\n');
  return { path: pathFrom(root, path), source, folder: dirname(path), bytes: content.length, text };
}

const present = (root, paths) => paths.map((path) => fileAt(root, join(root, path))).filter(Boolean);

function markdownIn(root, folder, recursive = false) {
  if (!existsSync(join(root, folder))) return [];
  const names = readdirSync(join(root, folder), { recursive }).filter((name) => name.endsWith('.md'));
  return present(
    root,
    names.sort().map((name) => join(folder, name)),
  );
}

/** The lines of a Markdown text; `lang` is set inside a code block. Frontmatter, comments and fences are blank. */
function linesOf(text) {
  const blank = (part) => part.replace(/[^\n]/g, '');
  let open;
  return text
    .replace(FRONTMATTER, blank)
    .replace(/<!--[\s\S]*?-->/g, blank)
    .split('\n')
    .map((line, i) => {
      const [, fence, info] = /^[\s>]*(`{3,}|~{3,})([^`]*)$/.exec(line) ?? [];
      const closes = open && fence?.startsWith(open.fence) && !info.trim();
      const opens = !open && fence;
      if (opens) open = { fence, lang: info.trim() };
      if (closes) open = undefined;
      return { number: i + 1, text: opens || closes ? '' : line, lang: opens ? undefined : open?.lang };
    });
}

const withoutCode = ({ text, lang }) => (lang === undefined ? text.replace(CODE_SPAN, '``') : '');

/** Whether git ignores `path`, also when nothing is there: a build or a tool creates it. */
const isIgnored = (root, path) => spawnSync('git', ['check-ignore', '-q', '--', path], { cwd: root }).status === 0;

/** The files Claude Code loads, and its imports that do not exist. Without a file extension, a word is a mention or a package. */
// https://code.claude.com/docs/en/memory (Import additional files, Organize rules, When Claude Code reads AGENTS.md)
function claudeFiles(root) {
  const main = present(root, ['CLAUDE.md', '.claude/CLAUDE.md']);
  const rules = markdownIn(root, '.claude/rules', true).filter(
    ({ text }) => !/^paths:/m.test(FRONTMATTER.exec(text)?.[1] ?? ''),
  );
  const files = new Map();
  const missing = [];
  let found = [...(main.length ? main : present(root, ['AGENTS.md', '.claude/AGENTS.md'])), ...rules];
  for (let hop = 0; hop <= IMPORT_HOPS; hop++) {
    const imported = [];
    for (const file of found) {
      if (files.has(file.source)) continue;
      files.set(file.source, file);
      for (const line of linesOf(file.text))
        for (const [, written] of withoutCode(line).matchAll(/(?:^|\s)@((?:\\ |[^\s\\])+)/g)) {
          const text = written.replace(/\\ /g, ' ').replace(/#.*|[.,;:!?)]+$/, '');
          const path = resolve(file.folder, text);
          if (!text || text.startsWith('~') || !inside(root, path)) continue;
          if (existsSync(path)) imported.push(fileAt(root, path));
          else if (/\.[a-z]\w*$/i.test(text) && !isIgnored(root, path))
            missing.push({ kind: 'missing path', file: file.source, line: line.number, text });
        }
    }
    found = imported.filter(Boolean);
  }
  return { files: [...files.values()], missing };
}

// https://junie.jetbrains.com/docs/guidelines-and-memory.html (How Junie CLI discovers guidelines)
function junieFiles(root) {
  const own = present(root, ['.junie/AGENTS.md']);
  if (own.length) return own;
  const shared = present(root, ['AGENTS.md']);
  if (shared.length) return [...shared, ...present(root, ['.junie/playbook.md']), ...markdownIn(root, '.junie/rules')];
  const older = present(root, ['.junie/guidelines.md']);
  return older.length ? older : markdownIn(root, '.junie/guidelines');
}

/**
 * The links and the paths in code that a line of `file` holds; `path` is absolute. A code span without a slash is a file
 * name when one of the repository's `paths` has its extension. A path in code exists when any folder holds it.
 */
function referencesIn(root, paths, file, line) {
  const links = [
    ...withoutCode(line).matchAll(/\]\(\s*(?:<([^>]+)>|([^)\s]+))|^\s*\[(?!\^)[^\]]+\]:\s*(\S+)\s*(?:["'(].*)?$/g),
  ]
    .map(([, bracketed, plain, defined]) => bracketed ?? plain ?? defined)
    .filter((target) => !/^(?:[a-z][a-z\d+.-]*:|\/\/)/i.test(target))
    .map((target) => target.replace(/[#?].*$/, ''))
    .filter(Boolean)
    .map((text) => {
      const path = join(text.startsWith('/') ? root : file.folder, decoded(text));
      return { line: line.number, text, path, exists: existsSync(path) };
    });
  const code =
    line.lang === undefined
      ? Array.from(line.text.matchAll(CODE_SPAN), ([, , span]) => span.trim())
      : SHELL.test(line.lang)
        ? [line.text]
        : [];
  const named = code
    .flatMap((span) => span.split(/\s+/).map((word) => [word.replace(/#.*$|(?::\d+(?:-\d+)?)+$/, ''), word === span]))
    .filter(([word, alone]) =>
      word.includes('/')
        ? isPath(root, word)
        : alone && /^[\w.-]+$/.test(word) && extname(word) && paths.some((path) => extname(path) === extname(word)),
    )
    .map(([text]) => {
      const path = join(root, text);
      const exists = existsSync(path) || isHeld(root, paths, text);
      return { line: line.number, text, path, exists, inCode: true };
    });
  return [...links, ...named].filter(({ path }) => inside(root, path));
}

function decoded(target) {
  try {
    return decodeURIComponent(target);
  } catch {
    return target; // a `%` that is part of the name
  }
}

/** Whether a word with a slash in it is a path of this repository, not a branch, a package, a placeholder or an address. */
const isPath = (root, word) =>
  !/^[-/@]|[<>$%:;|&()'"\\=!^~…]|\.\.\.|\{[^,}]*\}/.test(word) &&
  (/(?:\.[a-z{*][^/.]*|\/)$/i.test(word) || existsSync(join(root, word.split('/')[0])));

/** Whether any folder of the repository holds the file, the folder or a match of the pattern that `text` names. */
function isHeld(root, paths, text) {
  const wanted = posix.normalize(text).replace(/\/$/, '');
  if (paths.some((path) => `/${path}/`.includes(`/${wanted}/`))) return true;
  if (!/[*?{[]/.test(text)) return false;
  // `**` skips folders whose name starts with a dot, such as .github, so the dot is replaced on both sides.
  const undotted = (path) => path.replace(/(^|\/)\./g, '$1\0');
  const pattern = undotted(`**/${wanted}/**`);
  return (
    paths.some((path) => posix.matchesGlob(undotted(`${path}/`), pattern)) || globSync(text, { cwd: root }).length > 0
  );
}

function missingScripts(line, scripts) {
  return Array.from(line.text.matchAll(/\bnpm run(?:-script)?((?:\s+[^\s`&|;]+)+)/g), ([, given]) =>
    given
      .split(/\s--(?=\s|$)/)[0]
      .trim()
      .split(/\s+/),
  )
    .filter((words) => !words.some((word) => /^(?:-w|-C|--workspaces?|--prefix)(?:=|$)/.test(word))) // another package.json
    .map((words) => words.find((word) => !word.startsWith('-'))?.replace(/[.,:)"'\]]+$/, ''))
    .filter((script) => /^[\w:./-]+$/.test(script ?? '') && !Object.hasOwn(scripts, script));
}

/** The list items and paragraphs of a file, each as its words without the list marker. */
function entriesIn(lines) {
  const entries = [];
  let entry;
  for (const { number, text, lang } of lines) {
    if (lang !== undefined || /^\s*(?:$|#{1,6}\s|\||([-*_])(?:\s*\1){2,}\s*$)/.test(text)) {
      entry = undefined;
      continue;
    }
    const item = /^\s*(?:[-*+]|\d+[.)])\s+(.*)$/.exec(text)?.[1];
    if (item !== undefined || !entry) entries.push((entry = { line: number, words: [] }));
    entry.words.push(...(item ?? text).split(/\s+/).filter(Boolean));
  }
  // An import, a lone HTML tag and a line that introduces a list say nothing twice.
  return entries
    .map(({ line, words }) => ({ line, text: words.join(' ') }))
    .filter(({ text }) => !/^(?:@\S+|<[^>]*>|.*:|)$/.test(text));
}

/** The paths of the repository's files, without those git ignores. */
const repositoryPaths = (root) =>
  execFileSync('git', ['ls-files', '-co', '--exclude-standard', '-z'], {
    cwd: root,
    encoding: 'utf8',
    maxBuffer: MAX_BUFFER,
  })
    .split('\0')
    .filter((path) => path && existsSync(join(root, path)));

const distinct = (files) => [...new Map(files.map((file) => [file.source, file])).values()];

export function instructionsReport(root) {
  const { files: claude, missing } = claudeFiles(root);
  const loaded = {
    claude,
    // https://developers.openai.com/codex/guides/agents-md (How Codex discovers guidance)
    codex: present(root, ['AGENTS.override.md', 'AGENTS.md']).slice(0, 1),
    junie: junieFiles(root),
    // https://github.com/earendil-works/pi/blob/main/packages/coding-agent/docs/configuration.md (Agent directory, Context files)
    pi: present(root, ['AGENTS.override.md', 'AGENTS.md', 'AGENTS.MD', 'CLAUDE.md', 'CLAUDE.MD']).slice(0, 1),
  };
  const atStart = distinct(Object.values(loaded).flat());
  const paths = repositoryPaths(root);
  const referencesOf = (file) => linesOf(file.text).flatMap((line) => referencesIn(root, paths, file, line));
  const linked = distinct(
    atStart
      .flatMap(referencesOf)
      .map(({ path }) => /\.mdx?$/.test(path) && fileAt(root, path))
      .filter((doc) => doc && !atStart.some(({ source }) => source === doc.source)),
  );

  const [manifest] = present(root, ['package.json']);
  const scripts = manifest && (JSON.parse(manifest.text).scripts ?? {});
  const candidates = [...missing];
  const copies = new Map();
  for (const file of [...atStart, ...linked]) {
    const add = (kind, line, text) => candidates.push({ kind, file: file.source, line, text });
    for (const { line, text, path, exists, inCode } of referencesOf(file))
      if (!exists && !(inCode && isIgnored(root, path))) add('missing path', line, text);
    const lines = linesOf(file.text);
    if (scripts)
      for (const line of lines)
        for (const script of missingScripts(line, scripts)) add('missing npm script', line.number, script);
    for (const { line, text } of entriesIn(lines)) copies.set(text, [...(copies.get(text) ?? []), { file, line }]);
  }
  for (const [text, found] of copies) {
    // The same line of two files with identical content is one place.
    const places = new Set(found.map(({ file, line }) => `${line} ${file.text}`));
    if (places.size > 1)
      candidates.push(...found.map(({ file, line }) => ({ kind: 'repeated entry', file: file.source, line, text })));
  }

  const sized = ({ path, bytes }) => ({ path, bytes });
  return {
    tools: Object.fromEntries(
      Object.entries(loaded).map(([tool, files]) => {
        const total = files.reduce((sum, { bytes }) => sum + bytes, 0);
        const limitsPassed = LIMITS_KIB[tool].filter((kib) => total > kib * 1024).map((kib) => `${kib} KiB`);
        return [tool, { files: files.map(sized), total, limitsPassed }];
      }),
    ),
    linkedDocs: linked.map(sized),
    // One line can name the same thing twice.
    candidates: [...new Map(candidates.map((found) => [JSON.stringify(found), found])).values()],
  };
}
