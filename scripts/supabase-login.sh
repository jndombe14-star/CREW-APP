#!/usr/bin/env bash
# One-time: stores a Supabase access token in the macOS keychain through the official CLI.
# The token is typed silently here; nobody else (including the assistant) sees it.
set -e
printf "Colle ton jeton Supabase (il ne s'affiche pas), puis appuie sur Entrée : "
read -rs SB_TOKEN
echo
supabase login --token "$SB_TOKEN" --name "crew-assistant" && echo "✓ CONNECTÉ à Supabase"
supabase link --project-ref xcguxfdpsybetgfpzlsg && echo "✓ Projet CREW lié"
