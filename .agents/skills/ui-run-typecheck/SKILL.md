---
name: ui-run-typecheck
description: |
  Run TypeScript typecheck for @me1a/tool-ui (tsc and native tsc). Use when the user picks Run typecheck
  or asks to fix type errors in the library.
disable-model-invocation: true
---

# Run typecheck — @me1a/tool-ui

## Commands

From repository root (matches CI typecheck steps inside `verify`):

```bash
npm run typecheck:all
```

Or individually when debugging:

```bash
npm run typecheck       # tsc --noEmit
npm run typecheck:fast  # native tsc --noEmit -p tsconfig.native.json
```

## Workflow

1. Run **typecheck:all**; fix reported errors in scope of the task.
2. Re-run until it passes.

## Notes

- Prefer proper types over `@ts-expect-error` unless unavoidable and documented.
- **`tsconfig.eslint.json` is for ESLint only** — do not edit it for typecheck fixes; it is lint tooling (`ui-project` → Lint & Prettier tooling).
