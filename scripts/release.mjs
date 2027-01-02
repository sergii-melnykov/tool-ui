// Release the package.
//
//   npm run release -- patch|minor|major [--dry-run]
//
// Starts from a clean main that is the main of origin. On branch release/v{version} it writes the
// version into package.json and package-lock.json, writes the section of CHANGELOG.md with git-cliff
// and commits `chore(release): {version}`. After an error everything is as it was before. It pushes
// nothing and creates no tag: it prints the next steps.
//
// The changelog has the commits since the last stable tag. --dry-run shows it with the version.
import { execFileSync, spawnSync } from "node:child_process"
import { readFileSync } from "node:fs"
import { parseArgs } from "node:util"

const CHANGELOG = "CHANGELOG.md"
const ORIGIN_MAIN = "refs/remotes/origin/main"
// Everything that a release writes.
const WRITTEN = [CHANGELOG, "package.json", "package-lock.json"]
const VERSION_RE = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/
const BUMPS = {
  patch: ([major, minor, patch]) => [major, minor, patch + 1],
  minor: ([major, minor]) => [major, minor + 1, 0],
  major: ([major]) => [major + 1, 0, 0]
}

const { values, positionals } = parseArgs({
  args: process.argv.slice(2),
  options: { "dry-run": { type: "boolean", default: false } },
  allowPositionals: true
})
const dryRun = values["dry-run"]
const [bump] = positionals

function fail(message) {
  console.error(message)
  process.exit(1)
}

if (positionals.length !== 1 || !Object.hasOwn(BUMPS, bump)) {
  fail("Usage: npm run release -- patch|minor|major [--dry-run]")
}

function run(command, ...args) {
  execFileSync(command, args, { stdio: "inherit" })
}

/** The output of git, or undefined when it fails. */
function git(...args) {
  const { status, stdout } = spawnSync("git", args, { encoding: "utf8" })
  return status === 0 ? stdout.trim() : undefined
}

const current = JSON.parse(readFileSync("package.json", "utf8")).version
const parts = VERSION_RE.exec(current)
if (!parts) fail(`Unsupported version "${current}"`)
const version = BUMPS[bump](parts.slice(1).map(Number)).join(".")
const releaseBranch = `release/v${version}`

if (spawnSync("git-cliff", ["--version"]).status !== 0) {
  fail("git-cliff is not installed; it writes the changelog")
}
if (!dryRun) {
  const dirty = git("status", "--porcelain")
  if (dirty !== "") {
    fail(`Working tree must be clean before release. Uncommitted changes:\n${dirty}`)
  }
  const branch = git("branch", "--show-current")
  if (branch !== "main") fail(`Releases start from main, not from "${branch}".`)
}

// The tags decide which commits are new.
const fetched = spawnSync(
  "git",
  ["fetch", "--quiet", "--tags", "origin", `+refs/heads/main:${ORIGIN_MAIN}`],
  { stdio: "inherit" }
)
if (fetched.status !== 0) fail("Cannot fetch main and the tags of origin.")
if (!dryRun) {
  if (git("rev-parse", "HEAD") !== git("rev-parse", ORIGIN_MAIN)) {
    fail("Local main is not main of origin: pull first.")
  }
  if (git("rev-parse", "--verify", "--quiet", `refs/heads/${releaseBranch}`)) {
    fail(`Branch ${releaseBranch} is there already; delete it to prepare the release again.`)
  }
}

const lastTag = git("describe", "--tags", "--abbrev=0", "--match=v[0-9]*", "--exclude=v*-*")
// git prints the name that is stored in the tag, which can be anything, also an option.
if (lastTag && !VERSION_RE.test(lastTag.slice(1))) {
  fail(`The last tag "${lastTag}" is not a version.`)
}
// git-cliff takes the whole history without a range, and refuses a lone HEAD.
const range = lastTag ? [`${lastTag}..HEAD`] : []
const news = git("log", "--no-merges", "--format=%s", ...range)
  .split("\n")
  .filter((title) => title && !/^chore\(release\): \d/.test(title))
if (news.length === 0) {
  fail(`Nothing to release: no commits since ${lastTag ?? "the first release"}.`)
}

console.log(`Release ${current} -> ${version}`)

if (dryRun) {
  run("git-cliff", "--tag", `v${version}`, ...range)
  console.log("[dry-run] Nothing was changed.")
  process.exit(0)
}

// A signal ends the running command, and its error undoes the release.
for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"]) process.on(signal, () => {})

run("git", "switch", "--quiet", "-c", releaseBranch)
try {
  run("npm", "version", version, "--no-git-tag-version", "--ignore-scripts")
  // Before the first release there is no range, and git-cliff can only write the file anew.
  const write = lastTag ? "--prepend" : "--output"
  run("git-cliff", "--tag", `v${version}`, write, CHANGELOG, ...range)
  run("git", "add", ...WRITTEN)
  run("git", "commit", "--quiet", "-m", `chore(release): ${version}`)
} catch (error) {
  console.error(error.message)
  try {
    // Only these files: the developer may have changed others meanwhile.
    run("git", "restore", "--source=HEAD", "--staged", "--worktree", ...WRITTEN)
    run("git", "switch", "--quiet", "main")
    run("git", "branch", "--quiet", "-D", releaseBranch)
  } catch {
    fail(`The release stopped, and the undo failed. Finish it by hand:
  git restore --source=HEAD --staged --worktree ${WRITTEN.join(" ")}
  git switch main
  git branch -D ${releaseBranch}`)
  }
  fail("The release stopped, nothing was changed.")
}

console.log(`
Next steps:
  1. Read the section ${version} in ${CHANGELOG}. It must name no consumer. To change it, edit the
     file and amend the commit.
  2. git push -u fork ${releaseBranch}
  3. Open a pull request from ${releaseBranch} of the fork into main.
The merge publishes the package to https://npm.lab.local/. Then CI creates tag v${version} and the
Gitea release.`)
