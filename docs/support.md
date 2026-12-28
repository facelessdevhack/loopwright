# Support by tool

What works in Claude Code, Codex and pi. loopwright is tested on Claude Code. pi support is in active development, and Codex support is work in progress (WIP).

| Feature | Claude Code | Codex | pi |
|---|---|---|---|
| Skills install | Supported, tested | WIP: installed, not tested end-to-end | WIP: reads `.agents/skills` |
| Subagents (scout, tester, implementer, reviewer) | Supported, tested | WIP: installed, not tested end-to-end | WIP: `.pi/agents`; needs an extension that starts them |
| Hook enforcement (locked-test guard, stop gate, context restore; on Claude Code also the question check and the compaction instructions) | Supported, tested | WIP: installed, not tested end-to-end | WIP: as a pi extension, `.pi/extensions/loopwright` |
| Plain-words rules for messages to you | Supported | WIP: installed, not tested end-to-end | WIP: reads `.agents/skills` |
| Structured questions | `AskUserQuestion` | Plain-text fallback (numbered options) | Plain-text fallback (numbered options) |
| Codex as the reviewer instead of the Claude reviewer (falls back to Claude; see [`crossAgentReview`](configuration.md)) | Supported; untested on Windows, where a failure falls back to the Claude reviewer | Not applicable | Not supported |
| Cross-agent review (an extra review through `claude -p`; see [`crossAgentReview`](configuration.md)) | Supported, tested | WIP: untested | WIP: untested |
| Global install | Supported, tested | WIP: installed, not tested end-to-end | WIP: `~/.pi/agent` |

## pi

You need pi 1.11.0 or later. The protections were checked in the real pi with a scripted model; no real model has run the workflow yet.

- Start it with `/skill:loopwright-flow add rate limiting to the login endpoint`.
- pi starts the helper agents through an extension, such as [`subagents`](https://github.com/xuansontrinh/pi-extensions). Without one, the workflow stops before the first helper.
- After a repo install, start pi in the repo's top folder and trust the project; otherwise [nothing is enforced](enforcement.md#pi-protections-wip).
- The helpers run on GPT models by default. [Configuration](configuration.md#helper-models-in-pi-wip) has a setup with Claude helpers to copy.

## Codex

Single helper agents were [started on the real Codex CLI 0.179.0](headless-launch.md#codex-launches-wip), but no whole task has run in a real Codex session yet. Expect rough edges.

- Start it with `$loopwright-flow add rate limiting to the login endpoint`.
- Approve the hooks first; until then [they do not run](enforcement.md#codex-trust-step-wip).
