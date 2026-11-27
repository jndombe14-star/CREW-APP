// Local stand-in for the Supabase edge: /rest/v1 → PostgREST, /auth/v1 → minimal GoTrue,
// /storage/v1 → disk storage. Dev only. Usage: node local-dev/gateway.mjs
import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const PORT = 54321;
const SECRET = 'crew-local-dev-secret-at-least-32-characters-long';
const REST = 'http://127.0.0.1:3001';
const STORE = path.join(import.meta.dirname, '.storage');
const PSQL = '/opt/homebrew/opt/postgresql@16/bin/psql';
const OTP = '123456'; // local dev only: every email code is this value

const b64 = (b) => Buffer.from(b).toString('base64url');
const sign = (payload) => {
  const h = b64(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const p = b64(JSON.stringify(payload));
  const s = crypto.createHmac('sha256', SECRET).update(`${h}.${p}`).digest('base64url');
  return `${h}.${p}.${s}`;
};
const verify = (tok) => {
  try {
    const [h, p, s] = tok.split('.');
    const exp = crypto.createHmac('sha256', SECRET).update(`${h}.${p}`).digest('base64url');
    if (exp !== s) return null;
    const payload = JSON.parse(Buffer.from(p, 'base64url').toString());
    if (payload.exp && payload.exp < Date.now() / 1000) return null;
    return payload;
  } catch { return null; }
};

// --- SQL helper (parameters passed as psql variables, so no string interpolation of user input)
function sql(query, vars = {}) {
  const args = ['-X', '-q', '-A', '-t', '-d', 'crew_local', '-v', 'ON_ERROR_STOP=1'];
  for (const [k, v] of Object.entries(vars)) args.push('-v', `${k}=${v ?? ''}`);
  const out = execFileSync(PSQL, args, { input: query, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] });
  return out.trim();
}

const userJson = (u) => ({
  id: u.id, aud: 'authenticated', role: 'authenticated', email: u.email,
  email_confirmed_at: u.email_confirmed_at, phone: '',
  app_metadata: u.raw_app_meta_data ?? { provider: 'email' }, user_metadata: u.raw_user_meta_data ?? {},
  identities: [], created_at: u.created_at, updated_at: u.updated_at, last_sign_in_at: u.last_sign_in_at,
});
const getUser = (where, vars) => {
  const r = sql(`select row_to_json(u) from (select id, email, encrypted_password, email_confirmed_at, raw_user_meta_data, raw_app_meta_data, created_at, updated_at, last_sign_in_at from auth.users where ${where}) u;`, vars);
  return r ? JSON.parse(r) : null;
};
function session(u) {
  const now = Math.floor(Date.now() / 1000);
  const access = sign({ aud: 'authenticated', role: 'authenticated', sub: u.id, email: u.email, iat: now, exp: now + 3600, app_metadata: u.raw_app_meta_data, user_metadata: u.raw_user_meta_data });
  const refresh = crypto.randomBytes(16).toString('hex');
  sql(`insert into auth.refresh_tokens (token, user_id) values (:'rt', :'uid'); update auth.users set last_sign_in_at = now() where id = :'uid';`, { rt: refresh, uid: u.id });
  return { access_token: access, token_type: 'bearer', expires_in: 3600, expires_at: now + 3600, refresh_token: refresh, user: userJson(u) };
}

const err = (res, status, code, msg) => send(res, status, { code: status, error_code: code, msg, message: msg });
function send(res, status, body, headers = {}) {
  res.writeHead(status, { 'content-type': 'application/json', ...cors, ...headers });
  res.end(body === undefined ? '' : JSON.stringify(body));
}
const cors = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': '*',
  'access-control-allow-methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS',
  'access-control-expose-headers': '*',
};
const readBody = (req) => new Promise((r) => { const c = []; req.on('data', (d) => c.push(d)); req.on('end', () => r(Buffer.concat(c))); });
const authUser = (req) => {
  const t = (req.headers.authorization ?? '').replace(/^Bearer /i, '');
  const p = verify(t);
  return p?.sub ? p : null;
};

