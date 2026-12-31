// pack.sh and publish.sh on two made-up packages, with a stand-in for `npm publish`: no network.
// The last test reads the real .gitea/packages.
// Run: bash .gitea/scripts/checks.sh scripts
import assert from "node:assert/strict"
import { execFileSync, spawnSync } from "node:child_process"
import {
  chmodSync,
  cpSync,
  existsSync,
  globSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync
} from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, describe, test } from "node:test"
import { fileURLToPath } from "node:url"

const ROOT = fileURLToPath(new URL("../..", import.meta.url))
const readJson = (path) => JSON.parse(readFileSync(path, "utf8"))

let work, repo, archives, log

function setVersion(version) {
  // Packing must run none of these scripts: each would leave the file `ran`.
  const scripts = Object.fromEntries(
    ["prepare", "prepack", "postpack", "prepublishOnly"].map((name) => [name, `touch ${work}/ran`])
  )
  for (const name of ["base", "kit"]) {
    mkdirSync(join(repo, "packages", name), { recursive: true })
    writeFileSync(
      join(repo, "packages", name, "package.json"),
      JSON.stringify({ name: `@scope/${name}`, version, scripts })
    )
  }
}

function run(script, args, env = {}) {
  writeFileSync(log, "")
  const result = spawnSync("bash", [join(repo, ".gitea/scripts", script), ...args], {
    cwd: work,
    encoding: "utf8",
    env: {
      ...process.env,
      PUBLISH_DRY_RUN: "",
      NODE_AUTH_TOKEN: "token-of-the-test",
      NPM_LATEST: "",
      ...env,
      PATH: `${join(work, "bin")}:${process.env.PATH}`,
      CALLS: log
    }
  })
  const calls = readFileSync(log, "utf8")
    .split("\n")
    .filter(Boolean)
    .map((line) => line.split("\t"))
  return { ...result, calls }
}

const pack = () => {
  const { status, stderr } = run("pack.sh", [archives])
  assert.equal(status, 0, stderr)
}
const uploaded = (calls) => calls.map(([, file]) => file.split("/").at(-1))

beforeEach(() => {
  work = mkdtempSync(join(tmpdir(), "publish-test-"))
  repo = join(work, "repo")
  archives = join(work, "archives")
  log = join(work, "calls.log")
  mkdirSync(join(work, "bin"))
  cpSync(join(ROOT, ".gitea/scripts"), join(repo, ".gitea/scripts"), {
    recursive: true
  })
  writeFileSync(join(repo, ".gitea/packages"), "# base first\npackages/base\n\npackages/kit\n")
  setVersion("1.2.3")
  // `npm publish` only writes its arguments to the log and answers with $NPM_OUTPUT.
  // `npm view` answers with $NPM_LATEST, the version of the dist-tag "latest" in the registry.
  const npm = execFileSync("bash", ["-c", "command -v npm"], {
    encoding: "utf8"
  }).trim()
  const stub = join(work, "bin/npm")
  writeFileSync(
    stub,
    `#!/usr/bin/env bash
if [[ "$1" == view ]]; then
  [[ -n "\${NPM_LATEST:-}" ]] || exit 1
  echo "$NPM_LATEST"
  exit 0
fi
[[ "$1" == publish ]] || exec "${npm}" "$@"
(IFS=$'\\t'; printf '%s\\n' "$*") >> "$CALLS"
if [[ -n "\${NPM_OUTPUT:-}" ]]; then echo "$NPM_OUTPUT" >&2; exit 7; fi
`
  )
  chmodSync(stub, 0o755)
})

afterEach(() => rmSync(work, { recursive: true, force: true }))

describe("pack.sh", () => {
  test("makes one archive for each package and runs no package script", () => {
    pack()
    assert.deepEqual(readdirSync(archives).toSorted(), [
      "scope-base-1.2.3.tgz",
      "scope-kit-1.2.3.tgz"
    ])
    assert.ok(!existsSync(join(work, "ran")))
  })
})

