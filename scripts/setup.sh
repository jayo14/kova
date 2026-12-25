#!/usr/bin/env bash
# Start Kova on this machine. The only thing you need installed is Docker.
#   ./scripts/setup.sh
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."

if ! docker compose version >/dev/null 2>&1; then
    echo "Install Docker Desktop first: https://docs.docker.com/get-docker/" >&2
    exit 1
fi

# Secrets are generated once and never overwritten: changing them would sign
# everyone out and make saved test logins unreadable.
if [ ! -f backend/.env ]; then
    random() { head -c 32 /dev/urandom | base64 | tr '+/' '-_' | tr -d '\n'; }
    (
        umask 077
        cat > backend/.env <<SETTINGS
ENVIRONMENT=development
DEBUG=false
JWT_SECRET_KEY=$(random)
CREDENTIAL_ENCRYPTION_KEY=$(random)
DATABASE_URL=postgresql+asyncpg://postgres:kova-local@postgres:5432/kova
REDIS_URL=redis://redis:6379/0
CELERY_BROKER_URL=redis://redis:6379/1
FRONTEND_URL=http://localhost:3000

# Optional: fill these in to email people when their app breaks.
AWS_ACCESS_KEY_ID=
AWS_SECRET_ACCESS_KEY=
SES_FROM_EMAIL=
SETTINGS
    )
    echo "Created backend/.env"
fi

docker compose up --build -d
echo
echo "Kova is starting. Open http://localhost:3000 in a minute or two."
echo "Stop it with: docker compose down"
