// Runs every .from('t').select('…') found in the app against the local API (limit 1) to catch
// ambiguous/missing relations and columns. Usage: node local-dev/check-selects.mjs
import fs from 'node:fs'; import path from 'node:path';
const env = fs.readFileSync('.env.local', 'utf8');
const ANON = env.match(/ANON_KEY=(.*)/)[1];
const TOK = fs.readFileSync(process.env.TOK_FILE, 'utf8').trim();
const files = [];
(function walk(d) { for (const f of fs.readdirSync(d, { withFileTypes: true })) {
  const p = path.join(d, f.name); if (f.isDirectory()) walk(p); else if (/\.tsx?$/.test(f.name)) files.push(p); } })('app');
(function walk(d) { for (const f of fs.readdirSync(d, { withFileTypes: true })) {
  const p = path.join(d, f.name); if (f.isDirectory()) walk(p); else if (/\.tsx?$/.test(f.name)) files.push(p); } })('src');
let bad = 0, total = 0;
for (const file of files) {
  const src = fs.readFileSync(file, 'utf8');
  const re = /\.from\(\s*'([a-z_]+)'\s*\)\s*\.select\(\s*(?:'([^']*)'|`([^`]*)`)?/gs;
  let m;
  while ((m = re.exec(src))) {
    const table = m[1]; const sel = (m[2] ?? m[3] ?? '*').replace(/\s+/g, ' ').trim();
    if (sel.includes('${')) continue;
    total++;
    const r = await fetch(`http://localhost:54321/rest/v1/${table}?select=${encodeURIComponent(sel)}&limit=1`, { headers: { apikey: ANON, Authorization: `Bearer ${TOK}` } });
    if (!r.ok) { bad++; const j = await r.json().catch(() => ({})); console.log(`✗ ${file} ${table}.select(${sel})\n   ${r.status} ${j.code}: ${j.message}${j.hint ? ' | ' + j.hint : ''}`); }
  }
}
console.log(`${total - bad}/${total} selects OK`);
