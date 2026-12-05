# Trace README Command

Find the package that actually owns each documented `npm run` command. This read-only skill tracks simple directory changes inside shell blocks, resolves supported npm workspace selectors, and reports the exact Markdown line and package manifest for a missing script.

## Install for your coding agents

With Git and Node.js 22.20 or later, install this skill for your user account across projects.

```sh
npx --yes skills@1.10.1 add Golden007-prog/trace-readme-command --skill trace-readme-command -g -a codex claude-code antigravity gemini-cli cursor --copy
```

Use `$trace-readme-command` in Codex or `/trace-readme-command` in Claude Code and Antigravity CLI. You can also describe the task in a new session. Omit `-g` for a project-only install. Local user installs apply to that machine. [Browse the ten skills and setup guide](https://golden007-prog.github.io/one-fact-flip/toolbox/skills/).

## Try the stale quickstart

```sh
git clone https://github.com/Golden007-prog/trace-readme-command.git
cd trace-readme-command
node skills/trace-readme-command/scripts/trace.mjs --root skills/trace-readme-command/examples/workspace
node --test
```

The first command under `packages/web` resolves `preview`. The next reports `preview:old` missing from `packages/web/package.json`, so the demo exits 1. Pass `--readme working.md` to the same example for a clean run. Requires Node 22+ and uses only built-in modules.

## Check your own documentation

```sh
node skills/trace-readme-command/scripts/trace.mjs --root /path/to/project --readme docs/setup.md --cwd . --json
```

Each fenced sh, bash, zsh, shell or console block starts in the supplied directory. Console blocks require a dollar prompt. The scanner supports literal `cd`, simple unquoted `&&` sequences, and `npm run` or `npm run-script`. The root workspace can be selected by starting there; explicit `-w` or `--workspace` selects a declared child by name or root-relative directory. Supported workspace patterns are literal paths and one final `/*` segment. Script arguments after `--` do not change ownership. Commands outside the selected subset may be skipped or reported unknown. Shell programs, package-manager wrappers, runtime script behavior, symlink workspaces and implicit npm prefix discovery are outside scope.

Exit 0 means all traced declarations were found. Exit 1 means a definite missing declaration or unresolved workspace under a complete supported workspace list. Exit 2 means invalid input, unknown results without a definite failure, or no traceable commands. The output includes names and locations only.

## Evaluation prompts

- Check the bundled README. Which manifest owns the stale command after `cd packages/web`? Which script still works from the same directory?
- Trace `working.md`. Does the second fenced block inherit the first block's directory? Show the manifest for each command.

## Prior work

A Qwen Code issue records release instructions referencing scripts removed from its manifest. Docs Debt Radar already checks for missing package scripts. This skill focuses on a narrower question: which working directory and workspace a command selects within a Markdown walkthrough. [Reported documentation drift](https://github.com/QwenLM/qwen-code/issues/8835) · [Docs Debt Radar](https://github.com/Conalh/docs-debt-radar) · [npm run semantics](https://github.com/npm/cli/blob/latest/docs/lib/content/commands/npm-run.md)

## Contribute

Add a small synthetic Markdown block and manifest under the bundled example, then add a regression assertion with the expected status and owning manifest in `test/`. Mark unsupported shell forms explicitly. Run `node --test` before proposing the change.
