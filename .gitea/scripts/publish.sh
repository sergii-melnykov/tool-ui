#!/usr/bin/env bash
# Uploads the archives of pack.sh to https://npm.lab.local, in the order of .gitea/packages. Nothing is
# installed or built here, and no script of a package runs.
#
# Usage: publish.sh --check <tag>                    compare the tag with the versions, upload nothing
#        publish.sh <tag> <directory of the archives>
#        (tag = vX.Y.Z or vX.Y.Z-pre.N, e.g. $GITHUB_REF_NAME)
# Env:   NODE_AUTH_TOKEN         registry token (secret NPM_LAB_TOKEN); a dry run needs none
#        PUBLISH_DRY_RUN=1       run `npm publish --dry-run` instead
#
# The archives come from a stage that ran code of dependencies, so npm never gets one of them: see
# repack below.
#
# Dist-tag: a prerelease X.Y.Z-pre.N goes to "pre". A release goes to "latest", unless the registry has
# a higher latest: then to "legacy-<major>" when its major is lower, else to "previous". So a late
# publish never moves "latest" back.
#
# A version that is already published counts as success, so a re-run of the workflow finishes the
# packages that are left. The last line counts both.
#
# This file is the same in every repository of the lab that publishes npm packages.
set -euo pipefail
unset CDPATH

REGISTRY="https://npm.lab.local/"

usage() {
  echo "usage: publish.sh --check <tag> | publish.sh <tag> <directory of the archives>" >&2
  exit 2
}

