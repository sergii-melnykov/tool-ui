// Release @me1a/tool-ui.
//
//   npm run release -- patch|minor|major [--dry-run]
//
// Starts from a clean main. Writes the version into package.json and package-lock.json and
// commits `Release {version}` on branch release/v{version}. It pushes nothing and creates no
// tag: it prints the next steps. The tag, which only Gitea user `admin` can create, starts
// .gitea/workflows/publish-lab.yaml.
import { execSync } from "node:child_process"
import { readFileSync } from "node:fs"
import { parseArgs } from "node:util"

const BUMPS = new Set(["patch", "minor", "major"])

const { values, positionals } = parseArgs({
  args: process.argv.slice(2),
  options: {
    "dry-run": { type: "boolean", default: false }
  },
  allowPositionals: true
})

const dryRun = values["dry-run"]
const bump = positionals[0]

if (!bump || !BUMPS.has(bump)) {
  console.error("Usage: npm run release -- patch|minor|major [--dry-run]")
  process.exit(1)
}

function run(command) {
  if (dryRun) console.log(`[dry-run] ${command}`)
  else execSync(command, { stdio: "inherit" })
}

const read = (command) => execSync(command, { encoding: "utf8" }).trim()

if (!dryRun) {
  const dirty = read("git status --porcelain")
  if (dirty) {
    console.error("Working tree must be clean before release. Uncommitted changes:")
    console.error(dirty)
    process.exit(1)
  }
  const branch = read("git branch --show-current")
  if (branch !== "main") {
    console.error(`Releases start from main, not from "${branch}".`)
    process.exit(1)
  }
}

run(`npm version ${bump} --no-git-tag-version`)

const version = dryRun ? "x.y.z" : JSON.parse(readFileSync("package.json", "utf8")).version
const releaseBranch = `release/v${version}`

run(`git switch -c ${releaseBranch}`)
run(`git add package.json package-lock.json`)
run(`git commit -m "Release ${version}"`)

console.log(`
${dryRun ? "[dry-run] Nothing was changed. Next steps of a real run" : "Next steps"}:
  1. git push -u fork ${releaseBranch}
  2. Open a pull request from ${releaseBranch} of the fork into main.
  3. After the merge, admin creates tag v${version} on main in the web interface of
     Gitea. The tag publishes the package to https://npm.lab.local/.`)
