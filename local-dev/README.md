# Backend local (sans Supabase cloud, sans Docker)

Fait tourner **les vraies migrations** (`supabase/migrations/0001 → 0034`) sur le Postgres 16 de Homebrew, avec :

| Pièce | Rôle |
|---|---|
| `shim.sql` | rôles `anon/authenticated/service_role`, schémas `auth`/`storage`, `auth.uid()`, faux PostGIS (type `geography`, `ST_Distance`, `ST_DWithin`…) |
| `apply.sh` | recrée la base `crew_local` et applique toutes les migrations |
| PostgREST (`brew install postgrest`) | API REST/RPC, RLS appliquée comme sur Supabase |
| `gateway.mjs` | port 54321 : `/rest/v1` → PostgREST, `/auth/v1` → mini GoTrue (JWT), `/storage/v1` → fichiers sur disque |
| `seed-demo.sql` | 5 comptes de démo à Marseille + 2 projets (mot de passe : `Crew2026!ok`) |

## Utilisation

```bash
./local-dev/start.sh --reset      # reconstruit la base + démarre PostgREST et la gateway
psql -X -q -d crew_local -f local-dev/seed-demo.sql   # (facultatif) données de démo
npm run web                       # l'app lit .env.local (URL locale)
```

`.env.local` pointe l'app vers `http://localhost:54321` et vide `EXPO_PUBLIC_TOMTOM_API_KEY` (la carte passe alors sur
OpenStreetMap, le géocodage sur Nominatim). Supprime `.env.local` pour revenir au projet Supabase de `.env`.

## Tests

```bash
./local-dev/e2e.sh                # reset + seed + 140 vérifications API (cycle projet, RLS, XP, devis, vérification, RGPD…)
TOK_FILE=… node local-dev/check-selects.mjs   # exécute chaque .select() du code contre l'API (relations ambiguës, colonnes)
```

## Tester sur téléphone (Expo Go)

```bash
./local-dev/use-lan.sh     # écrit l'IP Wi-Fi du Mac dans .env.local
npx expo start -c          # puis scanne le QR code (téléphone sur le même Wi-Fi)
./local-dev/use-lan.sh --local   # retour à localhost (navigateur)
```

## Limites connues (propres au local)

- **Pas de Realtime** : le chat ne se met pas à jour en direct (erreurs WebSocket en console). Sur Supabase, si.
- **Code e-mail = `123456`** pour tout compte ; aucun e-mail n'est envoyé ; les comptes sont confirmés d'office.
- PostGIS simplifié (distance sphérique, pas d'index GiST) : suffisant pour les tests, pas pour mesurer les performances.
- **Stockage** : la gateway reproduit les règles des buckets (dossier = ton id, `private-docs` privé) mais ce ne sont pas les politiques SQL de Supabase qui s'appliquent ici : à re-vérifier sur le vrai projet.
- Notifications push (`pg_net`) simulées : aucun appel réseau.
