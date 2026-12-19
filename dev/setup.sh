#!/usr/bin/env bash
set -euo pipefail

INTEGRATION_VERSION="1.7.0"
HA="http://localhost:8123"
SPOOLMAN="http://localhost:7912"
CLIENT_ID="$HA/"
DEV_USER="dev"
DEV_PASSWORD="spool-rig-card-dev"

cd "$(dirname "$0")"

if [ ! -f config/custom_components/spoolman/manifest.json ]; then
  echo "installing spoolman-homeassistant $INTEGRATION_VERSION"
  tmp="$(mktemp -d)"
  curl -fsSL -o "$tmp/integration.zip" \
    "https://github.com/Disane87/spoolman-homeassistant/releases/download/v$INTEGRATION_VERSION/spoolman-homeassistant_$INTEGRATION_VERSION.zip"
  mkdir -p config/custom_components/spoolman
  unzip -q "$tmp/integration.zip" -d config/custom_components/spoolman
  rm -rf "$tmp"
fi

mkdir -p ../dist
[ -f ../dist/spool-rig-card.js ] || (cd .. && npm run build)

if [ ! -f config/.storage/lovelace_resources ]; then
  mkdir -p config/.storage
  cat > config/.storage/lovelace_resources <<'JSON'
{"version": 1, "minor_version": 1, "key": "lovelace_resources", "data": {"items": [{"id": "spool-rig-card", "type": "module", "url": "/local/spool-rig-card/spool-rig-card.js"}]}}
JSON
  cat > config/.storage/lovelace <<'JSON'
{"version": 1, "minor_version": 1, "key": "lovelace", "data": {"config": {"views": [{"title": "Spools", "path": "spools", "cards": [{"type": "custom:spool-rig-card", "title": "My printer", "groups": [{"name": "Direct", "slots": ["Slot 1", "Slot 2"]}, {"name": "Multi-material hub", "slots": ["Hub 1", "Hub 2", "Hub 3", "Hub 4"]}]}]}]}}}
JSON
fi

docker compose up -d

wait_for() {
  for _ in $(seq 1 90); do
    curl -fs -o /dev/null "$1" && return 0
    sleep 2
  done
  echo "timeout waiting for $1" >&2
  exit 1
}
wait_for "$SPOOLMAN/api/v1/health"
wait_for "$HA/api/onboarding"

if curl -fs "$HA/api/onboarding" | grep -q '"step":"user","done":false'; then
  echo "onboarding Home Assistant (user $DEV_USER)"
  code="$(curl -fs -X POST "$HA/api/onboarding/users" -H 'Content-Type: application/json' \
    -d "{\"client_id\":\"$CLIENT_ID\",\"name\":\"Dev\",\"username\":\"$DEV_USER\",\"password\":\"$DEV_PASSWORD\",\"language\":\"en\"}" \
    | python3 -c 'import json,sys; print(json.load(sys.stdin)["auth_code"])')"
  token="$(curl -fs -X POST "$HA/auth/token" -d "grant_type=authorization_code&code=$code&client_id=$CLIENT_ID" \
    | python3 -c 'import json,sys; print(json.load(sys.stdin)["access_token"])')"
  auth=(-H "Authorization: Bearer $token" -H 'Content-Type: application/json')
  curl -fs -X POST "$HA/api/onboarding/core_config" "${auth[@]}" -d '{}' >/dev/null
  curl -fs -X POST "$HA/api/onboarding/analytics" "${auth[@]}" -d '{}' >/dev/null
  curl -fs -X POST "$HA/api/onboarding/integration" "${auth[@]}" \
    -d "{\"client_id\":\"$CLIENT_ID\",\"redirect_uri\":\"$HA/?auth_callback=1\"}" >/dev/null

  if [ "$(curl -fs "$SPOOLMAN/api/v1/spool" | python3 -c 'import json,sys; print(len(json.load(sys.stdin)))')" = "0" ]; then
    echo "seeding Spoolman with sample spools"
    python3 seed_spoolman.py "$SPOOLMAN"
  fi

  echo "adding the Spoolman integration"
  flow="$(curl -fs -X POST "$HA/api/config/config_entries/flow" "${auth[@]}" -d '{"handler":"spoolman"}' \
    | python3 -c 'import json,sys; print(json.load(sys.stdin)["flow_id"])')"
  curl -fs -X POST "$HA/api/config/config_entries/flow/$flow" "${auth[@]}" \
    -d '{"spoolman_url":"http://spoolman:8000"}' >/dev/null
fi

echo "ready: $HA (user $DEV_USER, password $DEV_PASSWORD), Spoolman at $SPOOLMAN"
