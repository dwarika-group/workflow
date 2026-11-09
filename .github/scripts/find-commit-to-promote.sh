#!/usr/bin/env bash
set -euo pipefail

runs="repos/$REPO/actions/workflows/deploy.yml/runs"
wait_limit=${WAIT_LIMIT_SECONDS:-2400}
wait_grace=${WAIT_GRACE_SECONDS:-120}
poll_every=${POLL_SECONDS:-15}

promote() {
    echo "sha=$1" >> "$GITHUB_OUTPUT"
    echo "Promoting the commit that is on staging: $1" >> "$GITHUB_STEP_SUMMARY"
    exit 0
}

newest_green_run() {
    gh api "$runs?status=success&per_page=100" --jq "[.workflow_runs[] | select((.head_branch // \"\") | test(\"$1\"))][0].head_sha // empty"
}

if [ "$GITHUB_EVENT_NAME" != push ]; then
    branch=$(newest_green_run '^development$')
    tag=$(newest_green_run '^Release-[0-9]+$')
    test -n "$branch$tag" || { echo "::error::No successful staging deploy was found. Deploy to staging first."; exit 1; }
    if [ -z "$branch" ] || { [ -n "$tag" ] && git merge-base --is-ancestor "$branch" "$tag"; }; then
        promote "$tag"
    fi
    promote "$branch"
fi

sha=$(git rev-parse HEAD)
counts='.workflow_runs | map(select((.head_branch // "") | test("^(development|Release-[0-9]+)$"))) | "\(map(select(.conclusion == "success")) | length) \(map(select(.status != "completed")) | length)"'

while [ "$SECONDS" -lt "$wait_limit" ]; do
    read -r succeeded active <<<"$(gh api "$runs?head_sha=$sha&per_page=100" --jq "$counts" || echo '0 1')"
    if [ "$succeeded" -gt 0 ]; then
        promote "$sha"
    fi
    if [ "$active" -eq 0 ] && [ "$SECONDS" -ge "$wait_grace" ]; then
        echo "::error::Staging was not deployed for $sha: its Deploy to staging run failed or was cancelled. Fix it and re-run that run, then re-run this one."
        exit 1
    fi
    sleep "$poll_every"
done

echo "::error::Gave up waiting for the Deploy to staging run of $sha. Re-run this workflow once that run is green."
exit 1
