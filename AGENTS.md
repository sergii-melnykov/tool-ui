<!-- type: reference -->

# AGENTS.md — @me1a/tool-ui

React component library on shadcn/ui, Tailwind 4 and Radix. Published to the lab registry `npm.lab.local`. Apps import components by entry (`@me1a/tool-ui/button`) and the stylesheet `@me1a/tool-ui/styles/globals.css`.

This repo knows nothing about its consumers: no names of consuming projects or their services in docs, code, tests or fixtures, and no logic for a single consumer. Examples live here or in `app-examples`.

## Scopes

| Path | Kind    | Language   |
| ---- | ------- | ---------- |
| `.`  | package | TypeScript |

## Source layout

```text
src/components/atoms/      one folder per component: <name>.tsx, <name>.stories.tsx, <name>.test.tsx, index.ts
src/components/molecules/
src/components/organisms/  sidebar, menus, drawer
src/components/rhf/        react-hook-form wrappers (FormInput, FormSelect, ...)
src/components/pages/      Storybook pages only; not exported
src/hooks/  src/utils/     exported helpers
src/styles/globals.css     Tailwind bridge and the token values
tokens/                    figma-mode.json (source of the tokens), theme-contract.json (what an app may override)
scripts/                   exports, catalog, tokens, release
```

## Rules for working here

1. A component keeps the name and the parts of its shadcn/ui counterpart. Terms: [GLOSSARY.md](GLOSSARY.md).
2. Colours are semantic tokens only (`bg-background`, `text-muted-foreground`). No palette utility in a component.
3. A token changes in `tokens/figma-mode.json`; `npm run sync:tokens` writes the `:root` and `.dark` blocks of `src/styles/globals.css`. Never edit those blocks by hand.
4. A new or removed component folder: `npm run sync:exports` (the `exports` of `package.json`). A new, removed or renamed story: `npm run build-storybook`, then `npm run build:catalog`; the catalog is read from the Storybook build. `npm run validate:catalog` checks it.
5. Every exported component has a story. A component with behaviour has a test next to it.
6. Tailwind 4 syntax: a CSS variable in a utility is `w-(--name)`, not `w-[--name]`.

## Commands

From [`.agents/project.json`](.agents/project.json):

```bash
nice -n 10 npx vitest run <filter>     # test (narrow)
npm run validate:tokens && nice -n 10 npm run verify && nice -n 10 npm test && nice -n 10 npm run build   # verify
npm run lint:fix && npm run format:fix # fix
```

Not configured: `archCheck`, `mutation`, `audit`, `secrets`, `e2e`.

`npm run storybook` serves the stories on port 6006. `npm run validate:catalog` checks the components catalog.

One heavy run at a time.

## Release

`npm run release -- patch|minor|major` bumps the version on the branch `release/v<version>` for a pull request into `main`. After the merge `npm run release -- tag` tags `main`; the tag publishes ([`.gitea/workflows/publish-lab.yaml`](.gitea/workflows/publish-lab.yaml)).

## Docs

- [GLOSSARY.md](GLOSSARY.md) — before naming a component or a prop
- [docs/adr](docs/adr) — decisions
- [docs/rhf-wrappers.md](docs/rhf-wrappers.md) — before changing a form wrapper
- `docs/specs` — feature specs
