---
name: trace-readme-command
description: Trace fenced npm run commands in setup documentation to the package.json that owns each script, including simple cd changes and explicit npm workspace selectors. Use when checking a quickstart or investigating a documented missing-script error.
---

# Trace a documented npm command

1. Identify the project root and the Markdown file to inspect. Resolve `scripts/trace.mjs` relative to this installed SKILL.md. In the command below, replace SKILL_DIR and PROJECT with their actual directory paths.
2. Run `node "SKILL_DIR/scripts/trace.mjs" --root "PROJECT" --readme README.md --json`. If the author specifies another initial working directory, pass its root-relative path with `--cwd`.
3. Present each definite mismatch with its Markdown line, observed command, working directory and manifest. Check the owning manifest before recommending a spelling or workspace change. A found declaration proves the script name exists only.
4. Report unsupported shell or workspace forms as unresolved. The scanner does not execute snippets, install dependencies or run package scripts. Check exit code 1 for missing declarations and 2 for incomplete coverage or invalid inputs.

To practice, pass `SKILL_DIR/examples/workspace` as PROJECT. The sample includes a stale `preview:old` command.
