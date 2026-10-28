#!/bin/bash

set -e

ROOT_DIR=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)

echo "[1/3] Installing root packages..."
npm install --prefix "$ROOT_DIR"

echo "[2/3] Installing client packages..."
npm install --prefix "$ROOT_DIR/client"

echo "[3/3] Installing server packages..."
npm install --prefix "$ROOT_DIR/server"

echo "Done."
