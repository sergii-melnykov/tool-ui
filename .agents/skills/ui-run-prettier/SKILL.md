---
name: ui-run-prettier
description: |
  Run Prettier for @me1a/tool-ui — format:fix then format check. Use when the user picks Run prettier
  or asks to format/fix formatting in the repo. Never rewrite .prettierrc, .prettierignore, or
  change ignore-path/npm scripts unless the user explicitly asks to change Prettier setup.
disable-model-invocation: true
---

# Run prettier — @me1a/tool-ui

## Commands

From repository root, in order:

```bash
npm run format:fix   # prettier --write . --ignore-path .gitignore
npm run format       # prettier --check . --ignore-path .gitignore
```

## Workflow

1. Run **format:fix** to apply writes.
2. Run **format** to confirm check passes.
3. When the user scoped work to specific paths, you may run prettier on those paths only first; finish with full **format** check unless they explicitly want a partial check.

## Notes

- **Do not modify Prettier tooling:** `.prettierrc`, `.prettierignore`. Run Prettier on source files; do not relax ignores or options to make check pass.
- CI runs Prettier via `npm run verify` in [`.github/workflows/ci.yml`](../../../.github/workflows/ci.yml). Cursor hooks also auto-run Prettier on agent-edited files when the agent stops.
