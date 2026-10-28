#!/bin/bash

set -e

ROOT_DIR=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
SERVER_DIR="$ROOT_DIR/server"
CLIENT_DIR="$ROOT_DIR/client"
ENV_FILE="$SERVER_DIR/.env"
ENV_EXAMPLE="$SERVER_DIR/.env.example"
CLIENT_ENV_FILE="$CLIENT_DIR/.env"
CLIENT_ENV_EXAMPLE="$CLIENT_DIR/.env.example"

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

echo "[1/3] Resetting .env files..."
cp "$ENV_EXAMPLE" "$ENV_FILE"
cp "$CLIENT_ENV_EXAMPLE" "$CLIENT_ENV_FILE"
echo "  server/.env and client/.env reset from examples"

echo "[2/3] Setting credentials..."
read -rsp "  Enter the password you set during install-apps.sh: " DB_PASSWORD
echo ""
inject_env_value "DB_PASSWORD" "$DB_PASSWORD" "$ENV_FILE"
inject_env_value "REDIS_PASSWORD" "$DB_PASSWORD" "$ENV_FILE"
echo "  DB_PASSWORD and REDIS_PASSWORD written to .env"

echo "[3/3] Generating secrets..."
inject_env_value "JWT_ACCESS_SECRET" "$(secret)" "$ENV_FILE"
inject_env_value "JWT_REFRESH_SECRET" "$(secret)" "$ENV_FILE"
inject_env_value "APP_KEY" "$(secret)" "$ENV_FILE"

APP_KEY=$(grep "^APP_KEY=" "$ENV_FILE" | cut -d'=' -f2-)
inject_env_value "VITE_APP_KEY" "$APP_KEY" "$CLIENT_ENV_FILE"
echo "  JWT_ACCESS_SECRET, JWT_REFRESH_SECRET, APP_KEY (+ VITE_APP_KEY) written"

echo "Done. Run ./install-db.sh next to set up the database."
