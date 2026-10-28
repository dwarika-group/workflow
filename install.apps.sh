#!/bin/bash

set -e

ROOT_DIR=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
SERVER_DIR="$ROOT_DIR/server"
ENV_EXAMPLE="$SERVER_DIR/.env.example"
OS="$(uname)"
DISTRO="unknown"

if [ "$OS" == "Linux" ]; then
    if [ -f /etc/fedora-release ]; then
        DISTRO="fedora"
    elif [ -f /etc/lsb-release ] || [ -f /etc/debian_version ]; then
        DISTRO="ubuntu"
    fi
elif [ "$OS" == "Darwin" ]; then
    DISTRO="macos"
fi

if [ "$DISTRO" == "unknown" ]; then
    echo "Unsupported OS. Exiting."
    exit 1
fi

DB_USER=$(grep "^DB_USER=" "$ENV_EXAMPLE" | cut -d'=' -f2-)
DB_NAME=$(grep "^DB_NAME=" "$ENV_EXAMPLE" | cut -d'=' -f2-)
DB_PORT=$(grep "^DB_PORT=" "$ENV_EXAMPLE" | cut -d'=' -f2-)
DB_DIRECT_PORT=$(grep "^DB_DIRECT_PORT=" "$ENV_EXAMPLE" | cut -d'=' -f2-)

if [ "$DISTRO" == "macos" ]; then
    if ! command -v brew >/dev/null 2>&1; then
        echo "Homebrew not found. Install it from https://brew.sh and re-run."
        exit 1
    fi

    echo "[1/3] Installing services..."
    brew install node postgresql@16 redis pgbouncer || true
    brew services restart postgresql@16 || true
    brew services restart redis || true
fi

if [ "$DISTRO" == "ubuntu" ]; then
    echo "[1/3] Installing services..."
    sudo apt-get update
    sudo apt-get install -y ca-certificates curl gnupg lsb-release

    curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
    sudo apt-get install -y nodejs

    sudo install -m 0755 -d /etc/apt/keyrings
    curl -fsSL https://download.docker.com/linux/ubuntu/gpg \
        | sudo gpg --dearmor -o /etc/apt/keyrings/docker.gpg
    echo \
        "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.gpg] \
        https://download.docker.com/linux/ubuntu \
        $(lsb_release -cs) stable" \
        | sudo tee /etc/apt/sources.list.d/docker.list > /dev/null

    sudo apt-get update
    sudo apt-get install -y \
        docker-ce docker-ce-cli containerd.io \
        docker-buildx-plugin docker-compose-plugin \
        redis-server \
        postgresql postgresql-contrib \
        pgbouncer

    sudo systemctl stop pgbouncer || true
    sudo systemctl enable docker redis-server postgresql || true
    sudo systemctl restart docker redis-server postgresql || true
    sudo usermod -aG docker "$USER" || true

    PG_HBA=$(sudo -u postgres psql -t -c "SHOW hba_file" 2>/dev/null | tr -d '[:space:]') || true
    if [ -n "$PG_HBA" ] && [ -f "$PG_HBA" ]; then
        sudo sed -i \
            's/^\(host[[:space:]]\+all[[:space:]]\+all[[:space:]]\+[0-9:/a-f.]\+[[:space:]]\+\)\(ident\|md5\|peer\)$/\1scram-sha-256/' \
            "$PG_HBA"
        sudo systemctl reload postgresql || true
    fi
fi

