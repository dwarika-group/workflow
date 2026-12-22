#!/usr/bin/env bash
set -euo pipefail

if [ "${GITHUB_REF_TYPE:-branch}" = tag ] && ! git merge-base --is-ancestor "$TARGET_SHA" origin/development; then
    echo "::error::$GITHUB_REF_NAME is not on the development branch. Push development first, then re-run this workflow."
    exit 1
fi

all=false
base=""

if [ "$FORCE_ALL" = true ]; then
    all=true
else
    deployed=$(gh api "repos/$REPO/actions/workflows/$WORKFLOW_FILE/runs?status=success&per_page=100" --jq '.workflow_runs[] | select((.head_branch // "") | test("^(development|Release-[0-9]+)$")) | .head_sha' || true)
    base=$(head -n 1 <<<"$deployed")
    target=$(git rev-parse "$TARGET_SHA^{commit}")
    if [ "$SKIP_IF_DEPLOYED" = true ] && grep -qx "$target" <<<"$deployed"; then
        echo "Commit $target is already deployed."
        base=$target
    fi
    if [ -z "$base" ] || ! git cat-file -e "$base^{commit}" 2>/dev/null; then
        all=true
    fi
fi

web=false
api=false
redis=false
android=false

if [ "$all" = true ]; then
    web=true
    api=true
    redis=true
    android=true
else
    changed=$(git -c core.quotePath=false diff --name-only --no-renames "$base" "$TARGET_SHA")
    printf 'Changed since %s:\n%s\n' "$base" "$changed"
    if grep -Eq '^client/' <<<"$changed"; then web=true; fi
    if grep -Eq '^server/' <<<"$changed"; then api=true; fi
    if grep -Eq '^redis/' <<<"$changed"; then redis=true; fi
    if grep -Eq '^android/' <<<"$changed"; then android=true; fi
fi

if [ "$web" = true ] || [ "$api" = true ]; then
    web=true
    api=true
fi

echo "Deploy: web=$web api=$api redis=$redis android=$android"
{
    echo "web=$web"
    echo "api=$api"
    echo "redis=$redis"
    echo "android=$android"
} >> "$GITHUB_OUTPUT"
