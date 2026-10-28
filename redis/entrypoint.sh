#!/bin/sh
set -e

: "${REDIS_PASSWORD:?REDIS_PASSWORD is required}"

cd /data
exec docker-entrypoint.sh redis-server /usr/local/etc/redis/redis.conf --requirepass "$REDIS_PASSWORD"
