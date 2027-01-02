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

Every package comes from the lab registry ([`.npmrc`](.npmrc)). Install: `NODE_EXTRA_CA_CERTS=$HOME/.local/share/lab/tls/rootCA.pem npm ci`. `package-lock.json` names `registry.npmjs.org`, which npm swaps for the configured registry. The GitHub workflows cannot reach the lab: they set the public registry and swap `npm.lab.local` for it.

`bash .gitea/scripts/checks.sh scripts` runs the tests of the CI and release scripts; the other steps of `checks.sh` need the scanners of the job image.

## Release

`npm run release -- patch|minor|major` needs [git-cliff](https://git-cliff.org) and starts from a clean `main` that equals `main` of `origin`. On the branch `release/v<version>` it makes one commit `chore(release): <version>` with the version and its section of `CHANGELOG.md`. After an error everything is as before. It pushes nothing; `--dry-run` shows the changelog. Then:

1. Read the new section: it becomes the text of the Gitea release, and it must name no consumer. Changes go into the same commit (`git commit --amend`).
2. Push the branch to `fork` and open a pull request into `main`. Its merge publishes.
3. When `main` went on before the merge, delete the release branch here and in the fork, and run the command again: the release commit must stay the last one.

CI creates the tag and the Gitea release after the upload: never create or push a tag, and change the version in no other way. A failed `publish` run is started again by hand on `main`: it uploads only what is missing. A release goes to dist-tag `latest`; when the registry has a higher `latest`, it goes to `previous`, or to `legacy-<major>` for a lower major.

## CI rules

- Work goes to the fork `agent/tool-ui` (remote `fork`) and enters `main` by a pull request with green `ci / checks`. Only `admin` approves and merges.
- `.gitea/workflows/`: `ci.yaml` (pull request: `checks.sh`, verify, build, Storybook, pack check), `publish.yaml` (push to `main`; the `lab-*` commands are in the job image `tool-ci-image`), `security.yml` (nightly scan, findings in issue `security scan`).
- `publish.yaml` runs on `lab-release` and holds the registry token: no install, build or package script in its steps. Code of dependencies runs only inside [`.gitea/pack.Dockerfile`](.gitea/pack.Dockerfile). `.gitea/scripts/pack.sh` makes the archive; `.gitea/packages` lists what is packed.
- Commit titles are Conventional Commits; CI checks them and the changelog is made from them. Mark a breaking change with `!`.
- `cliff.toml` is the format of the changelog, a copy of the one in the job image: never edit it here.
- `.github/workflows/` run on the GitHub mirror only: Chromatic and Storybook on GitHub Pages.
- CI has one gate for known vulnerabilities, Trivy (`lab-scan fs`). An exception is an entry of `.trivyignore.yaml` with a reason and a date.
- Renovate (`renovate.json`) proposes new versions.

## Docs

- [GLOSSARY.md](GLOSSARY.md) — before naming a component or a prop
- [docs/adr](docs/adr) — decisions
- [docs/rhf-wrappers.md](docs/rhf-wrappers.md) — before changing a form wrapper
- `docs/specs` — feature specs
