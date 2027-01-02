// The list of packages of a release, and pack.sh on two made-up packages.
// Run: bash .gitea/scripts/checks.sh scripts
import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import {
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
import { test } from "node:test"
import { fileURLToPath } from "node:url"

const ROOT = fileURLToPath(new URL("../..", import.meta.url))
const readJson = (path) => JSON.parse(readFileSync(path, "utf8"))

test("pack.sh makes one archive for each package and runs no package script", () => {
  const work = mkdtempSync(join(tmpdir(), "pack-test-"))
  try {
    const repo = join(work, "repo")
    cpSync(join(ROOT, ".gitea/scripts/pack.sh"), join(repo, ".gitea/scripts/pack.sh"))
    writeFileSync(join(repo, ".gitea/packages"), "# base first\npackages/base\n\npackages/kit\n")
    // Each of these scripts would leave the file `ran`.
    const scripts = Object.fromEntries(
      ["prepare", "prepack", "postpack", "prepublishOnly"].map((name) => [
        name,
        `touch ${work}/ran`
      ])
    )
    for (const name of ["base", "kit"]) {
      mkdirSync(join(repo, "packages", name), { recursive: true })
      writeFileSync(
        join(repo, "packages", name, "package.json"),
        JSON.stringify({ name: `@scope/${name}`, version: "1.2.3", scripts })
      )
    }
    const { status, stderr } = spawnSync(
      "bash",
      [join(repo, ".gitea/scripts/pack.sh"), join(work, "archives")],
      { encoding: "utf8" }
    )
    assert.equal(status, 0, stderr)
    assert.deepEqual(readdirSync(join(work, "archives")).sort(), [
      "scope-base-1.2.3.tgz",
      "scope-kit-1.2.3.tgz"
    ])
    assert.ok(!existsSync(join(work, "ran")))
  } finally {
    rmSync(work, { recursive: true, force: true })
  }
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
