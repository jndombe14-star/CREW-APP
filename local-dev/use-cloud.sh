#!/usr/bin/env bash
# Points the app at the REAL Supabase project (values of .env). Only the TomTom key is forced empty
# so the map keeps using OpenStreetMap. Then restart Expo with: npx expo start -c
cd "$(dirname "$0")/.."
printf '# Real Supabase project (from .env). TomTom key left empty: map = OpenStreetMap.\nEXPO_PUBLIC_TOMTOM_API_KEY=\n' > .env.local
echo "App → Supabase EN LIGNE ($(grep '^EXPO_PUBLIC_SUPABASE_URL' .env | cut -d= -f2)) — redémarre Expo avec -c"
