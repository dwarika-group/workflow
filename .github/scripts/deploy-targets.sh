#!/usr/bin/env bash
set -euo pipefail

all=false
base=""

if [ "$FORCE_ALL" = true ]; then
    all=true
else
    base=$(gh api "repos/$REPO/actions/workflows/$WORKFLOW_FILE/runs?branch=$BRANCH&status=success&per_page=1" --jq '.workflow_runs[0].head_sha // empty' || true)
    if [ -z "$base" ] || ! git cat-file -e "$base^{commit}" 2>/dev/null; then
        all=true
    fi
fi

web=false
api=false
redis=false

if [ "$all" = true ]; then
    web=true
    api=true
    redis=true
else
    changed=$(git -c core.quotePath=false diff --name-only --no-renames "$base" "$TARGET_SHA")
    printf 'Changed since %s:\n%s\n' "$base" "$changed"
    if grep -Eq '^client/' <<<"$changed"; then web=true; fi
    if grep -Eq '^server/' <<<"$changed"; then api=true; fi
    if grep -Eq '^redis/' <<<"$changed"; then redis=true; fi
fi

if [ "$web" = true ] || [ "$api" = true ]; then
    web=true
    api=true
fi

echo "Deploy: web=$web api=$api redis=$redis"
{
    echo "web=$web"
    echo "api=$api"
    echo "redis=$redis"
} >> "$GITHUB_OUTPUT"