async function authRoute(req, res, url, bodyBuf) {
  const route = url.pathname.replace('/auth/v1', '');
  const body = bodyBuf.length ? JSON.parse(bodyBuf.toString() || '{}') : {};

  if (route === '/signup' && req.method === 'POST') {
    const email = String(body.email ?? '').trim().toLowerCase();
    if (!email || !body.password) return err(res, 422, 'validation_failed', 'Email et mot de passe requis.');
    if (String(body.password).length < 6) return err(res, 422, 'weak_password', 'Password should be at least 6 characters.');
    if (getUser('email = :\'e\'', { e: email })) return err(res, 422, 'user_already_exists', 'User already registered');
    const meta = JSON.stringify(body.data ?? {});
    sql(`insert into auth.users (email, encrypted_password, email_confirmed_at, raw_user_meta_data) values (:'e', crypt(:'p', gen_salt('bf')), now(), :'m'::jsonb);`, { e: email, p: body.password, m: meta });
    return send(res, 200, session(getUser('email = :\'e\'', { e: email })));
  }
  if (route === '/token' && req.method === 'POST') {
    const grant = url.searchParams.get('grant_type');
    if (grant === 'password') {
      const email = String(body.email ?? '').trim().toLowerCase();
      const u = getUser(`email = :'e' and encrypted_password = crypt(:'p', encrypted_password)`, { e: email, p: body.password ?? '' });
      if (!u) return err(res, 400, 'invalid_credentials', 'Invalid login credentials');
      return send(res, 200, session(u));
    }
    if (grant === 'refresh_token') {
      const uid = sql(`delete from auth.refresh_tokens where token = :'t' returning user_id;`, { t: body.refresh_token ?? '' });
      if (!uid) return err(res, 400, 'refresh_token_not_found', 'Invalid Refresh Token: Refresh Token Not Found');
      return send(res, 200, session(getUser('id = :\'i\'', { i: uid })));
    }
    return err(res, 400, 'bad_grant', 'unsupported grant_type');
  }
  if (route === '/user') {
    const p = authUser(req);
    if (!p) return err(res, 401, 'bad_jwt', 'invalid JWT');
    if (req.method === 'GET') return send(res, 200, userJson(getUser('id = :\'i\'', { i: p.sub })));
    if (req.method === 'PUT') {
      if (body.password) sql(`update auth.users set encrypted_password = crypt(:'p', gen_salt('bf')), updated_at = now() where id = :'i';`, { p: body.password, i: p.sub });
      if (body.data) sql(`update auth.users set raw_user_meta_data = raw_user_meta_data || :'m'::jsonb where id = :'i';`, { m: JSON.stringify(body.data), i: p.sub });
      return send(res, 200, userJson(getUser('id = :\'i\'', { i: p.sub })));
    }
  }
  if (route === '/logout') return send(res, 204);
  if (route === '/recover' || route === '/resend') return send(res, 200, {});
  if (route === '/verify' || route === '/otp') {
    // Local dev: any account accepts OTP 123456 (recovery / signup / email).
    const email = String(body.email ?? '').trim().toLowerCase();
    if (body.token !== OTP) return err(res, 403, 'otp_expired', 'Token has expired or is invalid');
    const u = getUser('email = :\'e\'', { e: email });
    if (!u) return err(res, 403, 'otp_expired', 'Token has expired or is invalid');
    sql(`update auth.users set email_confirmed_at = coalesce(email_confirmed_at, now()) where id = :'i';`, { i: u.id });
    return send(res, 200, session(getUser('id = :\'i\'', { i: u.id })));
  }
  return err(res, 404, 'not_found', `Unhandled auth route ${req.method} ${route}`);
}