if [ "$DISTRO" == "fedora" ]; then
    echo "[1/3] Installing services..."
    sudo dnf remove -y docker docker-client docker-client-latest docker-common || true
    sudo dnf install -y dnf-plugins-core nodejs npm

    if ! rpm -q docker-ce >/dev/null 2>&1; then
        sudo dnf config-manager addrepo \
            --from-repofile=https://download.docker.com/linux/fedora/docker-ce.repo 2>/dev/null || \
        sudo dnf config-manager \
            --add-repo https://download.docker.com/linux/fedora/docker-ce.repo 2>/dev/null || true
    fi

    sudo dnf install -y \
        docker-ce docker-ce-cli containerd.io \
        docker-buildx-plugin docker-compose-plugin \
        redis \
        postgresql-server postgresql-contrib \
        pgbouncer

    sudo postgresql-setup --initdb 2>/dev/null || true

    sudo systemctl stop pgbouncer || true
    REDIS_SVC_INIT="valkey"
    if ! systemctl list-unit-files 2>/dev/null | grep -q "^valkey.service"; then
        REDIS_SVC_INIT="redis"
    fi
    sudo systemctl enable docker "$REDIS_SVC_INIT" postgresql || true
    sudo systemctl restart docker "$REDIS_SVC_INIT" postgresql || true
    sudo usermod -aG docker "$USER" || true

    PG_HBA="/var/lib/pgsql/data/pg_hba.conf"
    if [ -f "$PG_HBA" ]; then
        sudo sed -i \
            's/^\(host[[:space:]]\+all[[:space:]]\+all[[:space:]]\+[0-9:/a-f.]\+[[:space:]]\+\)\(ident\|md5\)$/\1scram-sha-256/' \
            "$PG_HBA"
        sudo systemctl reload postgresql || true
    fi
fi

echo "[2/3] Setting passwords..."
read -rsp "  Enter a password for PostgreSQL and Redis: " PASSWORD
echo ""
read -rsp "  Enter your sudo password: " SUDO_PASSWORD
echo ""

escaped_pw="${PASSWORD//\'/\'\'}"
if [ "$DISTRO" == "macos" ]; then
    psql postgres -c "ALTER USER ${DB_USER} WITH PASSWORD '${escaped_pw}';" || true
else
    echo "$SUDO_PASSWORD" | sudo -S -u postgres psql -c "ALTER USER ${DB_USER} WITH PASSWORD '${escaped_pw}';"
fi
if [ "$DISTRO" == "macos" ]; then
    brew services restart postgresql@16 || true
else
    echo "$SUDO_PASSWORD" | sudo -S systemctl restart postgresql
fi
echo "  PostgreSQL: password set and restarted"

if [ "$DISTRO" == "macos" ]; then
    REDIS_CONF="$(brew --prefix)/etc/redis.conf"
    REDIS_SVC="redis"
else
    REDIS_CONF=""
    for conf in /etc/valkey/valkey.conf /etc/redis/redis.conf; do
        if echo "$SUDO_PASSWORD" | sudo -S test -f "$conf" 2>/dev/null; then
            REDIS_CONF="$conf"
            break
        fi
    done
    REDIS_SVC="redis"
    for svc in valkey redis-server redis; do
        if systemctl list-unit-files 2>/dev/null | grep -q "^${svc}.service"; then
            REDIS_SVC="$svc"
            break
        fi
    done
fi

if [ -n "$REDIS_CONF" ] || [ "$DISTRO" == "macos" ]; then
    REDIS_TMP=$(mktemp)
    if [ "$DISTRO" == "macos" ]; then
        grep -v "^#\?[[:space:]]*requirepass" "$REDIS_CONF" > "$REDIS_TMP" 2>/dev/null || true
        echo "requirepass $PASSWORD" >> "$REDIS_TMP"
        cp "$REDIS_TMP" "$REDIS_CONF"
        brew services restart redis
    else
        echo "$SUDO_PASSWORD" | sudo -S bash -c \
            "grep -v '^#\?[[:space:]]*requirepass' '$REDIS_CONF'" \
            > "$REDIS_TMP" 2>/dev/null || true
        echo "requirepass $PASSWORD" >> "$REDIS_TMP"
        echo "$SUDO_PASSWORD" | sudo -S cp "$REDIS_TMP" "$REDIS_CONF"
        echo "$SUDO_PASSWORD" | sudo -S systemctl restart "$REDIS_SVC"
    fi
    rm -f "$REDIS_TMP"
    echo "  Redis: requirepass set and restarted"
