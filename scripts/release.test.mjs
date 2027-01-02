// release.mjs in a made-up repository with two bare remotes, and a stand-in for git-cliff.
// Run: bash .gitea/scripts/checks.sh scripts
import assert from "node:assert/strict"
import { execFileSync, spawnSync } from "node:child_process"
import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync
} from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, test } from "node:test"
import { fileURLToPath } from "node:url"

const SCRIPT = fileURLToPath(new URL("release.mjs", import.meta.url))
// The Git configuration of the user (signing, hooks) has no effect here.
const gitEnv = {
  ...process.env,
  GIT_CONFIG_GLOBAL: "/dev/null",
  GIT_CONFIG_NOSYSTEM: "1",
  GIT_AUTHOR_NAME: "test",
  GIT_AUTHOR_EMAIL: "test@example.com",
  GIT_COMMITTER_NAME: "test",
  GIT_COMMITTER_EMAIL: "test@example.com"
}
const REMOTES = ["origin", "fork"]
// Called as `git-cliff --tag <tag> [--prepend|--output <file>] [<range>]`. The real one refuses to
// prepend without a range.
const GIT_CLIFF = `[[ $1 != --version ]] || exit 0
tag=$2; shift 2; file=
if [[ \${1:-} == --prepend && $# == 2 ]]; then exit 1; fi
if [[ \${1:-} == --output ]]; then : > "$2"; fi
if [[ \${1:-} == --prepend || \${1:-} == --output ]]; then file=$2; shift 2; fi
text="## \${tag#v}"$'\\n\\n'"$(git log --no-merges --format='- %s' "\${1:-HEAD}" | { grep -v 'chore(release)' || true; })"
if [[ -z $file ]]; then echo "$text"; exit; fi
old=$(cat "$file"); printf '%s\\n\\n%s\\n' "$text" "$old" > "$file"`

let work, repo, bin

const git = (...args) =>
  execFileSync("git", args, {
    cwd: repo,
    env: gitEnv,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"]
  }).trim()
const release = (args, env = {}) =>
  spawnSync(process.execPath, [SCRIPT, ...args], {
    cwd: repo,
    env: { ...gitEnv, PATH: `${bin}:${process.env.PATH}`, ...env },
    encoding: "utf8"
  })
const read = (path) => readFileSync(join(repo, path), "utf8")
const readJson = (path) => JSON.parse(read(path))
const writeJson = (path, json) =>
  writeFileSync(join(repo, path), `${JSON.stringify(json, null, 2)}\n`)

function command(name, body) {
  writeFileSync(join(bin, name), `#!/usr/bin/env bash\nset -euo pipefail\n${body}\n`)
  chmodSync(join(bin, name), 0o755)
}

function writeVersion(version) {
  const id = { name: "@me1a/made-up", version }
  writeJson("package.json", id)
  writeJson("package-lock.json", { ...id, lockfileVersion: 3, packages: { "": id } })
}

/** The version in every file that carries it. */
const versions = () => [
  readJson("package.json").version,
  readJson("package-lock.json").version,
  readJson("package-lock.json").packages[""].version
]

/** A commit on main of the repository and of origin. */
function commit(title) {
  git("commit", "--quiet", "--allow-empty", "-m", title)
  git("push", "--quiet", "origin", "main")
}

/** A released version, as the merge of its pull request and the publish job leave it. */
function released(version) {
  writeVersion(version)
  git("add", ".")
  commit(`chore(release): ${version}`)
  git("tag", `v${version}`)
  git("push", "--quiet", "origin", `v${version}`)
}

/** The release ended with 1, said why, and left everything as it was. */
function refused(result, message, { branch = "main", status = "" } = {}) {
  assert.equal(result.status, 1, result.stdout + result.stderr)
  assert.match(result.stderr, message)
  assert.equal(git("branch", "--show-current"), branch)
  assert.equal(git("status", "--porcelain"), status)
  assert.equal(git("branch", "--list", "release/*"), "")
}

