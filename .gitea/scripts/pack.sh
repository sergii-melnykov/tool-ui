#!/usr/bin/env bash
# Packs every package of .gitea/packages into an npm archive. Expects `npm run build` to have run. No
# script of a package runs.
#
# Usage: pack.sh <directory for the archives>
#
# pack.Dockerfile calls it for a release and ci.yaml in a pull request, so both pack the same way.
set -euo pipefail
unset CDPATH

out=${1:?usage: pack.sh <directory for the archives>}
mkdir -p "$out"
out=$(cd "$out" && pwd)
cd "$(dirname "${BASH_SOURCE[0]}")/../.."

mapfile -t packages < <(grep -vE '^[[:space:]]*(#|$)' .gitea/packages)
for dir in "${packages[@]}"; do
  (cd "$dir" && npm pack --ignore-scripts --pack-destination "$out")
done
