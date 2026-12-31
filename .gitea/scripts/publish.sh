#!/usr/bin/env bash
# Uploads the archives of pack.sh to https://npm.lab.local, in the order of .gitea/packages. Nothing is
# installed or built here, and no script of a package runs.
#
# Usage: publish.sh --check <tag>                    compare the tag with the versions, upload nothing
#        publish.sh <tag> <directory of the archives>
#        (tag = vX.Y.Z or vX.Y.Z-pre.N, e.g. $GITHUB_REF_NAME)
# Env:   NODE_AUTH_TOKEN         registry token (secret NPM_LAB_TOKEN)
#        PUBLISH_DRY_RUN=1       run `npm publish --dry-run` instead
#
# Dist-tag: a prerelease X.Y.Z-pre.N goes to "pre"; a release whose major is below the registry's
# current latest goes to "legacy-<major>", so a hotfix of an earlier major never moves "latest"; anything
# else goes to "latest".
# A version that is already published counts as success, so a re-run of the workflow finishes the
# packages that are left.
set -euo pipefail
unset CDPATH

REGISTRY="https://npm.lab.local/"

usage() {
  echo "usage: publish.sh --check <tag> | publish.sh <tag> <directory of the archives>" >&2
  exit 2
}

(($# == 2)) || usage
check_only=0
if [[ "$1" == --check ]]; then
  check_only=1
  tag=$2
else
  tag=$1
  archives=$(cd "$2" && pwd)
fi
[[ "$tag" == v?* ]] || usage
version="${tag#v}"

cd "$(dirname "${BASH_SOURCE[0]}")/../.."
mapfile -t packages < <(grep -vE '^[[:space:]]*(#|$)' .gitea/packages)

for dir in "${packages[@]}"; do
  actual=$(jq -r .version "$dir/package.json")
  if [[ "$actual" != "$version" ]]; then
    echo "${dir} has version ${actual}, tag ${tag} expects ${version}" >&2
    exit 1
  fi
done
if ((check_only)); then
  echo "every package has version ${version}"
  exit 0
fi

# The name that `npm pack` gives: @scope/name 1.2.3 -> scope-name-1.2.3.tgz
archive_of() {
  local name
  name=$(jq -r .name "$1/package.json")
  name=${name#@}
  printf '%s/%s-%s.tgz' "$archives" "${name//\//-}" "$version"
}

# npm takes the name, the version and publishConfig from the archive, which was packed next to code of
# dependencies. So its package.json must be the one of the commit, and every archive is checked before
# the first upload.
for dir in "${packages[@]}"; do
  archive=$(archive_of "$dir")
  if [[ ! -f "$archive" ]]; then
    echo "no archive ${archive}" >&2
    exit 1
  fi
  if ! tar -xzOf "$archive" package/package.json | cmp -s - "$dir/package.json"; then
    echo "package.json in ${archive} is not ${dir}/package.json" >&2
    exit 1
  fi
done

dry_run=()
if [[ "${PUBLISH_DRY_RUN:-0}" == 1 ]]; then
  dry_run=(--dry-run)
fi

umask 077
npmrc=$(mktemp)
trap 'rm -f "$npmrc"' EXIT
# Literal ${NODE_AUTH_TOKEN}: npm expands it, the token never lands on disk.
# shellcheck disable=SC2016
printf '%s\n' "registry=${REGISTRY}" '//npm.lab.local/:_authToken=${NODE_AUTH_TOKEN}' > "$npmrc"

# The dist-tag of a package, see the head of this file. npm requires an explicit one for prereleases.
dist_tag_of() {
  if [[ "$version" == *-* ]]; then
    local pre="${version#*-}"
    echo "${pre%%.*}"
    return
  fi
  local name latest
  name=$(jq -r .name "$1/package.json")
  latest=$(npm view "$name" dist-tags.latest --userconfig "$npmrc" --registry "$REGISTRY" 2> /dev/null || true)
  if [[ -n "$latest" ]] && ((${version%%.*} < ${latest%%.*})); then
    echo "legacy-${version%%.*}"
  else
    echo latest
  fi
}

for dir in "${packages[@]}"; do
  archive=$(archive_of "$dir")
  dist_tag=$(dist_tag_of "$dir")
  echo "::group::publish ${archive##*/} (${dist_tag})"
  code=0
  output=$(npm publish "$archive" "${dry_run[@]}" \
    --userconfig "$npmrc" --registry "$REGISTRY" \
    --access public --tag "$dist_tag" --ignore-scripts 2>&1) || code=$?
  printf '%s\n' "$output"
  echo "::endgroup::"
  if ((code != 0)); then
    if grep -qE 'EPUBLISHCONFLICT|E409|previously published|cannot publish over' <<< "$output"; then
      echo "${archive##*/} is already published"
    else
      exit "$code"
    fi
  fi
done