describe("publish.sh", () => {
  test("uploads the archives in the order of the list, without scripts", () => {
    pack()
    const { status, calls, stderr } = run("publish.sh", ["v1.2.3", archives])
    assert.equal(status, 0, stderr)
    assert.deepEqual(uploaded(calls), ["scope-base-1.2.3.tgz", "scope-kit-1.2.3.tgz"])
    for (const call of calls) {
      assert.ok(call.includes("--ignore-scripts"))
      assert.ok(!call.includes("--dry-run"))
      assert.equal(call[call.indexOf("--tag") + 1], "latest")
      assert.equal(call[call.indexOf("--registry") + 1], "https://npm.lab.local/")
    }
  })

  test("a prerelease goes to the dist-tag of its preid", () => {
    setVersion("1.3.0-dev.4")
    pack()
    const { calls } = run("publish.sh", ["v1.3.0-dev.4", archives])
    assert.equal(calls.length, 2)
    for (const call of calls) assert.equal(call[call.indexOf("--tag") + 1], "dev")
  })

  for (const [version, latest, tag] of [
    ["1.2.3", "2.0.0", "legacy-1"],
    ["2.0.1", "10.0.0", "legacy-2"],
    ["1.2.3", "1.9.0", "latest"],
    ["2.0.0", "1.9.0", "latest"],
    ["1.3.0-dev.4", "2.0.0", "dev"]
  ])
    test(`${version} with latest ${latest} goes to "${tag}"`, () => {
      setVersion(version)
      pack()
      const env = { NPM_LATEST: latest }
      const { calls } = run("publish.sh", [`v${version}`, archives], env)
      assert.equal(calls.length, 2)
      for (const call of calls) assert.equal(call[call.indexOf("--tag") + 1], tag)
    })

  test("PUBLISH_DRY_RUN=1 asks npm for a dry run", () => {
    pack()
    const env = { PUBLISH_DRY_RUN: "1" }
    const { calls } = run("publish.sh", ["v1.2.3", archives], env)
    assert.equal(calls.length, 2)
    for (const call of calls) assert.ok(call.includes("--dry-run"))
  })

  test("a published version counts as success, the rest is uploaded", () => {
    pack()
    const env = {
      NPM_OUTPUT: "npm error You cannot publish over the previously published versions: 1.2.3."
    }
    const { status, calls } = run("publish.sh", ["v1.2.3", archives], env)
    assert.equal(status, 0)
    assert.equal(calls.length, 2)
  })

  test("any other error of npm stops the upload", () => {
    pack()
    const env = { NPM_OUTPUT: "npm error code E401" }
    const { status, calls, stdout } = run("publish.sh", ["v1.2.3", archives], env)
    assert.equal(status, 7)
    assert.equal(calls.length, 1)
    assert.match(stdout, /E401/)
  })

  test("uploads nothing when the tag is not the version", () => {
    pack()
    const { status, calls, stderr } = run("publish.sh", ["v1.2.4", archives])
    assert.equal(status, 1)
    assert.match(stderr, /has version 1\.2\.3, tag v1\.2\.4 expects 1\.2\.4/)
    assert.deepEqual(calls, [])
  })

  test("uploads nothing when an archive is missing", () => {
    pack()
    rmSync(join(archives, "scope-kit-1.2.3.tgz"))
    const { status, calls } = run("publish.sh", ["v1.2.3", archives])
    assert.equal(status, 1)
    assert.deepEqual(calls, [])
  })

  test("uploads nothing when an archive has another package.json", () => {
    pack()
    const manifest = join(repo, "packages/kit/package.json")
    const { name, version } = readJson(manifest)
    writeFileSync(manifest, JSON.stringify({ name, version, publishConfig: { tag: "other" } }))
    const { status, calls, stderr } = run("publish.sh", ["v1.2.3", archives])
    assert.equal(status, 1)
    assert.match(stderr, /is not packages\/kit\/package\.json/)
    assert.deepEqual(calls, [])
  })

  test("--check compares the versions and uploads nothing", () => {
    assert.equal(run("publish.sh", ["--check", "v1.2.3"]).status, 0)
    const { status, calls } = run("publish.sh", ["--check", "v1.2.4"])
    assert.equal(status, 1)
    assert.deepEqual(calls, [])
  })

  test("refuses a call without a directory", () => {
    assert.equal(run("publish.sh", ["v1.2.3"]).status, 2)
  })
})

test(".gitea/packages has every public package, after the ones it needs", () => {
  const listed = readFileSync(join(ROOT, ".gitea/packages"), "utf8")
    .split("\n")
    .filter((line) => line.trim() && !line.trim().startsWith("#"))
  const { workspaces = ["."] } = readJson(join(ROOT, "package.json"))
  const manifests = new Map(
    globSync(
      workspaces.map((pattern) => join(pattern, "package.json")),
      { cwd: ROOT }
    ).map((path) => [join(path, ".."), readJson(join(ROOT, path))])
  )
  const isPublic = ([, manifest]) => !manifest.private
  assert.deepEqual(
    listed.toSorted(),
    [...manifests]
      .filter(isPublic)
      .map(([dir]) => dir)
      .toSorted()
  )

  const names = listed.map((dir) => manifests.get(dir).name)
  for (const [index, dir] of listed.entries()) {
    const { dependencies, peerDependencies } = manifests.get(dir)
    for (const name of Object.keys({ ...dependencies, ...peerDependencies }))
      assert.ok(names.indexOf(name) < index, `${name} must stand before ${dir}`)
  }
})
