#!/bin/bash

set -e

ROOT_DIR=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
ENV_FILE="$ROOT_DIR/server/.env.docker"

inject_env_value() {
    local key=$1
    local value=$2
    local target_file=$3
    if grep -q "^${key}=" "$target_file"; then
        local tmp_file
        tmp_file=$(mktemp)
        while IFS= read -r line || [ -n "$line" ]; do
            if [[ "$line" == "${key}="* ]]; then
                printf '%s=%s\n' "$key" "$value"
            else
                printf '%s\n' "$line"
            fi
        done < "$target_file" > "$tmp_file"
        mv "$tmp_file" "$target_file"
    else
        printf '%s=%s\n' "$key" "$value" >> "$target_file"
    fi
}

secret() {
    node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
}

if [ ! -f "$ENV_FILE" ]; then
    echo "$ENV_FILE not found. It should already be checked into the repo -" >&2
    echo "fill in DB_PASSWORD/REDIS_PASSWORD/DB_DIRECT_HOST/third-party credentials first." >&2
    exit 1
fi

echo "Generating a fresh key pair for this build..." >&2
APP_KEY="$(secret)"
inject_env_value "APP_KEY" "$APP_KEY" "$ENV_FILE"
inject_env_value "JWT_ACCESS_SECRET" "$(secret)" "$ENV_FILE"
inject_env_value "JWT_REFRESH_SECRET" "$(secret)" "$ENV_FILE"
echo "  APP_KEY, JWT_ACCESS_SECRET, JWT_REFRESH_SECRET rotated in $ENV_FILE" >&2

echo "Done. These secrets only ever live in $ENV_FILE, read by docker-compose at container" >&2
echo "start (env_file:) - they are never passed as Docker build ARGs and never baked into" >&2
echo "the backend image, so rotating them again next build needs no rebuild, only a" >&2
echo "'docker compose up -d' to recreate the containers with the new env file." >&2
echo "" >&2
echo "The frontend build step needs this SAME value as VITE_APP_KEY - this script does not" >&2
echo "write it anywhere (a CI runner has no pre-existing client/.env to mirror into), so" >&2
echo "the pipeline must capture stdout and pass it through itself, e.g.:" >&2
echo "  VITE_APP_KEY=\$(./secrets.sh)" >&2

echo "$APP_KEY"
