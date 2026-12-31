// The steps of checks.sh, with stand-ins for the scanners: no network, no findings.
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
  writeFileSync
} from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { after, before, describe, test } from "node:test"
import { fileURLToPath } from "node:url"

const ROOT = fileURLToPath(new URL("../..", import.meta.url))
const git = (...args) => execFileSync("git", args, { cwd: ROOT, encoding: "utf8" }).trim()

let work, bin

/** Runs one step in this repository; `calls` are the calls of the scanners. */
function run(step, env = {}) {
  const log = join(work, "calls.log")
  writeFileSync(log, "")
  const result = spawnSync("bash", [".gitea/scripts/checks.sh", step], {
    cwd: ROOT,
    encoding: "utf8",
    env: {
      ...process.env,
      BASE_SHA: "",
      HEAD_SHA: "",
      ...env,
      PATH: `${bin}:${process.env.PATH}`,
      CALLS: log
    }
  })
  const calls = readFileSync(log, "utf8")
    .split("\n")
    .filter(Boolean)
    .map((line) => line.split("\t"))
  return { ...result, calls }
}

before(() => {
  work = mkdtempSync(join(tmpdir(), "checks-test-"))
  bin = join(work, "bin")
  mkdirSync(bin)
  for (const name of ["lab-check-workflows", "actionlint", "zizmor", "gitleaks", "lab-scan"]) {
    writeFileSync(
      join(bin, name),
      `#!/usr/bin/env bash
(IFS=$'\\t'; printf '%s\\n' "${name}"$'\\t'"$*") >> "$CALLS"
[[ " \${FAILING:-} " != *" ${name} "* ]]
`
    )
    chmodSync(join(bin, name), 0o755)
  }
})

after(() => rmSync(work, { recursive: true, force: true }))

describe("gitleaks", () => {
  const head = git("rev-parse", "HEAD")

  test("reads the commits of the pull request", () => {
    const env = { BASE_SHA: head, HEAD_SHA: head }
    const { status, calls, stderr } = run("gitleaks", env)
    assert.equal(status, 0, stderr)
    assert.equal(calls[0][1], "git")
    assert.ok(calls[0].includes(`--log-opts=${head}..${head}`))
  })

  test("reads the whole tree without a pull request", () => {
    const { status, calls } = run("gitleaks")
    assert.equal(status, 0)
    assert.equal(calls[0][1], "dir")
  })

  test("fails for a commit that the clone does not have", () => {
    const env = { BASE_SHA: "f".repeat(40), HEAD_SHA: head }
    const { status, calls, stderr } = run("gitleaks", env)
    assert.equal(status, 1)
    assert.match(stderr, /is not in this clone/)
    assert.deepEqual(calls, [])
  })
})

test("workflows: every tool runs, also after a failed one", () => {
  const { status, calls } = run("workflows", {
    FAILING: "lab-check-workflows"
  })
  assert.equal(status, 1)
  assert.deepEqual(
    calls.map(([tool]) => tool),
    ["lab-check-workflows", "actionlint", "zizmor"]
  )
  for (const dir of [".gitea/workflows", ".github/workflows"])
    for (const file of readdirSync(join(ROOT, dir)))
      for (const call of calls.slice(1)) assert.ok(call.includes(`${dir}/${file}`), file)
})

describe("scan-config", () => {
  test("every Dockerfile, and the nightly scan names the same files", () => {
    const { status, calls, stderr } = run("scan-config")
    assert.equal(status, 0, stderr)
    const dockerfiles = git("ls-files")
      .split("\n")
      .filter((file) => /(^|\/|\.)Dockerfile(\.[^/]*)?$/.test(file))
      .filter((file) => !file.endsWith(".dockerignore"))
    assert.ok(dockerfiles.length > 0)
    assert.deepEqual(calls, [["lab-scan", "config", ...dockerfiles]])

    const nightly = readFileSync(join(ROOT, ".gitea/workflows/security.yml"), "utf8")
    assert.ok(nightly.includes(`run: lab-scan nightly ${dockerfiles.join(" ")}\n`))
  })

  test("fails with the scanner", () => {
    assert.equal(run("scan-config", { FAILING: "lab-scan" }).status, 1)
  })
})