async function restRoute(req, res, url, bodyBuf) {
  const headers = { ...req.headers, host: '127.0.0.1:3001' };
  delete headers['content-length'];
  const t = (headers.authorization ?? '').replace(/^Bearer /i, '');
  // supabase-js sends the anon key as Bearer when logged out: PostgREST accepts it (role=anon).
  if (!t) delete headers.authorization;
  const upstream = await fetch(REST + url.pathname.replace('/rest/v1', '') + url.search, {
    method: req.method, headers, body: ['GET', 'HEAD'].includes(req.method) ? undefined : bodyBuf,
  });
  const out = Buffer.from(await upstream.arrayBuffer());
  const h = Object.fromEntries(upstream.headers); delete h['content-encoding']; delete h['content-length']; delete h['transfer-encoding'];
  res.writeHead(upstream.status, { ...h, ...cors });
  res.end(out);
}

// Storage: files on disk; access rule mirrors the bucket policies (public buckets readable by all,
// private-docs only by the owning folder or an admin; writes only into your own folder).
async function storageRoute(req, res, url, bodyBuf) {
  const m = url.pathname.match(/^\/storage\/v1\/object\/(?:(public|authenticated|sign)\/)?([^/]+)\/(.+)$/);
  if (!m) return err(res, 404, 'not_found', 'storage route');
  const [, mode, bucket, rawName] = m;
  const name = decodeURIComponent(rawName);
  const file = path.join(STORE, bucket, name);
  if (!file.startsWith(STORE)) return err(res, 400, 'bad_path', 'bad path');
  const user = authUser(req);
  const isPublic = bucket !== 'private-docs';
  if (req.method === 'GET' || req.method === 'HEAD') {
    if (!isPublic && mode !== 'sign') {
      const isAdmin = user && sql(`select is_admin from profiles where id = :'i';`, { i: user.sub }) === 't';
      if (!user || (name.split('/')[0] !== user.sub && !isAdmin)) return err(res, 403, 'forbidden', 'not allowed');
    }
    if (!fs.existsSync(file)) return err(res, 404, 'not_found', 'Object not found');
    res.writeHead(200, { 'content-type': 'application/octet-stream', ...cors });
    return res.end(fs.readFileSync(file));
  }
  if (!user) return err(res, 401, 'bad_jwt', 'invalid JWT');
  if (name.split('/')[0] !== user.sub) return err(res, 403, 'forbidden', 'new row violates row-level security policy');
  if (req.method === 'DELETE') { fs.rmSync(file, { force: true }); return send(res, 200, { message: 'deleted' }); }
  fs.mkdirSync(path.dirname(file), { recursive: true });
  // Multipart or raw: store the payload (strip the multipart envelope if present).
  let data = bodyBuf;
  const ct = req.headers['content-type'] ?? '';
  const bm = ct.match(/boundary=(.+)$/);
  if (bm) {
    const s = bodyBuf.toString('latin1'); const start = s.indexOf('\r\n\r\n') + 4; const end = s.lastIndexOf(`\r\n--${bm[1]}`);
    data = bodyBuf.subarray(start, end);
  }
  fs.writeFileSync(file, data);
  return send(res, 200, { Key: `${bucket}/${name}`, Id: crypto.randomUUID() });
}

http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') { res.writeHead(204, cors); return res.end(); }
  const url = new URL(req.url, `http://localhost:${PORT}`);
  try {
    const bodyBuf = await readBody(req);
    if (url.pathname.startsWith('/auth/v1')) return await authRoute(req, res, url, bodyBuf);
    if (url.pathname.startsWith('/rest/v1')) return await restRoute(req, res, url, bodyBuf);
    if (url.pathname.startsWith('/storage/v1')) return await storageRoute(req, res, url, bodyBuf);
    if (url.pathname === '/health') return send(res, 200, { ok: true });
    return err(res, 404, 'not_found', 'unknown route');
  } catch (e) {
    console.error(req.method, req.url, String(e.stderr ?? e));
    return err(res, 500, 'unexpected_failure', String(e.message ?? e).slice(0, 300));
  }
}).listen(PORT, () => console.log(`CREW local gateway on :${PORT}`));
