#!/usr/bin/env bash
# Points the app at this Mac's LAN address so a phone (Expo Go) on the same Wi-Fi can reach the local backend.
# Usage: ./local-dev/use-lan.sh        (then restart Expo: npx expo start -c)
#        ./local-dev/use-lan.sh --local  (back to localhost, for the browser only)
cd "$(dirname "$0")/.."
HOST=localhost
if [ "${1:-}" != "--local" ]; then
  HOST=$(ipconfig getifaddr en0 2>/dev/null || ipconfig getifaddr en1 2>/dev/null)
  [ -z "$HOST" ] && { echo "Aucune adresse Wi-Fi trouvée (en0/en1)"; exit 1; }
fi
sed -i '' -E "s#^EXPO_PUBLIC_SUPABASE_URL=.*#EXPO_PUBLIC_SUPABASE_URL=http://$HOST:54321#" .env.local
echo "EXPO_PUBLIC_SUPABASE_URL=http://$HOST:54321 (redémarre Expo avec -c)"
