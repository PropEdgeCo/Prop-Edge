#!/usr/bin/env bash
# Publish one generated commit from an Actions checkout, including shallow clones.
set -euo pipefail
mapfile -d '' -t paths < <(git diff --no-renames --name-only -z HEAD^ HEAD)
(("${#paths[@]}" > 0))
for path in "${paths[@]}"; do
  [[ "$path" == data/* ]] || { echo "Unexpected path outside data/" >&2; exit 1; }
done
if [[ -n ${DATA_PUBLISHER:-} ]]; then
  case "$DATA_PUBLISHER" in
    forward|snapshots|update_nba|update_nfl) ;;
    *) exit 1 ;;
  esac
  [[ ${GITHUB_REF:-} == refs/heads/main && ${PUBLISH_COMMIT:-} == "$(git rev-parse HEAD)" ]]
  [[ $(git show -s --format=%P HEAD) == "${GITHUB_SHA:?}" ]]
fi

case "${DATA_PUBLICATION:-direct}" in
  direct) ;;
  review)
    # Checkout uses the workflow token to push a new branch. The App only
    # opens the PR, allowing normal pull_request checks to run independently.
    : "${GH_TOKEN:?Missing review credentials}" "${DATA_PUBLISHER:?}" "${GITHUB_REPOSITORY:?}"
    [[ ${GITHUB_RUN_ID:-} =~ ^[0-9]+$ && ${GITHUB_RUN_ATTEMPT:-} =~ ^[0-9]+$ ]]
    prefix="data-review/$DATA_PUBLISHER/"
    pending=$(gh pr list --repo "$GITHUB_REPOSITORY" --base main --state open --limit 1000 \
      --json headRefName,isCrossRepository,url \
      --jq ".[] | select(.isCrossRepository == false and (.headRefName | startswith(\"$prefix\"))) | .url")
    if [[ -n "$pending" ]]; then
      echo "::warning::Review pending. New output discarded. Resolve and regenerate from main. $pending"
      exit 0
    fi
    git fetch --no-tags --depth=1 origin main
    git diff --quiet HEAD^ FETCH_HEAD -- "${paths[@]}" || {
      echo "Upstream data changed. Regenerate from current main." >&2
      exit 1
    }
    branch="${prefix}${GITHUB_RUN_ID}-$GITHUB_RUN_ATTEMPT"
    git push origin "HEAD:refs/heads/$branch"
    gh pr create --repo "$GITHUB_REPOSITORY" --base main --head "$branch" \
      --title "Review generated data ($DATA_PUBLISHER, run $GITHUB_RUN_ID)" \
      --body "Generated from $GITHUB_SHA. Review only data/ changes, all three CI checks, and freshness before merging. Close stale updates and regenerate. Source https://github.com/$GITHUB_REPOSITORY/actions/runs/$GITHUB_RUN_ID"
    exit 0
    ;;
  *) echo "Unknown data publication mode. Refusing to publish." >&2; exit 1 ;;
esac
for attempt in 1 2 3; do
  if git push origin HEAD:main; then exit 0; fi
  git fetch --no-tags --depth=1 origin main
  if ! git diff --quiet HEAD^ FETCH_HEAD -- "${paths[@]}"; then
    echo "The same data changed upstream. Regenerate from current main." >&2
    exit 1
  fi
  # Replay only the generated commit. Never force push or resolve conflicts.
  git rebase --onto FETCH_HEAD HEAD^
done
git push origin HEAD:main
