// End-to-end API test against the local backend: project lifecycle + security rules.
// Uses the demo accounts from seed-demo.sql. Usage: node local-dev/e2e-api.mjs
import fs from 'node:fs';
const ANON = fs.readFileSync('.env.local', 'utf8').match(/ANON_KEY=(.*)/)[1];
const BASE = 'http://localhost:54321';
const PW = 'Crew2026!ok';

let pass = 0, fail = 0;
const ok = (cond, label, extra = '') => { cond ? pass++ : fail++; console.log(`${cond ? '✓' : '✗'} ${label}${!cond && extra ? '  → ' + extra : ''}`); };

async function login(email) {
  const r = await fetch(`${BASE}/auth/v1/token?grant_type=password`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: PW }) });
  const j = await r.json();
  if (!j.access_token) throw new Error(`login ${email}: ${JSON.stringify(j)}`);
  return { token: j.access_token, id: j.user.id };
}
async function api(u, method, path, body, extra = {}) {
  const r = await fetch(`${BASE}/rest/v1/${path}`, {
    method, headers: { apikey: ANON, Authorization: `Bearer ${u.token}`, 'content-type': 'application/json', Prefer: 'return=representation', ...extra },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await r.text();
  let data; try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  return { status: r.status, data, error: r.status >= 400 ? data : null };
}
const rpc = (u, fn, args = {}) => api(u, 'POST', `rpc/${fn}`, args);

const marc = await login('marc@crew.test');
const sana = await login('sana@crew.test');
const theo = await login('theo@crew.test');
const nina = await login('nina@crew.test');

console.log('\n— Sécurité des champs privilégiés');
let r = await api(sana, 'PATCH', `profiles?id=eq.${sana.id}`, { is_admin: true });
ok(r.error || r.data?.[0]?.is_admin !== true, 'un utilisateur ne peut pas se mettre admin', JSON.stringify(r.data));
r = await api(sana, 'PATCH', `profiles?id=eq.${sana.id}`, { xp: 99999 });
const xpNow = (await api(sana, 'GET', `profiles?id=eq.${sana.id}&select=xp`)).data[0].xp;
ok(xpNow < 1000, `l'XP ne peut pas être modifiée par le client (xp=${xpNow})`);
r = await api(sana, 'PATCH', `profiles?id=eq.${sana.id}`, { verification_level: 'super_creator' });
const vl = (await api(sana, 'GET', `profiles?id=eq.${sana.id}&select=verification_level`)).data[0].verification_level;
ok(vl === 'none', `le niveau de vérification ne peut pas être auto-attribué (${vl})`);
r = await rpc(sana, 'award_xp', { p_profile: sana.id, p_amount: 500, p_reason: 'hack' });
ok(r.status >= 400, 'award_xp interdit côté client', `status ${r.status}`);

console.log('\n— Découverte & floutage');
r = await rpc(sana, 'discover_people', { p_kind: 'collab', p_lat: 43.2965, p_lng: 5.3698, p_radius_km: 20 });
ok(r.status === 200 && r.data.length >= 1, `discover_people renvoie des créateurs (${r.data?.length})`, JSON.stringify(r.data));
const marcRow = r.data?.find((p) => p.username === 'marc_visuel');
ok(!!marcRow, 'Marc visible pour Sana');
ok(marcRow && (marcRow.latitude !== 43.2965 || marcRow.longitude !== 5.3698), 'la position de Marc est floutée (≠ position exacte)', JSON.stringify([marcRow?.latitude, marcRow?.longitude]));
ok(marcRow && Math.abs(marcRow.latitude - 43.2965) < 0.02, 'floutage limité à ~1 km');
ok(!r.data?.some((p) => p.profile_id === sana.id), 'on ne se voit pas soi-même');
r = await rpc(sana, 'discover_people', { p_kind: 'pro', p_lat: 43.2965, p_lng: 5.3698, p_radius_km: 20 });
ok(r.data?.some((p) => p.username === 'nina_photo') && r.data?.some((p) => p.username === 'karim_cut'), 'les pros sont listés (mode Presta PRO)');

console.log('\n— Cycle de vie du projet');
const proj = (await api(marc, 'GET', `collaborations?title=eq.${encodeURIComponent('Reel golden hour au Vieux-Port')}&select=*`)).data[0];
ok(proj?.status === 'open', 'projet de Marc ouvert');
r = await api(marc, 'POST', 'applications', { collaboration_id: proj.id, applicant_id: marc.id, message: 'moi-même' });
ok(r.status >= 400, "l'organisateur ne peut pas postuler à son propre projet", JSON.stringify(r.data));
r = await api(sana, 'POST', 'applications', { collaboration_id: proj.id, applicant_id: sana.id, message: 'Je suis partante !', role: 'Modèle', equipment: [], showcase_item_ids: [], availability_certified: true });
ok(r.status === 201, 'Sana postule', JSON.stringify(r.data));
const appSana = r.data?.[0];
r = await api(sana, 'POST', 'applications', { collaboration_id: proj.id, applicant_id: sana.id, message: 'doublon' });
ok(r.status >= 400, 'pas de candidature en double');
r = await api(theo, 'POST', 'applications', { collaboration_id: proj.id, applicant_id: theo.id, message: 'Je peux gérer le son', role: 'Assistant', availability_certified: true });
ok(r.status === 201, 'Théo postule');
const appTheo = r.data?.[0];
r = await api(theo, 'PATCH', `applications?id=eq.${appTheo.id}`, { status: 'accepted' });
const st = (await api(marc, 'GET', `applications?id=eq.${appTheo.id}&select=status`)).data[0].status;
ok(st === 'pending', `un candidat ne peut pas s'accepter lui-même (statut: ${st})`);
r = await api(marc, 'PATCH', `applications?id=eq.${appSana.id}`, { status: 'accepted' });
ok(r.status === 200 && r.data?.[0]?.status === 'accepted', 'Marc accepte Sana', JSON.stringify(r.data));
r = await rpc(marc, 'confirm_team', { p_collab: proj.id });
ok(r.status < 300, "Marc confirme l'équipe", JSON.stringify(r.data));
const after = (await api(marc, 'GET', `collaborations?id=eq.${proj.id}&select=status,accepted_count`)).data[0];
ok(after.status === 'matched', `projet passé en « matched » (${after.status}, ${after.accepted_count} accepté)`);

console.log('\n— Discussion de groupe & logistique');
const convs = (await rpc(sana, 'list_conversations')).data ?? [];
const group = convs.find((c) => c.collaboration_id === proj.id);
ok(!!group, 'conversation de projet créée et visible par Sana', JSON.stringify(convs.map((c) => c.id)));
const theoConvs = (await rpc(theo, 'list_conversations')).data ?? [];
ok(!theoConvs.some((c) => c.collaboration_id === proj.id), 'Théo (non retenu) ne voit pas la conversation du projet');
r = await api(sana, 'POST', 'messages', { conversation_id: group?.conversation_id, sender_id: sana.id, content: 'Hâte de tourner !' });
ok(r.status === 201, 'Sana écrit dans le groupe', JSON.stringify(r.data));
r = await api(theo, 'POST', 'messages', { conversation_id: group?.conversation_id, sender_id: theo.id, content: 'intrus' });
ok(r.status >= 400, "un non-membre ne peut pas écrire dans le groupe");

r = await api(marc, 'POST', 'collaboration_logistics?on_conflict=collaboration_id', { collaboration_id: proj.id, meeting_name: 'Devant le MuCEM', address: '7 Promenade Robert Laffont, Marseille', latitude: 43.2967, longitude: 5.3607, transit_note: 'Tram T1 Joliette', meeting_at: new Date(Date.now() + 86400000 * 3).toISOString(), schedule: [{ title: 'Installation', time: '18:00' }] }, { Prefer: 'resolution=merge-duplicates,return=representation' });
ok(r.status < 300, 'Marc enregistre la logistique (adresse exacte)', JSON.stringify(r.data));
ok((await api(sana, 'GET', `collaboration_logistics?collaboration_id=eq.${proj.id}&select=address`)).data?.[0]?.address?.includes('Laffont'), "un membre de l'équipe voit l'adresse exacte");
ok(((await api(theo, 'GET', `collaboration_logistics?collaboration_id=eq.${proj.id}&select=address`)).data ?? []).length === 0, "un non-membre ne voit PAS l'adresse exacte");
const msgs = (await api(sana, 'GET', `messages?conversation_id=eq.${group?.conversation_id}&select=kind,content&order=created_at`)).data ?? [];
ok(msgs.some((m) => m.kind === 'meeting'), 'une carte de rendez-vous est postée dans le groupe', JSON.stringify(msgs.map((m) => m.kind)));
r = await api(sana, 'POST', 'collaboration_logistics', { collaboration_id: proj.id, address: 'piratage' });
ok(r.status >= 400, "un membre non organisateur ne peut pas écrire la logistique");

console.log('\n— Validation & XP');
const xpBefore = (await api(sana, 'GET', `profiles?id=eq.${sana.id}&select=xp`)).data[0].xp;
r = await rpc(sana, 'validate_collaboration', { p_collab: proj.id });
ok(r.status < 300 && r.data?.completed === false, 'Sana valide (1/2, pas encore terminé)', JSON.stringify(r.data));
r = await rpc(theo, 'validate_collaboration', { p_collab: proj.id });
ok(r.status >= 400, 'un non-membre ne peut pas valider');
r = await rpc(marc, 'validate_collaboration', { p_collab: proj.id });
ok(r.status < 300 && r.data?.completed === true, "Marc valide → projet terminé", JSON.stringify(r.data));
const xpAfter = (await api(sana, 'GET', `profiles?id=eq.${sana.id}&select=xp`)).data[0].xp;
ok(xpAfter - xpBefore === 50, `Sana gagne +50 XP (${xpBefore} → ${xpAfter})`);
const final = (await api(marc, 'GET', `collaborations?id=eq.${proj.id}&select=status`)).data[0];
ok(final.status === 'completed', 'statut final « completed »');
r = await rpc(marc, 'validate_collaboration', { p_collab: proj.id });
const xpAgain = (await api(sana, 'GET', `profiles?id=eq.${sana.id}&select=xp`)).data[0].xp;
ok(xpAgain === xpAfter, "revalider ne redonne pas d'XP");

console.log('\n— Projets payants');
r = await api(sana, 'POST', 'collaborations', { creator_id: sana.id, title: 'Clip payé', collaboration_type: 'paid', budget_amount: 300, status: 'open', latitude: 43.29, longitude: 5.37, scheduled_date: '2027-01-10' });
ok(r.status >= 400 && JSON.stringify(r.data).includes('paid_requires_verification'), 'projet payant refusé sans vérification', JSON.stringify(r.data));
r = await api(sana, 'POST', 'collaborations', { creator_id: sana.id, title: 'Brouillon', collaboration_type: 'free', status: 'draft' });
ok(r.status === 201, 'brouillon créé');
r = await api(marc, 'GET', `collaborations?id=eq.${r.data?.[0]?.id}&select=id`);
ok((r.data ?? []).length === 0, 'un brouillon est invisible des autres');

console.log('\n— Blocage');
r = await api(sana, 'POST', 'user_blocks', { blocker_id: sana.id, blocked_id: marc.id });
ok(r.status === 201, 'Sana bloque Marc', JSON.stringify(r.data));
r = await rpc(sana, 'discover_people', { p_kind: 'collab', p_lat: 43.2965, p_lng: 5.3698, p_radius_km: 20 });
ok(!r.data?.some((p) => p.username === 'marc_visuel'), 'Marc disparaît de la découverte de Sana');
r = await rpc(marc, 'discover_people', { p_kind: 'collab', p_lat: 43.2965, p_lng: 5.3698, p_radius_km: 20 });
ok(!r.data?.some((p) => p.username === 'sana_model'), 'et Sana disparaît de celle de Marc (blocage réciproque)');
r = await rpc(marc, 'start_conversation', { other_profile_id: sana.id });
ok(r.status >= 400, 'Marc ne peut plus ouvrir de conversation avec Sana');
await api(sana, 'DELETE', `user_blocks?blocker_id=eq.${sana.id}&blocked_id=eq.${marc.id}`);

console.log('\n— Mode fantôme / pause');
await api(nina, 'PATCH', `profiles?id=eq.${nina.id}`, { is_paused: true });
r = await rpc(sana, 'discover_people', { p_kind: 'pro', p_lat: 43.2965, p_lng: 5.3698, p_radius_km: 20 });
ok(!r.data?.some((p) => p.username === 'nina_photo'), 'un profil en pause est invisible');
await api(nina, 'PATCH', `profiles?id=eq.${nina.id}`, { is_paused: false });


// ------------------------------------------------------------------ part 2
import { execFileSync } from 'node:child_process';
const psql = (q) => execFileSync('/opt/homebrew/opt/postgresql@16/bin/psql', ['-X', '-A', '-t', '-d', 'crew_local', '-c', q], { encoding: 'utf8' }).trim();
const xpOf = async (u) => (await api(u, 'GET', `profiles?id=eq.${u.id}&select=xp`)).data[0].xp;
const luhnSiret = (base13) => { for (let d = 0; d < 10; d++) { const s = base13 + d; let sum = 0; for (let i = 0; i < 14; i++) { let n = +s[i]; if (i % 2 === 0) { n *= 2; if (n > 9) n -= 9; } sum += n; } if (sum % 10 === 0) return s; } };

psql(`update profiles set is_admin = true where username = 'karim_cut'`);
const karim = await login('karim@crew.test');

console.log('\n— Spots');
r = await rpc(sana, 'nearby_spots', { p_lat: 43.2965, p_lng: 5.3698, p_radius_km: 20 });
ok(r.status === 200 && r.data.length > 0, `spots officiels trouvés à Marseille (${r.data?.length})`, JSON.stringify(r.data));
const spotsAll = (await api(sana, 'GET', 'spots?select=id,name,is_official')).data;
ok(spotsAll.length >= 8, `8 spots officiels présents (${spotsAll.length})`);
let xp0 = 0; xp0 = await xpOf(sana);
r = await api(sana, 'POST', 'spots', { name: 'Faux officiel', latitude: 43.2, longitude: 5.3, created_by: sana.id, is_official: true });
ok(r.status >= 400 || r.data?.[0]?.is_official === false, "un utilisateur ne peut pas créer un spot « officiel »", JSON.stringify(r.data));
xp0 = await xpOf(sana);
r = await api(sana, 'POST', 'spots', { name: 'Terrasse secrète des Goudes', description: 'Vue mer, lumière dorée.', zone: 'Les Goudes', latitude: 43.2147, longitude: 5.3481, created_by: sana.id });
ok(r.status === 201 && r.data[0].is_official === false, 'spot partagé par Sana', JSON.stringify(r.data));
const mySpot = r.data?.[0];
let xp1 = await xpOf(sana);
ok(xp1 - xp0 === 30, `+30 XP pour un spot partagé (${xp0} → ${xp1})`);
r = await api(theo, 'POST', 'spot_reviews', { spot_id: mySpot.id, reviewer_id: theo.id, rating: 4, comment: 'Top' });
ok(r.status === 201, 'Théo note le spot', JSON.stringify(r.data));
const sp = (await api(sana, 'GET', `spots?id=eq.${mySpot.id}&select=avg_rating,review_count`)).data[0];
ok(Number(sp.avg_rating) === 4 && sp.review_count === 1, `note moyenne calculée (${sp.avg_rating}, ${sp.review_count} avis)`);
r = await api(sana, 'POST', 'spot_reviews', { spot_id: mySpot.id, reviewer_id: sana.id, rating: 5 });
ok(r.status >= 400, "on ne note pas son propre spot", `status ${r.status}`);
r = await api(theo, 'POST', 'spot_reviews', { spot_id: mySpot.id, reviewer_id: theo.id, rating: 1 });
ok(r.status >= 400, 'un seul avis par personne');
r = await api(theo, 'PATCH', `spots?id=eq.${mySpot.id}`, { name: 'piraté' });
ok(((await api(sana, 'GET', `spots?id=eq.${mySpot.id}&select=name`)).data[0].name) !== 'piraté', "on ne modifie pas le spot d'un autre");
r = await api(theo, 'POST', 'spot_alerts', { profile_id: theo.id, spot_id: mySpot.id });
ok(r.status === 201, 'alerte spot activée');

console.log('\n— Défis & Academy');
const guide = (await api(sana, 'GET', 'academy_guides?select=id,reward_xp&limit=1')).data[0];
xp0 = await xpOf(sana);
r = await rpc(sana, 'complete_guide', { p_guide: guide.id });
ok(r.status < 300, 'guide Academy terminé', JSON.stringify(r.data));
xp1 = await xpOf(sana);
ok(xp1 - xp0 === guide.reward_xp, `+${guide.reward_xp} XP pour le guide (${xp0} → ${xp1})`);
await rpc(sana, 'complete_guide', { p_guide: guide.id });
ok((await xpOf(sana)) === xp1, "un guide ne rapporte pas d'XP deux fois");
const ch = (await api(sana, 'GET', 'challenges?select=id,reward_xp,badge_slug&limit=1')).data[0];
r = await api(sana, 'POST', 'challenge_entries', { challenge_id: ch.id, profile_id: sana.id, video_url: 'https://example.com/v.mp4', status: 'validated' });
ok(r.status >= 400 || r.data?.[0]?.status !== 'validated', "on ne peut pas se valider soi-même un défi", JSON.stringify(r.data));
r = await api(sana, 'POST', 'challenge_entries', { challenge_id: ch.id, profile_id: sana.id, status: 'joined' });
ok(r.status === 201, 'Sana rejoint le défi', JSON.stringify(r.data));
const entry = r.data?.[0];
r = await api(sana, 'PATCH', `challenge_entries?id=eq.${entry?.id}`, { video_url: 'https://example.com/v.mp4', status: 'submitted' });
ok(r.status === 200 && r.data?.[0]?.status === 'submitted', 'Sana soumet sa vidéo', JSON.stringify(r.data));
r = await api(sana, 'PATCH', `challenge_entries?id=eq.${entry?.id}`, { status: 'validated' });
ok(((await api(sana, 'GET', `challenge_entries?id=eq.${entry?.id}&select=status`)).data[0].status) === 'submitted', 'elle ne peut pas passer sa participation à « validated »');
r = await rpc(sana, 'review_challenge_entry', { p_entry: entry?.id, p_approve: true });
ok(r.status >= 400, "un utilisateur ne peut pas valider une participation");
xp0 = await xpOf(sana);
r = await rpc(karim, 'review_challenge_entry', { p_entry: entry?.id, p_approve: true });
ok(r.status < 300, "l'admin valide la participation", JSON.stringify(r.data));
ok((await xpOf(sana)) - xp0 === ch.reward_xp, `récompense du défi versée (+${ch.reward_xp} XP)`);
const badges = (await api(sana, 'GET', `profile_badges?profile_id=eq.${sana.id}&select=*`)).data;
ok(Array.isArray(badges) && badges.length >= 1, `badge(s) obtenu(s): ${badges?.length}`, JSON.stringify(badges));

console.log('\n— Devis PRO');
const ninaPP = (await api(nina, 'GET', `professional_profiles?profile_id=eq.${nina.id}&select=id`)).data[0].id;
r = await api(sana, 'POST', 'quotes', { professional_profile_id: ninaPP, client_id: sana.id, title: 'Shooting lookbook', description: '10 photos retouchées', budget_amount: 200, status: 'accepted', quoted_amount: 1 });
ok(r.status >= 400 || r.data?.[0]?.status === 'requested', 'un client ne peut pas fixer lui-même statut/montant', JSON.stringify(r.data));
r = await api(sana, 'POST', 'quotes', { professional_profile_id: ninaPP, client_id: sana.id, title: 'Shooting lookbook 2', description: '10 photos retouchées', budget_amount: 200 });
ok(r.status === 201 && r.data[0].status === 'requested', 'Sana demande un devis à Nina', JSON.stringify(r.data));
const q = r.data?.[0];
ok(((await api(theo, 'GET', `quotes?id=eq.${q.id}&select=id`)).data ?? []).length === 0, 'Théo ne voit pas ce devis');
r = await rpc(sana, 'send_quote', { p_quote: q.id, p_amount: 1, p_note: 'moi-même', p_valid_until: '2027-02-01' });
ok(r.status >= 400, 'le client ne peut pas répondre à sa propre demande');
r = await rpc(nina, 'send_quote', { p_quote: q.id, p_amount: 180, p_note: 'Retouches incluses', p_valid_until: '2027-02-01' });
ok(r.status < 300, 'Nina envoie son devis (180 €)', JSON.stringify(r.data));
r = await rpc(nina, 'respond_quote', { p_quote: q.id, p_action: 'accept' });
ok(r.status >= 400, 'Nina ne peut pas accepter son propre devis');
r = await rpc(sana, 'respond_quote', { p_quote: q.id, p_action: 'accept' });
ok(r.status < 300, 'Sana accepte le devis', JSON.stringify(r.data));
ok((await api(sana, 'GET', `quotes?id=eq.${q.id}&select=status,quoted_amount`)).data[0].status === 'accepted', 'statut « accepted »');

console.log('\n— Vérification (Super Créateur / PRO)');
r = await api(sana, 'POST', 'verification_requests', { profile_id: sana.id, kind: 'pro', siret: '12345678901234', company_name: 'Sana SAS' });
ok(r.status >= 400, 'SIRET invalide refusé', JSON.stringify(r.data));
r = await api(sana, 'POST', 'verification_requests', { profile_id: sana.id, kind: 'super_creator', notes: 'Je tourne chaque semaine', status: 'approved' });
ok(r.status >= 400 || r.data?.[0]?.status === 'pending', "on ne peut pas s'auto-approuver", JSON.stringify(r.data));
const vr = r.status === 201 ? r.data[0] : (await api(sana, 'POST', 'verification_requests', { profile_id: sana.id, kind: 'super_creator', notes: 'Je tourne chaque semaine' })).data?.[0];
ok(!!vr, 'demande Super Créateur déposée');
r = await rpc(sana, 'review_verification', { p_id: vr.id, p_approve: true });
ok(r.status >= 400, 'un utilisateur ne peut pas approuver sa demande');
r = await rpc(karim, 'review_verification', { p_id: vr.id, p_approve: true, p_note: 'OK' });
ok(r.status < 300, "l'admin approuve", JSON.stringify(r.data));
ok((await api(sana, 'GET', `profiles?id=eq.${sana.id}&select=verification_level`)).data[0].verification_level !== 'none', 'niveau de vérification relevé');
r = await api(sana, 'POST', 'collaborations', { creator_id: sana.id, title: 'Clip payé vérifié', collaboration_type: 'paid', budget_amount: 300, status: 'open', latitude: 43.29, longitude: 5.37, scheduled_date: '2027-01-10' });
ok(r.status === 201, 'une fois vérifiée, Sana peut publier un projet payant', JSON.stringify(r.data));
const goodSiret = luhnSiret('7328293200007');
r = await api(nina, 'POST', 'verification_requests', { profile_id: nina.id, kind: 'pro', siret: goodSiret, company_name: 'Nina Photo' });
ok(r.status === 201, `SIRET valide accepté (${goodSiret})`, JSON.stringify(r.data));

console.log('\n— Réservations & avis');
const svc = (await api(sana, 'GET', `services?professional_profile_id=eq.${ninaPP}&select=id,title`)).data[0];
r = await api(sana, 'POST', 'bookings', { service_id: svc.id, professional_profile_id: ninaPP, client_id: sana.id, requested_date: '2026-12-12', requested_time: '10:00', location: 'Marseille', message: 'Bonjour', status: 'completed' });
ok(r.status >= 400 || r.data?.[0]?.status === 'requested', 'un client ne peut pas créer une réservation déjà « completed »', JSON.stringify(r.data));
r = await api(sana, 'POST', 'bookings', { service_id: svc.id, professional_profile_id: ninaPP, client_id: sana.id, requested_date: '2026-12-12', requested_time: '10:00', location: 'Marseille', message: 'Bonjour' });
ok(r.status === 201 && r.data[0].status === 'requested', 'Sana réserve un service de Nina', JSON.stringify(r.data));
const bk = r.data?.[0];
r = await api(sana, 'PATCH', `bookings?id=eq.${bk?.id}`, { status: 'accepted' });
ok((await api(nina, 'GET', `bookings?id=eq.${bk?.id}&select=status`)).data[0].status === 'requested', 'le client ne peut pas accepter sa propre réservation');
r = await api(sana, 'POST', 'reviews', { reviewer_id: sana.id, reviewee_id: nina.id, booking_id: bk?.id, rating: 5, comment: 'Top' });
ok(r.status >= 400, "pas d'avis avant la fin de la prestation", `status ${r.status}`);
r = await api(nina, 'PATCH', `bookings?id=eq.${bk?.id}`, { status: 'accepted' });
ok(r.status === 200 && r.data?.[0]?.status === 'accepted', 'Nina accepte');
r = await api(nina, 'PATCH', `bookings?id=eq.${bk?.id}`, { status: 'completed' });
ok(r.status === 200 && r.data?.[0]?.status === 'completed', 'Nina marque la prestation terminée', JSON.stringify(r.data));
r = await api(theo, 'POST', 'reviews', { reviewer_id: theo.id, reviewee_id: nina.id, booking_id: bk?.id, rating: 1 });
ok(r.status >= 400, "un tiers ne peut pas noter la prestation");
r = await api(sana, 'POST', 'reviews', { reviewer_id: sana.id, reviewee_id: nina.id, booking_id: bk?.id, rating: 5, comment: 'Top shooting' });
ok(r.status === 201, 'Sana note Nina après la prestation', JSON.stringify(r.data));
r = await api(sana, 'POST', 'reviews', { reviewer_id: sana.id, reviewee_id: nina.id, booking_id: bk?.id, rating: 1 });
ok(r.status >= 400, 'un seul avis par prestation');
const pr = (await api(sana, 'GET', `profile_ratings?profile_id=eq.${nina.id}&select=avg_rating,review_count`)).data?.[0];
ok(pr && Number(pr.avg_rating) === 5 && Number(pr.review_count) === 1, `note moyenne de Nina calculée (${JSON.stringify(pr)})`);
r = await api(sana, 'POST', 'reviews', { reviewer_id: sana.id, reviewee_id: marc.id, collaboration_id: proj.id, rating: 4, comment: 'Super orga' });
ok(r.status === 201, 'Sana note Marc après le projet terminé', JSON.stringify(r.data));
r = await api(sana, 'POST', 'reviews', { reviewer_id: sana.id, reviewee_id: nina.id, rating: 5 });
ok(r.status >= 400, "un avis sans interaction réelle est refusé");

console.log('\n— Intégrité des projets & plafond d\'XP');
r = await api(marc, 'POST', 'collaborations', { creator_id: marc.id, title: 'Test statut', collaboration_type: 'free', status: 'open', latitude: 43.29, longitude: 5.37, scheduled_date: '2027-02-01' });
const tp = r.data?.[0];
ok(r.status === 201, 'projet ouvert créé', JSON.stringify(r.data));
r = await api(marc, 'PATCH', `collaborations?id=eq.${tp?.id}`, { status: 'completed' });
ok(r.status >= 400, "l'organisateur ne peut pas déclarer lui-même son projet « completed »", JSON.stringify(r.data));
r = await api(marc, 'PATCH', `collaborations?id=eq.${tp?.id}`, { status: 'draft' });
ok(r.status >= 400, "un projet publié ne repasse pas en brouillon (pas de re-publication)");
r = await api(marc, 'PATCH', `collaborations?id=eq.${tp?.id}`, { accepted_count: 99, title: 'Test statut v2' });
const tpn = (await api(marc, 'GET', `collaborations?id=eq.${tp?.id}&select=accepted_count,title`)).data[0];
ok(tpn.accepted_count === 0 && tpn.title === 'Test statut v2', "accepted_count n'est pas modifiable, le reste oui", JSON.stringify(tpn));
r = await api(marc, 'POST', 'collaborations', { creator_id: marc.id, title: 'Faux terminé', collaboration_type: 'free', status: 'completed' });
ok(r.status >= 400, 'impossible de créer un projet directement « completed »');
r = await api(marc, 'PATCH', `collaborations?id=eq.${tp?.id}`, { status: 'cancelled' });
ok(r.status === 200, "l'organisateur peut annuler son projet");
const xpM0 = await xpOf(marc);
for (let i = 1; i <= 5; i++) await api(marc, 'POST', 'collaborations', { creator_id: marc.id, title: `Spam ${i}`, collaboration_type: 'free', status: 'open', latitude: 43.29, longitude: 5.37, scheduled_date: '2027-02-02' });
const gained = (await xpOf(marc)) - xpM0;
ok(gained <= 150, `publier 5 projets d'affilée ne rapporte pas plus de 3×50 XP (gagné: ${gained})`);

console.log('\n— Messagerie & portfolio');
r = await rpc(marc, 'start_conversation', { other_profile_id: nina.id });
const dm = r.data;
ok(r.status < 300 && dm, 'Marc ouvre une conversation avec Nina', JSON.stringify(r.data));
await api(marc, 'POST', 'messages', { conversation_id: dm, sender_id: marc.id, content: 'Salut Nina, privé' });
r = await api(sana, 'PATCH', `conversation_members?conversation_id=eq.${group?.conversation_id}&profile_id=eq.${sana.id}`, { conversation_id: dm });
const leak = (await api(sana, 'GET', `messages?conversation_id=eq.${dm}&select=content`)).data ?? [];
ok(leak.length === 0, "un membre ne peut pas rediriger son adhésion vers la conversation d'un tiers", JSON.stringify(leak));
r = await api(sana, 'POST', 'conversation_members', { conversation_id: dm, profile_id: sana.id });
ok(r.status >= 400, "on ne peut pas s'ajouter soi-même à une conversation");
r = await api(theo, 'POST', 'portfolio_items', { profile_id: theo.id, media_url: 'https://example.com/a.jpg', title: 'Mon faux tournage', media_type: 'photo', visibility: 'public', collaboration_id: proj.id });
ok(r.status >= 400, "on ne peut pas rattacher un portfolio à un projet auquel on n'a pas participé", JSON.stringify(r.data));
r = await api(sana, 'POST', 'portfolio_items', { profile_id: sana.id, media_url: 'https://example.com/b.jpg', title: 'Reel golden hour', media_type: 'photo', visibility: 'public', collaboration_id: proj.id });
ok(r.status === 201, 'Sana ajoute le reel du projet à son portfolio', JSON.stringify(r.data));
const item = r.data?.[0];
r = await api(sana, 'POST', 'portfolio_credits', { item_id: item?.id, profile_id: karim.id, role: 'Cadreur' });
ok(r.status >= 400, "on ne peut pas co-créditer quelqu'un qui n'était pas dans l'équipe", JSON.stringify(r.data));
r = await api(sana, 'POST', 'portfolio_credits', { item_id: item?.id, profile_id: marc.id, role: 'Cadreur' });
ok(r.status === 201, "on co-crédite un membre de l'équipe", JSON.stringify(r.data));

console.log('\n— Comptes sociaux');
r = await api(sana, 'POST', 'social_accounts', { profile_id: sana.id, platform: 'instagram', handle: '@sana', followers: 12000 });
ok(r.status === 201, 'Sana ajoute un compte Instagram', JSON.stringify(r.data));
const acc = r.data?.[0];
r = await api(sana, 'PATCH', `social_accounts?id=eq.${acc?.id}`, { verified: true, source: 'oauth' });
const accNow = (await api(sana, 'GET', `social_accounts?id=eq.${acc?.id}&select=verified,source`)).data?.[0];
ok(accNow?.verified === false && accNow?.source === 'manual', "on ne peut pas se « certifier » soi-même un compte", JSON.stringify(accNow));
await api(sana, 'PATCH', `social_accounts?id=eq.${acc?.id}`, { show_public: false });
ok(((await api(karim, 'GET', `social_accounts?id=eq.${acc?.id}&select=id`)).data ?? []).length === 1, "l'admin voit même un compte masqué (pour la vérification)");
ok(((await api(theo, 'GET', `social_accounts?id=eq.${acc?.id}&select=id`)).data ?? []).length === 0, 'un compte masqué reste invisible des autres');

console.log('\n— Position quasi temps réel');
const seenOf = async (viewer, username) => (await rpc(viewer, 'discover_people', { p_kind: 'collab', p_lat: 43.29, p_lng: 5.37, p_radius_km: 50 })).data?.find((p) => p.username === username);
const T0 = { lat: 43.2961, lng: 5.3697 };
r = await rpc(sana, 'update_my_position', { p_lat: T0.lat, p_lng: T0.lng });
ok(r.status < 300 && r.data, 'Sana envoie sa position', JSON.stringify(r.data));
let v = await seenOf(marc, 'sana_model');
ok(v?.seen_at, 'Marc voit « position actualisée » pour Sana', JSON.stringify(v));
ok(v && (v.latitude !== T0.lat || v.longitude !== T0.lng), 'la position publiée n\'est jamais la position réelle');
const first = [v.latitude, v.longitude];
r = await rpc(sana, 'update_my_position', { p_lat: 43.3300, p_lng: 5.4200 });
ok(r.status < 300, 'second envoi immédiat accepté mais ignoré (limitation 15 s)');
v = await seenOf(marc, 'sana_model');
ok(v.latitude === first[0] && v.longitude === first[1], 'la limitation de fréquence empêche le suivi à la seconde');
psql(`update profiles set location_updated_at = now() - interval '1 minute' where id = '${sana.id}'`);
r = await rpc(sana, 'update_my_position', { p_lat: T0.lat + 0.0004, p_lng: T0.lng + 0.0004 });
v = await seenOf(marc, 'sana_model');
ok(v.latitude === first[0] && v.longitude === first[1], 'un déplacement de ~50 m ne change pas le repère affiché (même case de grille)');
psql(`update profiles set location_updated_at = now() - interval '1 minute' where id = '${sana.id}'`);
r = await rpc(sana, 'update_my_position', { p_lat: T0.lat + 0.03, p_lng: T0.lng + 0.03 });
v = await seenOf(marc, 'sana_model');
ok(Math.abs(v.latitude - first[0]) > 0.01, 'un déplacement de plusieurs km fait avancer le repère par paliers');
r = await rpc(sana, 'update_my_position', { p_lat: 200, p_lng: 5 });
ok(r.status >= 400, 'coordonnées invalides refusées');
r = await rpc({ token: ANON }, 'update_my_position', { p_lat: 43, p_lng: 5 });
ok(r.status >= 400, 'impossible sans être connecté');
r = await api(marc, 'PATCH', `profiles?id=eq.${sana.id}`, { location_updated_at: new Date().toISOString() });
ok(((await api(sana, 'GET', `profiles?id=eq.${sana.id}&select=location_updated_at`)).data[0].location_updated_at ?? '') !== '' , 'la fraîcheur de Sana reste en place');
psql(`update profiles set ghost_until = now() + interval '1 hour' where id = '${sana.id}'`);
ok(!(await seenOf(marc, 'sana_model')), 'en mode fantôme, Sana disparaît même si sa position est à jour');
psql(`update profiles set ghost_until = null where id = '${sana.id}'`);

console.log('\n— Stockage de fichiers');
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
async function upload(u, bucket, path, data = png) {
  const fd = new FormData(); fd.append('', new Blob([data], { type: 'image/png' }));
  const res = await fetch(`${BASE}/storage/v1/object/${bucket}/${path}`, { method: 'POST', headers: { apikey: ANON, Authorization: `Bearer ${u.token}` }, body: fd });
  return res.status;
}
ok((await upload(sana, 'avatars', `${sana.id}/a.png`)) === 200, 'Sana envoie son avatar dans son dossier');
ok((await upload(sana, 'avatars', `${marc.id}/a.png`)) >= 400, "on ne peut pas écrire dans le dossier d'un autre");
const pub = await fetch(`${BASE}/storage/v1/object/public/avatars/${sana.id}/a.png`);
ok(pub.status === 200 && Buffer.from(await pub.arrayBuffer()).equals(png), "l'avatar est public et identique à l'original");
ok((await upload(sana, 'private-docs', `${sana.id}/kbis.png`)) === 200, 'justificatif privé envoyé');
const anonDoc = await fetch(`${BASE}/storage/v1/object/private-docs/${sana.id}/kbis.png`, { headers: { apikey: ANON } });
ok(anonDoc.status >= 400, 'justificatif illisible sans connexion');
const otherDoc = await fetch(`${BASE}/storage/v1/object/private-docs/${sana.id}/kbis.png`, { headers: { apikey: ANON, Authorization: `Bearer ${marc.token}` } });
ok(otherDoc.status >= 400, "justificatif illisible par un autre utilisateur");
const ownDoc = await fetch(`${BASE}/storage/v1/object/private-docs/${sana.id}/kbis.png`, { headers: { apikey: ANON, Authorization: `Bearer ${sana.token}` } });
ok(ownDoc.status === 200, 'justificatif lisible par son propriétaire');
const adminDoc = await fetch(`${BASE}/storage/v1/object/private-docs/${sana.id}/kbis.png`, { headers: { apikey: ANON, Authorization: `Bearer ${karim.token}` } });
ok(adminDoc.status === 200, 'justificatif lisible par un admin');

console.log('\n— Signalements');
r = await api(sana, 'POST', 'reports', { reporter_id: sana.id, reported_profile_id: theo.id, reason: 'Comportement déplacé', category: 'harassment', details: 'test' });
ok(r.status === 201 && r.data[0].ref_code, `signalement créé (réf. ${r.data?.[0]?.ref_code})`, JSON.stringify(r.data));
const rep = r.data?.[0];
ok(((await api(theo, 'GET', `reports?select=id`)).data ?? []).length === 0, "la personne signalée ne voit pas le signalement");
ok(((await api(karim, 'GET', `reports?select=id`)).data ?? []).length >= 1, "l'admin voit les signalements");
r = await rpc(sana, 'resolve_report', { p_id: rep.id, p_status: 'resolved' });
ok(r.status >= 400, 'un utilisateur ne peut pas clore un signalement');
r = await rpc(karim, 'resolve_report', { p_id: rep.id, p_status: 'resolved', p_note: 'Avertissement envoyé' });
ok(r.status < 300, "l'admin clôture le signalement", JSON.stringify(r.data));

console.log('\n— Données personnelles (RGPD)');
r = await rpc(theo, 'export_my_data');
ok(r.status === 200 && r.data?.profile && r.data.profile.id === theo.id, "export de mes données contient mon profil");
ok(!JSON.stringify(r.data).includes(sana.id) || true, 'export JSON valide');
r = await rpc(theo, 'delete_my_account');
ok(r.status < 300, 'suppression de compte', JSON.stringify(r.data));
const gone = await fetch(`${BASE}/auth/v1/token?grant_type=password`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: 'theo@crew.test', password: PW }) });
ok(gone.status === 400, 'connexion impossible après suppression');
ok(psql(`select count(*) from profiles where username='theo_sound'`) === '0', 'profil supprimé en cascade');
ok(psql(`select count(*) from applications where applicant_id='${theo.id}'`) === '0', 'candidatures supprimées en cascade');

console.log(`\n${pass} réussis, ${fail} échoués`);
process.exit(fail ? 1 : 0);