fail() {
  echo "$*" >&2
  exit 1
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
[[ "$tag" =~ ^v[0-9]+\.[0-9]+\.[0-9]+(-[0-9A-Za-z.-]+)?$ ]] || usage
version="${tag#v}"

cd "$(dirname "${BASH_SOURCE[0]}")/../.."
mapfile -t packages < <(grep -vE '^[[:space:]]*(#|$)' .gitea/packages)

for dir in "${packages[@]}"; do
  actual=$(jq -r .version "$dir/package.json")
  [[ "$actual" == "$version" ]] || fail "${dir} has version ${actual}, tag ${tag} expects ${version}"
done
if ((check_only)); then
  echo "every package has version ${version}"
  exit 0
fi

dry_run=()
if [[ "${PUBLISH_DRY_RUN:-0}" == 1 ]]; then
  dry_run=(--dry-run)
elif [[ -z "${NODE_AUTH_TOKEN:-}" ]]; then
  fail "NODE_AUTH_TOKEN is empty"
fi

umask 077
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
mkdir "$work/trees" "$work/upload"
npmrc="$work/npmrc"
echo "registry=${REGISTRY}" > "$npmrc"
if [[ -n "${NODE_AUTH_TOKEN:-}" ]]; then
  # Literal ${NODE_AUTH_TOKEN}: npm expands it, the token never lands on disk.
  # shellcheck disable=SC2016
  printf '%s\n' '//npm.lab.local/:_authToken=${NODE_AUTH_TOKEN}' >> "$npmrc"
fi

# The name that `npm pack` gives: @scope/name 1.2.3 -> scope-name-1.2.3.tgz
archive_of() {
  local name
  name=$(jq -r .name "$1/package.json")
  name=${name#@}
  printf '%s-%s.tgz' "${name//\//-}" "$version"
}

# Bounds of one archive: bytes when unpacked, members, seconds for each command that reads it.
MAX_BYTES=$((100 * 1024 * 1024))
MAX_MEMBERS=10000
MAX_SECONDS=60

# repack <package directory> <archive name>: checks an archive, unpacks it and packs the files again
# into $work/upload. Only GNU tar reads the archive, within the bounds above, and npm never does: it takes
# the name, the version and publishConfig (a proxy, a registry) from the last */package.json that its own
# reader sees, and a header can show that reader another path than the one GNU tar unpacks. An archive
# written here has plain headers and one such file, equal to the one of the commit. npm uploads an archive
# as it is, so its `files` and ignore rules leave nothing out, and it reads no .npmrc from it.
repack() {
  local dir=$1 name=$2 rc=0 tree
  local archive="$archives/$name" plain="$work/plain.tar" members="$work/members" paths="$work/paths"
  [[ -f "$archive" && ! -L "$archive" ]] || fail "no archive ${archive}"

  # From here on the size of the input is known, whatever the headers say.
  timeout "$MAX_SECONDS" gzip -dc "$archive" | head -c $((MAX_BYTES + 1)) > "$plain" || rc=$?
  (($(stat -c %s "$plain") <= MAX_BYTES)) || fail "${archive} unpacks to more than ${MAX_BYTES} bytes"
  ((rc == 0)) || fail "cannot read ${archive}"

  # A line of the first list is: type and mode, owner, size, … Names are escaped in the C locale: a
  # control character and a byte that is not ASCII show as a backslash.
  LC_ALL=C timeout "$MAX_SECONDS" tar --numeric-owner -tvf "$plain" > "$members" \
    || fail "cannot read ${archive}"
  LC_ALL=C timeout "$MAX_SECONDS" tar -tPf "$plain" > "$paths" || fail "cannot read ${archive}"
  (($(wc -l < "$members") <= MAX_MEMBERS)) || fail "${archive} has more than ${MAX_MEMBERS} members"
  if grep -v '^[-d]' "$members" >&2; then
    fail "${archive} has a member that is not a file or a directory"
  fi
  # The sum of the sizes: a sparse member is larger than what the archive holds of it.
  awk -v max="$MAX_BYTES" '{ sum += $3 } END { exit sum > max }' "$members" \
    || fail "${archive} unpacks to more than ${MAX_BYTES} bytes"
  if grep -vE '^package/' "$paths" >&2 || grep -E '(^|/)\.\.(/|$)' "$paths" >&2; then
    fail "${archive} has a member outside package/"
  fi
  if grep -F '\' "$paths" >&2; then
    fail "${archive} has a path with a character that is not printable ASCII"
  fi

  tree="$work/trees/$name"
  mkdir "$tree"
  timeout "$MAX_SECONDS" tar -xf "$plain" -C "$tree" --no-same-owner --no-same-permissions \
    || fail "cannot unpack ${archive}"
  cmp -s "$tree/package/package.json" "$dir/package.json" \
    || fail "package.json in ${archive} is not ${dir}/package.json"
  # `npm pack` never packs this file.
  [[ ! -e "$tree/package/.npmrc" ]] || fail "${archive} has a .npmrc"

  # Owner, time and modes as `npm pack` writes them.
  (cd "$tree" && find package -type f -print0 | LC_ALL=C sort -z) \
    | tar -czf "$work/upload/$name" -C "$tree" --null --no-recursion --files-from=- --format=gnu \
      --owner=0 --group=0 --numeric-owner --mtime='1985-10-26 08:15:00Z' --mode='u=rwX,go=rX'
}

# The dist-tag "latest" of a package in the registry, empty when the registry does not have the package.
# Any other answer that names no version is an error: it would hide a higher latest.
latest_of() {
  local answer
  if ! answer=$(npm view "$1" dist-tags.latest --json --userconfig "$npmrc" --registry "$REGISTRY" \
    2> "$work/view.log"); then
    if [[ "$(jq -r '.error.code' <<< "$answer" 2> /dev/null)" != E404 ]]; then
      cat "$work/view.log" >&2
      return 1
    fi
    return 0
  fi
  jq -er 'strings | select(test("^[0-9]+\\.[0-9]+\\.[0-9]+([-+]|$)"))' <<< "$answer" 2> /dev/null
}

# dist_tag_of <package name>: see the head of this file. npm requires an explicit one for prereleases.
dist_tag_of() {
  local pre latest core lower
  if [[ "$version" == *-* ]]; then
    pre=${version#*-}
    echo "${pre%%.*}"
    return
  fi
  latest=$(latest_of "$1") || fail "cannot read the dist-tag latest of $1"
  # A prerelease X.Y.Z-pre.N is lower than the release X.Y.Z, so X.Y.Z of both decides.
  core=${latest%%[-+]*}
  if [[ -z "$core" || "$(printf '%s\n' "$core" "$version" | sort -V | tail -n 1)" == "$version" ]]; then
    echo latest
    return
  fi
  if ((${version%%.*} < ${core%%.*})); then
    lower="legacy-${version%%.*}"
  else
    lower=previous
  fi
  echo "latest of $1 is ${latest}: ${version} goes to the dist-tag ${lower}" >&2
  echo "$lower"
}

# Every archive and every dist-tag is known before the first upload.
names=() dist_tags=()
for dir in "${packages[@]}"; do
  name=$(archive_of "$dir")
  repack "$dir" "$name"
  dist_tag=$(dist_tag_of "$(jq -r .name "$dir/package.json")")
  names+=("$name")
  dist_tags+=("$dist_tag")
done

uploaded=0 present=0
for index in "${!names[@]}"; do
  name=${names[index]} dist_tag=${dist_tags[index]}
  echo "::group::publish ${name} (${dist_tag})"
  code=0
  output=$(npm publish "$work/upload/$name" "${dry_run[@]}" \
    --userconfig "$npmrc" --registry "$REGISTRY" \
    --access public --tag "$dist_tag" --ignore-scripts 2>&1) || code=$?
  printf '%s\n' "$output"
  echo "::endgroup::"
  if ((code == 0)); then
    uploaded=$((uploaded + 1))
  elif grep -qE 'EPUBLISHCONFLICT|E409|previously published|cannot publish over' <<< "$output"; then
    echo "${name} is already published"
    present=$((present + 1))
  else
    exit "$code"
  fi
done

if ((${#dry_run[@]})); then
  echo "dry run: checked ${#names[@]}, uploaded 0"
  exit 0
fi
if ((uploaded == 0)); then
  echo "WARNING: nothing was uploaded, the registry already has version ${version} of every package"
fi
echo "uploaded ${uploaded}, already published ${present}"