beforeEach(() => {
  work = mkdtempSync(join(tmpdir(), "release-test-"))
  repo = join(work, "repo")
  bin = join(work, "bin")
  mkdirSync(repo)
  mkdirSync(bin)
  command("git-cliff", GIT_CLIFF)
  writeVersion("0.1.0")
  writeFileSync(join(repo, "CHANGELOG.md"), "")
  git("init", "--quiet", "--initial-branch=main")
  for (const remote of REMOTES) {
    git("init", "--quiet", "--bare", "--initial-branch=main", join(work, remote))
    git("remote", "add", remote, join(work, remote))
  }
  git("add", ".")
  commit("feat: start")
})

afterEach(() => rmSync(work, { recursive: true, force: true }))

for (const [bump, version] of [
  ["patch", "0.1.1"],
  ["minor", "0.2.0"],
  ["major", "1.0.0"]
])
  test(`C1: ${bump} makes one commit with the version and the changelog, nothing pushed or tagged`, () => {
    const remotes = () => REMOTES.map((remote) => git("ls-remote", remote))
    const before = remotes()
    const { status, stdout, stderr } = release([bump])
    assert.equal(status, 0, stderr)
    assert.equal(git("branch", "--show-current"), `release/v${version}`)
    assert.equal(git("log", "--format=%s", "main..HEAD"), `chore(release): ${version}`)
    assert.equal(git("status", "--porcelain"), "")
    assert.deepEqual([...new Set(versions())], [version])
    assert.ok(read("CHANGELOG.md").startsWith(`## ${version}\n\n- feat: start\n`))

    assert.equal(git("tag", "--list"), "")
    assert.deepEqual(remotes(), before)
    assert.ok(stdout.includes(`git push -u fork release/v${version}`), stdout)
    assert.doesNotMatch(stdout, /admin/)
  })

