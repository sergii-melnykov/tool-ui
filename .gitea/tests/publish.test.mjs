// pack.sh and publish.sh on two made-up packages, with a stand-in for `npm publish` and `npm view`: no
// network.
// The last test reads the real .gitea/packages.
// Run: bash .gitea/scripts/checks.sh scripts
import assert from "node:assert/strict"
import { execFileSync, spawnSync } from "node:child_process"
import {
  chmodSync,
  cpSync,
  existsSync,
  globSync,
  linkSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  truncateSync,
  writeFileSync
} from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, describe, test } from "node:test"
import { fileURLToPath } from "node:url"
import { gunzipSync, gzipSync } from "node:zlib"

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
      NPM_VIEW: "",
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
const distTags = (calls) => calls.map((call) => call[call.indexOf("--tag") + 1])
const lastLine = (stdout) => stdout.trimEnd().split("\n").at(-1)
const tar = (...args) => execFileSync("tar", args, { encoding: "utf8" })

/** Adds members to the archive of `kit`, as code that runs next to the packing could. */
function addToArchive(prepare, ...tarArgs) {
  const extra = mkdtempSync(join(work, "extra-"))
  prepare(extra)
  const added = join(work, "added.tar")
  execFileSync("tar", ["-cPf", added, ...tarArgs], { cwd: extra })
  const archive = join(archives, "scope-kit-1.2.3.tgz")
  const members = gunzipSync(readFileSync(archive))
  // Without the empty blocks that end an archive.
  const end = members.findLastIndex((byte) => byte !== 0) + 1
  const kept = members.subarray(0, Math.ceil(end / 512) * 512)
  writeFileSync(archive, gzipSync(Buffer.concat([kept, readFileSync(added)])))
}

