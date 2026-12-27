# pi and Junie

- Tests of the pi extension replay events recorded from the real pi (`test/fixtures/pi/`, `test/hooks/fake-pi.ts`) and need no pi. After a change to `content/pi/`, a hook script or how the pi files are installed, also run `npm run check:pi`: it runs the installed files in the real pi with a scripted model.
- The pi helper-file check (`content/pi/helper-files.mjs`) copies how the `subagents` extension finds and reads agent files (folders, which file wins, frontmatter): a change there needs the same change here, and no test in this repo notices when the two differ.
- Two loaded copies of the pi extension (global and repo) agree through `pi.events`, never through `globalThis`: a pi reload runs only the entry file again, so `globalThis` and the imported `.mjs` modules keep their old values.
- Junie CLI hooks run with `cwd=~/.junie`: find the repo via payload `project_path`. Edits arrive as `apply_patch` with `tool_input.patch`. Project `.junie/config.json` hooks run only with `--config-location` (or from `~/.junie/config.json` with `--global`).
