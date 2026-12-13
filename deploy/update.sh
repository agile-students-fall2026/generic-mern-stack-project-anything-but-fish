#!/usr/bin/env bash

set -euo pipefail

export PATH="/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin"

REPOSITORY="agile-students-fall2026/generic-mern-stack-project-anything-but-fish"
PROJECT_DIR="/opt/anything-but-fish"
ENV_FILE="/etc/anything-but-fish/.env"
STATE_DIR="/var/lib/anything-but-fish"
STATE_FILE="$STATE_DIR/deployed-sha"
WORKFLOW="ci.yml"

mkdir -p "$STATE_DIR"

exec 9>/run/lock/anything-but-fish-deploy.lock

if ! flock -n 9; then
    exit 0
fi

cd "$PROJECT_DIR"

if [[ ! -f "$ENV_FILE" ]]; then
    echo "Production environment file is missing."
    exit 1
fi

if [[ -n "$(git status --porcelain)" ]]; then
    echo "Deployment checkout contains local changes."
    exit 1
fi

git fetch --quiet --no-tags origin refs/heads/master

TARGET_SHA=$(git rev-parse --verify 'FETCH_HEAD^{commit}')

if [[ -f "$STATE_FILE" ]]; then
    CURRENT_SHA=$(cat "$STATE_FILE")

    if [[ "$CURRENT_SHA" == "$TARGET_SHA" ]]; then
        exit 0
    fi
fi

API_URL="https://api.github.com/repos/${REPOSITORY}/actions/workflows/${WORKFLOW}/runs"

WORKFLOW_RESULT=$(
    curl \
        --fail \
        --silent \
        --show-error \
        --max-time 30 \
        --retry 2 \
        --get \
        --header "Accept: application/vnd.github+json" \
        --data-urlencode "branch=master" \
        --data-urlencode "event=push" \
        --data-urlencode "head_sha=${TARGET_SHA}" \
        --data-urlencode "per_page=1" \
        "$API_URL"
)

if ! jq -e --arg sha "$TARGET_SHA" '
    .workflow_runs[0] as $run
    | $run != null
    and $run.head_sha == $sha
    and $run.head_branch == "master"
    and $run.event == "push"
    and $run.status == "completed"
    and $run.conclusion == "success"
' <<< "$WORKFLOW_RESULT" > /dev/null; then
    echo "Waiting for successful CI on ${TARGET_SHA}."
    exit 0
fi

echo "Deploying ${TARGET_SHA}."

git switch --detach "$TARGET_SHA"

export APP_REVISION="$TARGET_SHA"

compose_app() {
    docker compose --env-file "$ENV_FILE" "$@"
}

compose_app config --quiet

compose_app build

git fetch --quiet --no-tags origin refs/heads/master

LATEST_SHA=$(git rev-parse --verify 'FETCH_HEAD^{commit}')

if [[ "$LATEST_SHA" != "$TARGET_SHA" ]]; then
    echo "A newer master commit is available."
    exit 0
fi

compose_app up \
    --detach \
    --no-build \
    --wait \
    --wait-timeout 180

SITE_DOMAIN=$(compose_app exec -T web printenv SITE_DOMAIN)

BASE_URL="https://${SITE_DOMAIN}"

curl \
    --fail \
    --silent \
    --show-error \
    --max-time 15 \
    --retry 12 \
    --retry-all-errors \
    --retry-delay 5 \
    "${BASE_URL}/api/health" \
    | jq -e '
        .status == "ok"
        and .authentication != "unavailable"
    ' > /dev/null

curl \
    --fail \
    --silent \
    --show-error \
    --max-time 15 \
    "${BASE_URL}/" \
    | grep -F 'id="root"' > /dev/null

DEPLOYED_SHA=$(
    curl \
        --fail \
        --silent \
        --show-error \
        --max-time 15 \
        "${BASE_URL}/version.txt"
)

if [[ "$DEPLOYED_SHA" != "$TARGET_SHA" ]]; then
    echo "Deployment revision verification failed."
    exit 1
fi

printf '%s\n' "$TARGET_SHA" > "${STATE_FILE}.tmp"

mv "${STATE_FILE}.tmp" "$STATE_FILE"

echo "Deployment completed successfully."

date --utc