beforeEach(() => {
  work = mkdtempSync(join(tmpdir(), "publish-test-"))
  repo = join(work, "repo")
  archives = join(work, "archives")
  log = join(work, "calls.log")
  mkdirSync(join(work, "bin"))
  mkdirSync(join(work, "uploaded"))
  cpSync(join(ROOT, ".gitea/scripts"), join(repo, ".gitea/scripts"), {
    recursive: true
  })
  writeFileSync(join(repo, ".gitea/packages"), "# base first\npackages/base\n\npackages/kit\n")
  setVersion("1.2.3")
  // `npm publish` only writes its arguments to the log, keeps the archive in `uploaded` and answers with
  // $NPM_OUTPUT, for the package $NPM_OUTPUT_FOR only when that is set.
  // `npm view` prints $NPM_VIEW, the version of the dist-tag "latest", or fails with that error code
  // (E404 when it is empty).
  const npm = execFileSync("bash", ["-c", "command -v npm"], {
    encoding: "utf8"
  }).trim()
  const stub = join(work, "bin/npm")
  writeFileSync(
    stub,
    `#!/usr/bin/env bash
if [[ "$1" == view ]]; then
  if [[ "\${NPM_VIEW:=E404}" != E* ]]; then printf '"%s"\\n' "$NPM_VIEW"; exit 0; fi
  printf '{"error": {"code": "%s"}}\\n' "$NPM_VIEW"
  echo "npm error code $NPM_VIEW" >&2
  exit 1
fi
[[ "$1" == publish ]] || exec "${npm}" "$@"
(IFS=$'\\t'; printf '%s\\n' "$*") >> "$CALLS"
cp "$2" "${work}/uploaded/"
if [[ -n "\${NPM_OUTPUT:-}" && "$2" == *"\${NPM_OUTPUT_FOR:-}"* ]]; then echo "$NPM_OUTPUT" >&2; exit 7; fi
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
    const { status, calls, stdout, stderr } = run("publish.sh", ["v1.2.3", archives])
    assert.equal(status, 0, stderr)
    assert.equal(lastLine(stdout), "uploaded 2, already published 0")
    assert.doesNotMatch(stdout, /WARNING/)
    assert.deepEqual(uploaded(calls), ["scope-base-1.2.3.tgz", "scope-kit-1.2.3.tgz"])
    for (const call of calls) {
      assert.ok(call.includes("--ignore-scripts"))
      assert.ok(!call.includes("--dry-run"))
      assert.equal(call[call.indexOf("--tag") + 1], "latest")
      assert.equal(call[call.indexOf("--registry") + 1], "https://npm.lab.local/")
    }
  })

  test("uploads the files of the archive in an archive of its own", () => {
    const kit = join(repo, "packages/kit")
    mkdirSync(join(kit, "dist"))
    writeFileSync(join(kit, "dist/a b.js"), "export {};\n")
    writeFileSync(join(kit, "cli.sh"), "#!/bin/sh\n")
    chmodSync(join(kit, "cli.sh"), 0o755)
    // Rules that npm applies when it packs a directory: they take no file out of a finished archive.
    writeFileSync(join(kit, "dist/.npmignore"), "nothing\n")
    pack()
    addToArchive((dir) => {
      mkdirSync(join(dir, "package/dist"), { recursive: true })
      writeFileSync(join(dir, "package/dist/nothing"), "")
    }, "package/dist/nothing")
    const { status, calls, stderr } = run("publish.sh", ["v1.2.3", archives])
    assert.equal(status, 0, stderr)
    const name = "scope-kit-1.2.3.tgz"
    assert.notEqual(calls[1][1], join(archives, name))
    const files = (archive) => tar("-tzf", archive).trim().split("\n").sort()
    const sent = join(work, "uploaded", name)
    assert.ok(files(sent).includes("package/dist/a b.js"))
    assert.ok(files(sent).includes("package/dist/nothing"))
    assert.deepEqual(files(sent), files(join(archives, name)))
    assert.equal(
      tar("-xzOf", sent, "package/package.json"),
      readFileSync(join(kit, "package.json"), "utf8")
    )
    assert.match(tar("-tvzf", sent), /^-rwxr-xr-x 0\/0 .* package\/cli\.sh$/m)
    assert.match(tar("-tvzf", sent), /^-rw-r--r-- 0\/0 .* package\/package\.json$/m)
  })

  test("a prerelease goes to the dist-tag of its preid, whatever latest is", () => {
    setVersion("1.3.0-dev.4")
    pack()
    const env = { NPM_VIEW: "2.0.0" }
    const { calls } = run("publish.sh", ["v1.3.0-dev.4", archives], env)
    assert.deepEqual(distTags(calls), ["dev", "dev"])
  })

  for (const [version, latest, tag] of [
    ["1.2.3", "1.2.2", "latest"],
    ["1.2.3", "1.2.3", "latest"],
    ["1.10.0", "1.9.0", "latest"],
    ["2.0.0", "1.9.0", "latest"],
    ["1.2.3", "1.2.3-dev.4", "latest"],
    ["1.2.3", "1.2.4", "previous"],
    ["1.9.0", "1.10.0", "previous"],
    ["1.2.3", "1.3.0-dev.0", "previous"],
    ["1.2.3", "2.0.0", "legacy-1"],
    ["2.0.1", "10.0.0", "legacy-2"]
  ])
    test(`${version} with latest ${latest} goes to "${tag}"`, () => {
      setVersion(version)
      pack()
      const env = { NPM_VIEW: latest }
      const args = [`v${version}`, archives]
      const { calls, stderr } = run("publish.sh", args, env)
      assert.deepEqual(distTags(calls), [tag, tag])
      const said = stderr.includes(
        `latest of @scope/kit is ${latest}: ${version} goes to the dist-tag ${tag}`
      )
      assert.equal(said, tag !== "latest")
    })

  for (const answer of ["E401", "E502", "EAI_AGAIN", "not a version"])
    test(`uploads nothing when the registry answers "${answer}" for latest`, () => {
      pack()
      const env = { NPM_VIEW: answer }
      const { status, calls, stderr } = run("publish.sh", ["v1.2.3", archives], env)
      assert.equal(status, 1)
      assert.match(stderr, /cannot read the dist-tag latest of @scope\/base/)
      assert.deepEqual(calls, [])
    })

  test("PUBLISH_DRY_RUN=1 asks npm for a dry run and needs no token", () => {
    pack()
    const env = { PUBLISH_DRY_RUN: "1", NODE_AUTH_TOKEN: "" }
    const { calls, stdout } = run("publish.sh", ["v1.2.3", archives], env)
    assert.equal(calls.length, 2)
    for (const call of calls) assert.ok(call.includes("--dry-run"))
    assert.equal(lastLine(stdout), "dry run: checked 2, uploaded 0")
  })

  test("uploads nothing without a token", () => {
    pack()
    const env = { NODE_AUTH_TOKEN: "" }
    const { status, calls, stderr } = run("publish.sh", ["v1.2.3", archives], env)
    assert.equal(status, 1)
    assert.match(stderr, /NODE_AUTH_TOKEN is empty/)
    assert.deepEqual(calls, [])
  })

  describe("a version that is already published", () => {
    const NPM_OUTPUT = "npm error You cannot publish over the previously published versions: 1.2.3."

    test("counts as success, the rest is uploaded", () => {
      pack()
      const env = { NPM_OUTPUT, NPM_OUTPUT_FOR: "scope-base" }
      const args = ["v1.2.3", archives]
      const { status, calls, stdout } = run("publish.sh", args, env)
      assert.equal(status, 0)
      assert.equal(calls.length, 2)
      assert.doesNotMatch(stdout, /WARNING/)
      assert.equal(lastLine(stdout), "uploaded 1, already published 1")
    })

    test("gives a warning when it is every package", () => {
      pack()
      const args = ["v1.2.3", archives]
      const { status, stdout } = run("publish.sh", args, { NPM_OUTPUT })
      assert.equal(status, 0)
      assert.match(stdout, /^WARNING: nothing was uploaded/m)
      assert.equal(lastLine(stdout), "uploaded 0, already published 2")
    })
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

  test("a header that names a second package.json to npm only is not passed on", () => {
    pack()
    // The value of `comment` holds a newline and a whole record: a reader that splits the header at
    // newlines takes package/other for package/package.json. GNU tar reads the length of a record.
    addToArchive(
      (dir) => {
        mkdirSync(join(dir, "package"))
        writeFileSync(join(dir, "package/other"), '{"name":"other"}')
      },
      "--format=pax",
      "--pax-option=comment:=x\n30 path=package/package.json",
      "package/other"
    )
    const name = "scope-kit-1.2.3.tgz"
    const headers = (file) => gunzipSync(readFileSync(file)).toString("latin1")
    assert.match(headers(join(archives, name)), /comment=x\n30 path=/)
    const { status, stderr } = run("publish.sh", ["v1.2.3", archives])
    assert.equal(status, 0, stderr)
    const sent = join(work, "uploaded", name)
    assert.doesNotMatch(headers(sent), /comment=|path=/)
    assert.equal(tar("-xzOf", sent, "package/other"), '{"name":"other"}')
  })

  describe("uploads nothing when an archive has", () => {
    const manifest = JSON.stringify({ name: "other", version: "9.9.9" })
    const refused = (message) => {
      const { status, calls, stderr } = run("publish.sh", ["v1.2.3", archives])
      assert.equal(status, 1)
      assert.match(stderr, message)
      assert.deepEqual(calls, [])
    }

    test("a second */package.json, which npm would take", () => {
      pack()
      addToArchive((dir) => {
        mkdirSync(join(dir, "x"))
        writeFileSync(join(dir, "x/package.json"), manifest)
      }, "x/package.json")
      refused(/x\/package\.json\n.*has a member outside package\//)
    })

    test("a second package/package.json", () => {
      pack()
      addToArchive((dir) => {
        mkdirSync(join(dir, "package"))
        writeFileSync(join(dir, "package/package.json"), manifest)
      }, "package/package.json")
      refused(/is not packages\/kit\/package\.json/)
    })

    for (const path of ["package/../x/package.json", "../package.json", "/package/package.json"])
      test(`the path ${path}`, () => {
        pack()
        addToArchive(
          (dir) => writeFileSync(join(dir, "file"), manifest),
          `--transform=s,^file$,${path},`,
          "file"
        )
        refused(/has a member outside package\//)
      })

    test("a symbolic link", () => {
      pack()
      addToArchive((dir) => {
        mkdirSync(join(dir, "package"))
        symlinkSync("/etc/hostname", join(dir, "package/link"))
      }, "package/link")
      refused(/package\/link -> .*\n.*not a file or a directory/)
    })

    test("a hard link", () => {
      pack()
      addToArchive(
        (dir) => {
          mkdirSync(join(dir, "package"))
          writeFileSync(join(dir, "package/one"), "")
          linkSync(join(dir, "package/one"), join(dir, "package/two"))
        },
        "package/one",
        "package/two"
      )
      refused(/not a file or a directory/)
    })

    test("a path with a newline", () => {
      pack()
      addToArchive((dir) => {
        mkdirSync(join(dir, "package"))
        writeFileSync(join(dir, "package/a\nb"), "")
      }, "package/a\nb")
      refused(/not printable ASCII/)
    })

    for (const [kind, size, ...tarArgs] of [
      ["100 MiB of zeros", 100 * 1024 * 1024],
      ["a sparse file of 1 TiB", 2 ** 40, "--sparse"]
    ])
      test(kind, () => {
        pack()
        addToArchive(
          (dir) => {
            mkdirSync(join(dir, "package"))
            writeFileSync(join(dir, "package/big"), "")
            truncateSync(join(dir, "package/big"), size)
          },
          ...tarArgs,
          "package/big"
        )
        refused(/unpacks to more than 104857600 bytes/)
      })

    test("more than 10000 members", () => {
      pack()
      addToArchive(
        (dir) => {
          mkdirSync(join(dir, "package"))
          writeFileSync(join(dir, "package/one"), "")
          writeFileSync(join(dir, "list"), "package/one\n".repeat(10_000))
        },
        "--hard-dereference",
        "--files-from=list"
      )
      refused(/has more than 10000 members/)
    })

    test("a .npmrc", () => {
      pack()
      addToArchive((dir) => {
        mkdirSync(join(dir, "package"))
        writeFileSync(join(dir, "package/.npmrc"), "strict-ssl=false\n")
      }, "package/.npmrc")
      refused(/has a \.npmrc/)
    })
  })

  test("uploads nothing when an archive is a symbolic link", () => {
    pack()
    const archive = join(archives, "scope-kit-1.2.3.tgz")
    cpSync(archive, join(work, "elsewhere.tgz"))
    rmSync(archive)
    symlinkSync(join(work, "elsewhere.tgz"), archive)
    const { status, calls } = run("publish.sh", ["v1.2.3", archives])
    assert.equal(status, 1)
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
