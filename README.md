# CREW

Marketplace de services professionnels + réseau de collaborations créatives.

Real auth, a real Postgres+PostGIS database, and both universes (Espace PRO / Espace COLLAB)
working end-to-end: profiles, discovery, geolocation, messaging, bookings, collaborations, and
reviews. See "What's not built yet" below for what's intentionally left out and why.

## Stack

- **App**: Expo (React Native + TypeScript) + Expo Router
- **Backend**: Supabase (Postgres + PostGIS + Auth + Realtime)
- **State**: Zustand (client state) + TanStack Query (server state)

## V2 — refonte d'après le design Stitch

L'interface a été reconstruite d'après l'export Stitch (`design/DESIGN.md` = système de design : corail `#b61b00`,
indigo `#4648d4`, Plus Jakarta Sans). Navigation : **Découvrir · Carte · Projets · Messages · Profil**.

**Migrations à appliquer (dans l'ordre) : `0026` → `0034`** dans `supabase/migrations/` (SQL Editor de Supabase, ou
l'API Management). `0026` doit être exécutée seule (ajout d'une valeur d'enum). `0032` supprime les anciennes
fonctions `nearby_*` (qui exposaient des positions exactes) : à lancer une fois l'app mise à jour. `0034` impose
les statuts de réservation/projet côté base (un client ne peut plus se déclarer « terminé » ni s'accepter) et plafonne l'XP quotidienne.

Ce qui existe réellement :
- Auth : connexion, inscription (pseudo unique vérifié en direct, règles de mot de passe), code e-mail à 6 chiffres
  (si la confirmation e-mail est activée), mot de passe oublié par code, CGU/charte.
- Découvrir : recherche, modes Entraide / Visibilité / Presta PRO, « dispos maintenant » (avec expiration),
  besoins ouverts, spots, niveau XP. Carte TomTom : créateurs, pros et spots, positions **floutées** côté serveur.
- Projets : publication en 5 étapes (brouillon auto), candidatures (rôle, matériel, réalisations), équipe, logistique
  (adresse exacte visible seulement par l'équipe), discussion de groupe, validation de fin de tournage (+50 XP),
  avis, ajout au portfolio avec co-crédits.
- Spots (partage, avis, alertes), Défis & Academy (XP/badges attribués côté serveur), devis PRO, vérification
  Super Créateur / PRO (SIRET contrôlé, revue par un admin), signalements, paramètres de sécurité (floutage, mode
  fantôme, export RGPD, suppression), administration.
- Sécurité : `is_admin`, `xp` et `verification_level` ne sont plus modifiables par le client (ancienne faille corrigée).

**Position quasi temps réel** : tant qu'un profil est « dispo maintenant » (app ouverte), sa position est envoyée toutes les
~30 s (`update_my_position`, limitée à 1 envoi / 15 s côté base). Les autres ne voient jamais le vrai point : la position
est d'abord arrondie au centre d'une case de grille (côté = 2 × le rayon de floutage), puis décalée d'un offset fixe. Le repère
avance donc par paliers, sans tracer un trajet. La carte se rafraîchit toutes les 20 s ; « Position approximative · il y a
2 min » est affiché sur la fiche. Mode fantôme et pause sont respectés. Pas de suivi en arrière-plan (nécessiterait une
autorisation « toujours » et une justification store).

**Carte sans clé TomTom** : sans `EXPO_PUBLIC_TOMTOM_API_KEY`, la carte utilise Leaflet + tuiles OpenStreetMap et le géocodage
passe par Nominatim (usage léger uniquement : pour un vrai lancement, renseigne la clé TomTom ou un autre fournisseur).

**Développer sans Supabase cloud** : `local-dev/` monte une base locale avec les vraies migrations + API + auth + tests
(voir `local-dev/README.md`).

Pas encore branché (volontairement, jamais simulé) : connexion Apple/Google, connexion OAuth Instagram/TikTok
(les comptes sont des liens manuels, « Certifié » seulement après revue admin), 2FA, paiements, notifications push
reçues sur appareil (nécessite un projet EAS).

## Setup

1. Create a Supabase project at [supabase.com](https://supabase.com).
2. Copy `.env.example` to `.env` and fill in your project's URL and anon/publishable key
   (Project Settings → API):
   ```bash
   cp .env.example .env
   ```
3. Apply the database migrations, in order, to your Supabase project — via the SQL editor
   (paste and run each file in `supabase/migrations/`, in numeric order, then optionally
   `supabase/seed.sql` for demo categories), or via the Supabase CLI:
   ```bash
   supabase db push
   ```
4. Install dependencies and start the app:
   ```bash
   npm install
   npm run ios   # or: npm run android / npm run web
   ```
5. (Optional) To access `/admin` (view reports, platform stats), grant your own account admin
   rights via the SQL editor — there is no in-app way to do this, by design:
   ```sql
   update profiles set is_admin = true where username = 'your_username';
   ```

## What works end-to-end

- **Auth & onboarding**: register/login (Supabase Auth), choose PRO / COLLAB / both, minimal
  profile setup for each, both skippable and completable later from Profil → Modifier.
- **Discovery**: Explorer lists real professionals, creators, and open collaboration projects
  from the database; "Près de moi" does real PostGIS proximity search (`nearby_professionals`/
  `nearby_creators` RPCs) once a profile has a location set.
- **Geolocation**: "Utiliser ma position actuelle" in profile editing captures device GPS,
  reverse-geocodes to a city, and stores a real PostGIS point.
- **Profile detail pages**: public PRO/COLLAB profile views with services, rating, and reviews.
- **Messaging**: real conversations with Supabase Realtime (not polling) — start a conversation
  from any profile, list conversations, send/receive messages live.
- **Bookings (PRO flow)**: request a service with date/time/location → professional
  accepts/declines → marks completed → client leaves a review. Full status lifecycle enforced
  server-side via RLS, not the client.
- **Collaborations (COLLAB flow)**: publish a project (type, category, date, location, budget) →
  others apply → creator accepts an applicant (auto-opens a conversation) → track via "Mes
  collaborations".
- **Reviews**: tied to a real completed interaction (spec §30's rule — never a free-floating
  rating) — either a completed booking (client reviews the pro) or a completed collaboration
  (creator and matched applicant can each review the other). Publicly readable, aggregated into
  a per-profile average shown on PRO profiles.
- **Trust & Safety**: report and block, from any profile page. Blocking has real effect — RLS
  hides blocked profiles from each other everywhere (Explorer, proximity search) and prevents
  starting new conversations between blocked pairs, enforced in Postgres, not just hidden in the UI.
- **Favorites**: save a PRO/COLLAB profile or a collaboration project from its detail page,
  find them again under Profil → Mes favoris.
- **Portfolio & avatar photos/videos**: real photo *and video* upload to Supabase Storage
  (`expo-video` playback, muted looping thumbnails) — change your avatar or add portfolio media
  to a PRO profile, shown on the public profile page.
- **"Autour de toi" (Map tab)**: a real visual map (TomTom Maps SDK for Web — `react-native-maps`
  was tried first but didn't render reliably in standard Expo Go) rendered via `react-native-webview`
  on native and a plain iframe on web, so it's one implementation on both platforms. Shows a live
  "you are here" pin (updates via `watchPositionAsync` while the screen is open) plus pins for
  nearby PRO/COLLAB profiles from the same PostGIS `nearby_professionals`/`nearby_creators` RPCs
  as Explorer, refreshed on a 20s interval — polling, not push-based realtime. A "Mettre à jour ma
  position" button writes the device's current position to `profiles.location` so the user becomes
  discoverable at an accurate spot. The distance-sorted list still ships below the map. Requires
  `EXPO_PUBLIC_TOMTOM_API_KEY` (free tier at developer.tomtom.com) — without it the map shows an
  honest "unavailable" message instead of a blank/broken view.
- **Category filters & relevance sort**: Explorer can be filtered by profession/interest
  category (PRO and COLLAB, including in "Près de moi" mode), and PRO results can be sorted by
  "Pertinence" — a real weighted score (rating, review volume, service completeness, distance
  when available), in the spirit of spec §20 but honestly scoped to the signals the app
  actually has (no captured search intent like skills/budget yet — see below).
- **Notifications**: a real notification center, populated by Postgres triggers (not client-side
  fakes) on new booking requests, booking status changes, new collaboration applications,
  application status changes, and new messages — delivered live via Realtime, with an unread
  badge on Home. Each notification also fires a real push via `pg_net` calling Expo's push API
  directly from Postgres (verified: the HTTP call reaches Expo's servers and gets a real
  response) — but **actually receiving a push on a device needs an EAS project** (`eas init`,
  your own Expo account) so the app can get a real push token; without one, push registration
  no-ops safely and the in-app/Realtime notification center still works.
- **Admin panel**: `/admin` (gated by `profiles.is_admin`, set via SQL only) shows platform
  stats and every report filed, so Trust & Safety data actually goes somewhere.
- **Availability**: a PRO sets real weekly working hours and specific blocked dates; a client
  requesting a booking sees an inline warning if the chosen date falls outside those hours or
  on a blocked date (not a hard block — the request can still be sent, matching the spec's
  "surface availability" approach rather than a full slot-conflict engine).
- **"Disponible maintenant"**: a separate, simpler on/off toggle (Home screen) from the weekly
  schedule above — for "I'm free to shoot content right now." Shown as a green/orange dot on
  avatars everywhere (Explorer, the map) and on profile pages, plus a yellow ring around anyone
  with an upcoming accepted booking or matched collaboration, computed server-side in the same
  `nearby_professionals`/`nearby_creators` RPCs.
- **Instagram/TikTok handles**: a profile can list its handles (`profile-edit/personal`), shown
  as tappable links on PRO/COLLAB profile pages. Plain text fields, not OAuth account linking —
  that needs developer app registration on each platform (see below).
- **Feed tab**: a platform-wide, newest-first feed of portfolio uploads, tapping through to the
  poster's profile. v1 scope: only PRO portfolios exist today (`portfolio_items` is PRO-only),
  so COLLAB work doesn't appear there yet.
- **Auto-created profile row**: signup used to insert the `profiles` row as a separate client
  call right after `auth.signUp()` — any interruption between the two (crash, dropped
  connection) left a real auth user with no profile, which then failed loudly and confusingly
  the moment any other table tried to reference it (e.g. `creator_profiles` on onboarding). A
  `handle_new_user` trigger now creates it atomically with the auth signup itself.

Row Level Security is enforced on every table: the client is never trusted for ownership,
status transitions, or who-can-see-what — the database checks `auth.uid()` itself.

## What's NOT built yet

Deliberate omissions — per the product spec's own rule against faking functionality:

| Feature | Status | Needed before building |
|---|---|---|
| Payments / Stripe Connect | Not started | Stripe account + secret key |
| Social OAuth (Instagram/TikTok/FB/X/YouTube) | Not started | Developer app registration on each platform |
| Actually receiving push notifications | Backend verified, device delivery pending | `eas init` with your own Expo account (see Notifications above) |
| Full matching engine with search intent | Partial (real relevance sort, no skills/budget parsing) | A "what/when/where" search parser (spec §18/§19) to capture real intent to score against |
| Push notifications | Not started | Expo push tokens + a delivery trigger |

## Project structure

```
app/                 Expo Router screens (file-based routing)
  (auth)/            Welcome, login, register
  onboarding/         Mode selection + first profile setup
  (tabs)/             Home, Explore, Map (stub), Messages, Profile
  profile-edit/        Edit personal/pro/collab info post-onboarding
  pro/, collab/         Public profile detail pages
  chat/                 Conversation thread
  bookings/             My bookings (received/sent, accept/decline, reviews)
  collaborations/       Create / view / apply / my collaborations
  favorites/             Saved profiles and collaboration projects
src/components/      Reusable UI primitives (Button, Card, Input, Badge, Avatar, EmptyState, Screen)
src/features/        Feature-scoped hooks (one folder per domain)
src/lib/             Supabase client, query client, hand-written DB types, location helper
src/store/           Zustand stores (auth)
src/theme/           Design tokens (colors, spacing, radius, typography)
supabase/            SQL migrations (numbered, apply in order) + dev seed data
```