else
    echo "  Warning: Redis config not found, skipping requirepass setup"
fi

echo "[3/3] Configuring PgBouncer..."
if [ "$DISTRO" == "macos" ]; then
    PGB_PREFIX="$(brew --prefix)"
    PGB_INI="$PGB_PREFIX/etc/pgbouncer.ini"
    PGB_USERLIST="$PGB_PREFIX/etc/pgbouncer_userlist.txt"
    PGB_LOG_LINES=""
else
    PGB_INI="/etc/pgbouncer/pgbouncer.ini"
    PGB_USERLIST="/etc/pgbouncer/userlist.txt"
    PGB_LOG_LINES="logfile = /var/log/pgbouncer/pgbouncer.log
pidfile = /run/pgbouncer/pgbouncer.pid"
fi

PGB_TMP=$(mktemp)
cat > "$PGB_TMP" <<EOF
[databases]
${DB_NAME} = host=127.0.0.1 port=${DB_DIRECT_PORT} dbname=${DB_NAME}

[pgbouncer]
${PGB_LOG_LINES}
listen_addr = 127.0.0.1
listen_port = ${DB_PORT}
auth_type = scram-sha-256
auth_file = ${PGB_USERLIST}
pool_mode = transaction
max_client_conn = 500
default_pool_size = 20
admin_users = ${DB_USER}
EOF

if [ "$DISTRO" == "macos" ]; then
    PG_HASH=$(psql postgres -tAc "SELECT rolpassword FROM pg_authid WHERE rolname='${DB_USER}';" 2>/dev/null | tr -d '[:space:]')
    cp "$PGB_TMP" "$PGB_INI"
    printf '"%s" "%s"\n' "$DB_USER" "$PG_HASH" > "$PGB_USERLIST"
    brew services restart pgbouncer
else
    PG_HASH=$(echo "$SUDO_PASSWORD" | sudo -S -u postgres psql -tAc \
        "SELECT rolpassword FROM pg_authid WHERE rolname='${DB_USER}';" 2>/dev/null | tr -d '[:space:]')
    echo "$SUDO_PASSWORD" | sudo -S cp "$PGB_TMP" "$PGB_INI"

    PGB_USERLIST_TMP=$(mktemp)
    printf '"%s" "%s"\n' "$DB_USER" "$PG_HASH" > "$PGB_USERLIST_TMP"
    echo "$SUDO_PASSWORD" | sudo -S cp "$PGB_USERLIST_TMP" "$PGB_USERLIST"
    rm -f "$PGB_USERLIST_TMP"

    PGB_USER=$(systemctl show pgbouncer -p User --value 2>/dev/null)
    PGB_GROUP=$(systemctl show pgbouncer -p Group --value 2>/dev/null)
    [ -z "$PGB_USER" ] && PGB_USER="pgbouncer"
    [ -z "$PGB_GROUP" ] && PGB_GROUP="pgbouncer"
    echo "$SUDO_PASSWORD" | sudo -S chown "${PGB_USER}:${PGB_GROUP}" "$PGB_USERLIST"
    echo "$SUDO_PASSWORD" | sudo -S chmod 640 "$PGB_USERLIST"

    echo "$SUDO_PASSWORD" | sudo -S systemctl enable pgbouncer || true
    echo "$SUDO_PASSWORD" | sudo -S systemctl restart pgbouncer
fi
rm -f "$PGB_TMP"

if PGPASSWORD="$PASSWORD" psql -h 127.0.0.1 -p "$DB_PORT" -U "$DB_USER" -d "$DB_NAME" -c 'select 1;' >/dev/null 2>&1; then
    echo "  PgBouncer: listening on port ${DB_PORT}, forwarding to ${DB_DIRECT_PORT}"
else
    echo "  Warning: could not verify PgBouncer connection on port ${DB_PORT}"
fi

echo "Done. Run install-env.sh, then install-db.sh, to create the database and seed data."
