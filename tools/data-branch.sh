#!/usr/bin/env bash
# Reads and writes the `data` branch, which only ever holds one parentless commit, so history does not grow.
#   data-branch.sh pull <dir>   copy the published files into <dir> (left empty if the branch does not exist yet)
#   data-branch.sh push <dir>   replace the branch with the contents of <dir>
set -euo pipefail
cmd=$1; mkdir -p "$2"; dir=$(cd "$2" && pwd); ref=refs/heads/data
case $cmd in
pull)
  # Exit code 2 means "no such branch". Anything else is a real failure and must not look like an empty branch.
  rc=0; git ls-remote --exit-code origin "$ref" >/dev/null || rc=$?
  if [ "$rc" = 2 ]; then echo "No data branch yet"; exit 0; fi
  [ "$rc" = 0 ] || exit "$rc"
  git fetch -q --depth=1 origin "$ref"
  git archive FETCH_HEAD | tar -x -C "$dir" ;;
push)
  idx=$(mktemp -d); trap 'rm -rf "$idx"' EXIT; export GIT_INDEX_FILE=$idx/index
  git --work-tree="$dir" add -A -f "$dir"
  export GIT_AUTHOR_NAME=orbit-refresh GIT_AUTHOR_EMAIL=orbit-refresh@users.noreply.github.com
  export GIT_COMMITTER_NAME=$GIT_AUTHOR_NAME GIT_COMMITTER_EMAIL=$GIT_AUTHOR_EMAIL
  commit=$(git commit-tree "$(git write-tree)" -m "Orbit data $(date -u +%FT%RZ)")
  git push -q --force origin "$commit:$ref"; echo "Published $commit" ;;
*) echo "usage: data-branch.sh pull|push <dir>" >&2; exit 2 ;;
esac
