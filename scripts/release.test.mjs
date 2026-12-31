// release.mjs in a made-up repository with one package and two empty remotes.
// Run: bash .gitea/scripts/checks.sh scripts
import assert from "node:assert/strict"
import { execFileSync, spawnSync } from "node:child_process"
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, test } from "node:test"
import { fileURLToPath } from "node:url"

const SCRIPT = fileURLToPath(new URL("release.mjs", import.meta.url))
// The Git configuration of the user (signing, hooks) has no effect here.
const env = {
  ...process.env,
  GIT_CONFIG_GLOBAL: "/dev/null",
  GIT_CONFIG_NOSYSTEM: "1",
  GIT_AUTHOR_NAME: "test",
  GIT_AUTHOR_EMAIL: "test@example.com",
  GIT_COMMITTER_NAME: "test",
  GIT_COMMITTER_EMAIL: "test@example.com"
}
const REMOTES = ["origin", "fork"]

let work, repo

const git = (...args) => execFileSync("git", args, { cwd: repo, env, encoding: "utf8" }).trim()
const release = (...args) =>
  spawnSync(process.execPath, [SCRIPT, ...args], { cwd: repo, env, encoding: "utf8" })
const readJson = (name) => JSON.parse(readFileSync(join(repo, name), "utf8"))
const writeJson = (name, json) =>
  writeFileSync(join(repo, name), `${JSON.stringify(json, null, 2)}\n`)

beforeEach(() => {
  work = mkdtempSync(join(tmpdir(), "release-test-"))
  repo = join(work, "repo")
  mkdirSync(repo)
  const id = { name: "@me1a/made-up", version: "0.1.0" }
  writeJson("package.json", id)
  writeJson("package-lock.json", { ...id, lockfileVersion: 3, packages: { "": id } })
  git("init", "--quiet", "--initial-branch=main")
  for (const remote of REMOTES) {
    git("init", "--quiet", "--bare", join(work, remote))
    git("remote", "add", remote, join(work, remote))
  }
  git("add", ".")
  git("commit", "--quiet", "-m", "start")
})

afterEach(() => rmSync(work, { recursive: true, force: true }))

for (const [bump, version] of [
  ["patch", "0.1.1"],
  ["minor", "0.2.0"],
  ["major", "1.0.0"]
])
  test(`${bump}: commits on the release branch, pushes nothing, creates no tag`, () => {
    const { status, stdout, stderr } = release(bump)
    assert.equal(status, 0, stderr)
    assert.equal(git("branch", "--show-current"), `release/v${version}`)
    assert.equal(git("log", "-1", "--format=%s"), `Release ${version}`)
    assert.equal(git("status", "--porcelain"), "")
    assert.equal(git("rev-parse", "HEAD~1"), git("rev-parse", "main"))
    assert.equal(readJson("package.json").version, version)
    assert.equal(readJson("package-lock.json").packages[""].version, version)

    assert.equal(git("tag", "--list"), "")
    for (const remote of REMOTES) assert.equal(git("ls-remote", remote), "")
    assert.ok(stdout.includes(`git push -u fork release/v${version}`), stdout)
    assert.ok(stdout.includes(`admin creates tag v${version} on main`), stdout)
  })

test("--dry-run changes nothing", () => {
  assert.equal(release("patch", "--dry-run").status, 0)
  assert.equal(git("status", "--porcelain"), "")
  assert.equal(git("branch", "--list"), "* main")
})

test("starts only from a clean main", () => {
  git("switch", "--quiet", "-c", "topic")
  assert.match(release("patch").stderr, /start from main/)
  git("switch", "--quiet", "main")
  writeFileSync(join(repo, "stray"), "")
  assert.match(release("patch").stderr, /must be clean/)
  assert.equal(readJson("package.json").version, "0.1.0")
})

for (const args of [["tag"], ["patch", "--no-push"], []])
  test(`refuses: ${args.join(" ") || "no argument"}`, () => {
    assert.notEqual(release(...args).status, 0)
    assert.equal(git("branch", "--list"), "* main")
  })
