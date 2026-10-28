#!/bin/bash

set -e

ROOT_DIR=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
SERVER_DIR="$ROOT_DIR/server"
ENV_FILE="$SERVER_DIR/.env"
OS="$(uname)"

if [ ! -f "$ENV_FILE" ]; then
    echo "$ENV_FILE not found. Run ./install-env.sh first." >&2
    exit 1
fi

DB_NAME=$(grep "^DB_NAME=" "$ENV_FILE" | cut -d'=' -f2-)
DB_PASSWORD=$(grep "^DB_PASSWORD=" "$ENV_FILE" | cut -d'=' -f2-)
REDIS_DB=$(grep "^REDIS_DB=" "$ENV_FILE" | cut -d'=' -f2-)

if [ -z "$DB_PASSWORD" ]; then
    echo "DB_PASSWORD is empty in $ENV_FILE. Run ./install-env.sh first." >&2
    exit 1
fi

psql_cmd() {
    if [ "$OS" == "Darwin" ]; then
        psql postgres -c "$1"
    else
        echo "$DB_PASSWORD" | sudo -S -u postgres psql -c "$1"
    fi
}

echo "[1/3] Wiping and recreating database..."
psql_cmd "DROP DATABASE IF EXISTS \"${DB_NAME}\";"
psql_cmd "CREATE DATABASE \"${DB_NAME}\";"
echo "  Database '${DB_NAME}' recreated"

echo "[2/3] Flushing Redis cache (db ${REDIS_DB})..."
redis-cli -a "$DB_PASSWORD" -n "$REDIS_DB" FLUSHDB > /dev/null 2>&1 || true
echo "  Redis db ${REDIS_DB} flushed"

echo "[3/3] Running migrations and seeding..."
npm run db:generate --prefix "$SERVER_DIR"
npm run db:reset --prefix "$SERVER_DIR"
npm run db:init --prefix "$SERVER_DIR"
npm run db:seed --prefix "$SERVER_DIR"

echo "Done."
