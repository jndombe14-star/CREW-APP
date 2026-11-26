#!/usr/bin/env bash
# Points the app at the LOCAL backend. Usage:
#   ./local-dev/use-lan.sh            LAN IP of this Mac (phone with Expo Go on the same Wi-Fi)
#   ./local-dev/use-lan.sh --local    localhost (browser only)
# Then restart Expo with: npx expo start -c      (back to the real Supabase: ./local-dev/use-cloud.sh)
cd "$(dirname "$0")/.."
HOST=localhost
if [ "${1:-}" != "--local" ]; then
  HOST=$(ipconfig getifaddr en0 2>/dev/null || ipconfig getifaddr en1 2>/dev/null)
  [ -z "$HOST" ] && { echo "Aucune adresse Wi-Fi trouvée (en0/en1)"; exit 1; }
fi
sed "s/__HOST__/$HOST/" local-dev/env.local.template > .env.local
echo "App → base LOCALE http://$HOST:54321 (redémarre Expo avec -c)"
