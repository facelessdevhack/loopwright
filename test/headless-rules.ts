import { lines, readRepoFile, readSkill } from './helpers.js';

const page = readRepoFile('docs/headless-launch.md');
const launch = (role: string) => page.split(`\n### ${role}\n`)[1]!.split(/\n##+ /)[0]!;

/** The text that starts each headless role. */
export const HEADLESS = {
  tester: launch('tester'),
  implementer: launch('implementer'),
  reviewer: launch('reviewer'),
  'cross-agent reviewer': lines(readSkill('review'), 'LOOPWRIGHT_ROLE=reviewer claude -p --model').join('\n'),
};

/** The docs page and the skill write the state tool's path differently; both become LW. */
const rulesOf = (text: string) =>
  [
    ...text
      .replaceAll(`"'$LW'"`, '"LW"')
      .replaceAll('$LW', 'LW')
      .replaceAll('{{LW_HOME}}/hooks/lw.mjs', 'LW')
      .matchAll(/Bash\((node "?LW"? [^)]*)\)/g),
  ].map((m) => m[1]!);

// https://code.claude.com/docs/en/permissions (a `:*` or ` *` ending allows the command followed by anything)
const allows = (rules: string[], command: string) =>
  rules.some((rule) => {
    const prefix = /^(.*?)(?::\*| \*)$/.exec(rule)?.[1];
    return prefix === undefined ? command === rule : command === prefix || command.startsWith(`${prefix} `);
  });

/** The ones of `commands` that `text` allows with the path quoted and unquoted, and those it allows in neither form. */
export function sorted(text: string, commands: string[]): { allowed: string[]; denied: string[] } {
  const rules = rulesOf(text);
  const forms = (command: string) => [`node "LW" ${command}`, `node LW ${command}`];
  return {
    allowed: commands.filter((c) => forms(c).every((form) => allows(rules, form))),
    denied: commands.filter((c) => !forms(c).some((form) => allows(rules, form))),
  };
}
