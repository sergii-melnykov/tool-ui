#!/usr/bin/env bash
# The workflow and security checks of ci.yaml. Runs on runner label lab-check in
# git.lab.local/lab/tool-ci-image and reads no secret. No step runs code of a dependency.
#
# Usage: .gitea/scripts/checks.sh [step...]
# Steps: scripts workflows gitleaks scan-fs scan-config
# Without arguments every step runs, also after a failed one.
#
# Environment:
#   BASE_SHA, HEAD_SHA  the pull request: gitleaks reads its commits only
#
# lab-check-workflows and lab-scan are scripts of the job image; actionlint, zizmor and Trivy are there
# too. On a laptop without them the steps workflows, scan-fs and scan-config fail.
set -euo pipefail
unset CDPATH
cd "$(git rev-parse --show-toplevel)"

# The tests of the scripts of this repository. They need no dependency.
step_scripts() {
  node --test .gitea/tests/*.test.mjs scripts/*.test.mjs
}

# The rules of the lab for workflows (W1 to W12 of its spec), then two linters. All three run, also
# after a failed one.
step_workflows() {
  local files=(.gitea/workflows/*.y*ml .github/workflows/*.y*ml) rc=0
  lab-check-workflows . || rc=1
  # Both look for workflows in .github only, so they get the files of both directories.
  actionlint -config-file .gitea/actionlint.yaml "${files[@]}" || rc=1
  zizmor --offline "${files[@]}" || rc=1
  return "$rc"
}

# The commits of the pull request; the whole tree when run by hand. security.yml reads the whole
# history every night.
step_gitleaks() {
  local args=(--config .gitleaks.toml --redact --no-banner) sha
  if [[ -z "${BASE_SHA:-}" ]]; then
    gitleaks dir . "${args[@]}"
    return
  fi
  # gitleaks finds nothing and passes when git does not know a commit of the range.
  for sha in "$BASE_SHA" "${HEAD_SHA:?HEAD_SHA is empty}"; do
    if ! git rev-parse --quiet --verify "$sha^{commit}" > /dev/null; then
      echo "commit $sha is not in this clone" >&2
      return 1
    fi
  done
  gitleaks git . "${args[@]}" --log-opts="$BASE_SHA..$HEAD_SHA"
}

# Known vulnerabilities in the lock files.
step_scan_fs() {
  lab-scan fs
}

# Every Dockerfile. security.yml names the same files.
step_scan_config() {
  local dockerfiles
  mapfile -t dockerfiles < <(git ls-files -- '*Dockerfile' '*Dockerfile.*' ':!*.dockerignore')
  lab-scan config "${dockerfiles[@]}"
}

run_step() {
  local fn="step_${1//-/_}"
  declare -F "$fn" > /dev/null || { echo "unknown step: $1" >&2; exit 2; }
  echo "::group::$1"
  "$fn"
  echo "::endgroup::"
}

if (($# > 0)); then
  for step in "$@"; do run_step "$step"; done
  exit 0
fi

# Every step runs in its own process, also after a failed one.
failed=()
for step in scripts workflows gitleaks scan-fs scan-config; do
  bash "${BASH_SOURCE[0]}" "$step" || failed+=("$step")
done
if ((${#failed[@]} > 0)); then
  echo "failed checks: ${failed[*]}" >&2
  exit 1
fi
echo "all checks passed"
