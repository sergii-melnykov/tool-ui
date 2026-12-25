import { execSync } from "node:child_process"
import { readFileSync } from "node:fs"
import { parseArgs } from "node:util"

const BUMPS = new Set(["patch", "minor", "major", "tag"])

const { values, positionals } = parseArgs({
  args: process.argv.slice(2),
  options: {
    "no-push": { type: "boolean", default: false },
    "dry-run": { type: "boolean", default: false }
  },
  allowPositionals: true
})

const bump = positionals[0]

if (!bump || !BUMPS.has(bump)) {
  console.error("Usage: npm run release -- patch|minor|major|tag [--no-push]")
  console.error("   or: npm run release:patch | release:minor | release:major")
  console.error("")
  console.error(
    'Bumps version, commits, and pushes branch release/v{version} for a pull request. After the merge "tag" tags main, which publishes.'
  )
  process.exit(1)
}

function run(command, { dry = false, capture = false } = {}) {
  if (dry) {
    console.log(`[dry-run] ${command}`)
    return ""
  }
  return execSync(command, {
    encoding: "utf8",
    stdio: capture ? "pipe" : "inherit"
  })
}

// After the merge: main has the checked release commit, the tag publishes it.
if (bump === "tag") {
  const git = (command) => execSync(command, { encoding: "utf8" }).trim()
  git("git fetch --quiet origin main")
  const merged = JSON.parse(git("git show origin/main:package.json")).version
  if (git(`git ls-remote --tags origin refs/tags/v${merged}`)) {
    console.error(`Tag v${merged} is already on origin. Is the release pull request merged?`)
    process.exit(1)
  }
  run(`git tag v${merged} origin/main -m "Release ${merged}"`, { dry: values["dry-run"] })
  run(`git push origin refs/tags/v${merged}`, { dry: values["dry-run"] })
  console.log(`v${merged} is on main; the publish workflow releases it to https://npm.lab.local/.`)
  process.exit(0)
}

const dirty = run("git status --porcelain", {
  dry: values["dry-run"],
  capture: true
}).trim()
if (!values["dry-run"] && dirty) {
  console.error("Working tree must be clean before release. Uncommitted changes:")
  console.error(dirty)
  process.exit(1)
}

const branch = run("git branch --show-current", {
  dry: values["dry-run"],
  capture: true
}).trim()
if (!values["dry-run"] && branch !== "main") {
  console.error(`Releases start from main, not from "${branch}".`)
  process.exit(1)
}

run(`npm version ${bump} --no-git-tag-version`, { dry: values["dry-run"] })

const version = values["dry-run"]
  ? "x.y.z"
  : JSON.parse(readFileSync("package.json", "utf8")).version

const releaseBranch = `release/v${version}`
run(`git switch -c ${releaseBranch}`, { dry: values["dry-run"] })
run(`git add package.json package-lock.json`, { dry: values["dry-run"] })
run(`git commit -m "Release ${version}"`, { dry: values["dry-run"] })

if (values["no-push"]) {
  console.log(`Skipped push. Next: git push -u origin ${releaseBranch}`)
} else {
  run(`git push -u origin ${releaseBranch}`, { dry: values["dry-run"] })
}
console.log(
  `Open a pull request from ${releaseBranch} into main. After the merge: npm run release -- tag`
)
