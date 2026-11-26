#!/usr/bin/env bash
# Builds the publishable web version (folder dist-web/) against the REAL Supabase project from .env.
# Values passed on the command line win over .env.local, so a local-dev .env.local can never leak in.
set -euo pipefail
cd "$(dirname "$0")/.."
URL=$(grep '^EXPO_PUBLIC_SUPABASE_URL' .env | cut -d= -f2-)
KEY=$(grep '^EXPO_PUBLIC_SUPABASE_ANON_KEY' .env | cut -d= -f2-)
rm -rf dist-web
EXPO_PUBLIC_SUPABASE_URL="$URL" EXPO_PUBLIC_SUPABASE_ANON_KEY="$KEY" EXPO_PUBLIC_TOMTOM_API_KEY="" EXPO_PUBLIC_DEMO_PASSWORD="" \
  npx expo export --platform web --output-dir dist-web
# Safety net: nothing local or demo-related may be shipped.
if grep -rqE "localhost:54321|EXPO_PUBLIC_DEMO_PASSWORD=.+" dist-web; then echo "ERREUR: la build contient une référence à la base locale"; exit 1; fi
echo "OK → dist-web/ ($(du -sh dist-web | cut -f1))"
