#!/usr/bin/env bash
# Publish the built package to https://npm.lab.local.
#
# Usage: publish.sh
# Env:   NODE_AUTH_TOKEN         registry token (secret NPM_LAB_TOKEN)
#        GITHUB_REF_TYPE/NAME    set by the runner; a tag must equal v<package.json version>
#        PUBLISH_DRY_RUN=1       run `npm publish --dry-run` instead
#
# Dist-tag: a prerelease X.Y.Z-pre.N goes to "pre"; a release whose major is
# below the registry's current latest goes to "legacy-<major>", so a hotfix of
# an old line never moves "latest"; anything else goes to "latest".
# A version that is already published counts as success.
set -euo pipefail

REGISTRY="https://npm.lab.local/"

name=$(node -p "require('./package.json').name")
version=$(node -p "require('./package.json').version")

if [ "${GITHUB_REF_TYPE:-}" = "tag" ] && [ "${GITHUB_REF_NAME}" != "v${version}" ]; then
  echo "tag ${GITHUB_REF_NAME} does not match package.json version ${version}" >&2
  exit 1
fi

umask 077
npmrc=$(mktemp)
trap 'rm -f "$npmrc"' EXIT
# Literal ${NODE_AUTH_TOKEN}: npm expands it, the token never lands on disk.
printf '%s\n' "registry=${REGISTRY}" '//npm.lab.local/:_authToken=${NODE_AUTH_TOKEN}' >"$npmrc"

if [[ "$version" == *-* ]]; then
  pre="${version#*-}"
  dist_tag="${pre%%.*}"
else
  latest=$(npm view "$name" dist-tags.latest --userconfig "$npmrc" --registry "$REGISTRY" 2>/dev/null || true)
  if [ -n "$latest" ] && [ "${version%%.*}" -lt "${latest%%.*}" ]; then
    dist_tag="legacy-${version%%.*}"
  else
    dist_tag="latest"
  fi
fi

dry_run=()
if [ "${PUBLISH_DRY_RUN:-0}" = "1" ]; then
  dry_run=(--dry-run)
fi

echo "publish ${name}@${version} (${dist_tag})"
set +e
output=$(npm publish "${dry_run[@]}" --userconfig "$npmrc" --registry "$REGISTRY" \
  --access public --tag "$dist_tag" --ignore-scripts 2>&1)
code=$?
set -e
printf '%s\n' "$output"
if [ "$code" -ne 0 ]; then
  if printf '%s\n' "$output" | grep -q -E 'EPUBLISHCONFLICT|E409|previously published|cannot publish over'; then
    echo "${name}@${version} is already published"
  else
    exit "$code"
  fi
fi