test("--dry-run changes nothing and shows the changelog", () => {
  const { status, stdout } = release(["patch", "--dry-run"])
  assert.equal(status, 0)
  assert.match(stdout, /^Release 0\.1\.0 -> 0\.1\.1$/m)
  assert.match(stdout, /^## 0\.1\.1\n\n- feat: start$/m)
  assert.equal(git("status", "--porcelain"), "")
  assert.equal(git("branch", "--list"), "* main")
})

test("C2: without git-cliff", () => {
  // Only git is there.
  const only = join(work, "only")
  mkdirSync(only)
  const path = execFileSync("bash", ["-c", "command -v git"])
  symlinkSync(path.toString().trim(), join(only, "git"))
  refused(release(["patch"], { PATH: only }), /git-cliff/)
})

test("C3: nothing new since the last release", () => {
  released("0.3.0")
  refused(release(["patch"]), /no commits since v0\.3\.0/)
})

test("C3: a merge commit is nothing new", () => {
  git("switch", "--quiet", "-c", "side")
  git("switch", "--quiet", "main")
  released("0.3.0")
  git("merge", "--quiet", "--no-ff", "-m", "Merge branch 'side'", "side", "-s", "ours")
  git("push", "--quiet", "origin", "main")
  refused(release(["patch"]), /no commits since v0\.3\.0/)
})

test("a tag that is not a version does not reach git", () => {
  // git describe prints the name inside the tag object, not the one of the ref.
  const object = execFileSync("git", ["mktag"], {
    cwd: repo,
    env: gitEnv,
    input: `object ${git("rev-parse", "HEAD")}\ntype commit\ntag --output=${work}/written\ntagger t <t@example.com> 0 +0000\n\nx\n`,
    encoding: "utf8"
  }).trim()
  git("push", "--quiet", "origin", `${object}:refs/tags/v0.3.5`)
  commit("feat: later")
  refused(release(["patch"]), /is not a version/)
  assert.ok(!readdirSync(work).includes("written"))
})

test("C37: starts only from a clean main", () => {
  git("switch", "--quiet", "-c", "topic")
  refused(release(["patch"]), /start from main/, { branch: "topic" })
  git("switch", "--quiet", "main")
  writeFileSync(join(repo, "stray"), "")
  refused(release(["patch"]), /must be clean/, { status: "?? stray" })
  assert.deepEqual([...new Set(versions())], ["0.1.0"])
})

test("C38: the branch of the release is there", () => {
  assert.equal(release(["patch"]).status, 0)
  const sha = git("rev-parse", "release/v0.1.1")
  git("switch", "--quiet", "main")
  const { status, stderr } = release(["patch"])
  assert.equal(status, 1)
  assert.match(stderr, /release\/v0\.1\.1/)
  assert.equal(git("rev-parse", "release/v0.1.1"), sha)
  assert.equal(git("branch", "--show-current"), "main")
})

test("C47: main is not the one of origin", () => {
  git("commit", "--quiet", "--allow-empty", "-m", "feat: not pushed")
  refused(release(["patch"]), /is not main of origin/)
  git("push", "--quiet", "origin", "main")
  git("reset", "--quiet", "--hard", "HEAD~1")
  refused(release(["patch"]), /is not main of origin/)
})

test("C47: somebody else moved main of origin", () => {
  const other = join(work, "other")
  git("clone", "--quiet", join(work, "origin"), other)
  git("-C", other, "commit", "--quiet", "--allow-empty", "-m", "feat: other")
  git("-C", other, "push", "--quiet", "origin", "main")
  refused(release(["patch"]), /is not main of origin/)
})

test("C48: a tag that only origin has", () => {
  released("0.4.0")
  commit("fix: later")
  git("tag", "-d", "v0.4.0")
  const { status, stderr } = release(["patch"])
  assert.equal(status, 0, stderr)
  assert.match(read("CHANGELOG.md"), /^## 0\.4\.1\n\n- fix: later\n\n/)
})

test("C53: a failed step keeps what the developer changed meanwhile", () => {
  writeFileSync(join(repo, "README.md"), "old\n")
  git("add", ".")
  commit("docs: readme")
  command("npm", "echo new > README.md; exit 1")
  refused(release(["patch"]), /The release stopped/, { status: "M README.md" })
})

for (const signal of ["SIGTERM", "SIGHUP"])
  test(`C53: ${signal} during a step leaves nothing behind`, () => {
    // To the whole group, as a closed terminal does it.
    command("npm", `kill -${signal.slice(3)} $PPID $$; sleep 5`)
    refused(release(["patch"]), /nothing was changed/)
  })

test("C53: a failed commit leaves nothing behind", () => {
  mkdirSync(join(repo, ".git/hooks"), { recursive: true })
  writeFileSync(join(repo, ".git/hooks/pre-commit"), "#!/bin/sh\nexit 1\n")
  chmodSync(join(repo, ".git/hooks/pre-commit"), 0o755)
  refused(release(["patch"]), /nothing was changed/)
  assert.deepEqual([...new Set(versions())], ["0.1.0"])
  assert.equal(read("CHANGELOG.md"), "")
})

test("C53: an undo that fails says how to finish it", () => {
  // Git refuses to change the index while this file is there.
  command("git-cliff", "[[ $1 != --version ]] || exit 0; touch .git/index.lock; exit 1")
  const { status, stderr } = release(["patch"])
  assert.equal(status, 1)
  assert.match(stderr, /the undo failed[^]*git switch main\n.*release\/v0\.1\.1\n$/)
})

for (const args of [
  ["tag"],
  ["toString"],
  ["0.4.0"],
  ["patch", "minor"],
  ["patch", "--no-push"],
  []
])
  test(`refuses: ${args.join(" ") || "no argument"}`, () => {
    refused(release(args), /./)
  })
