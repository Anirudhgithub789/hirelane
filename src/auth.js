import bcrypt from 'bcryptjs';
import { one, q, token, uniqueCompanySlug } from './db.js';

const COOKIE = 'hl_sid';
const secure = () => !!(process.env.RENDER || process.env.NODE_ENV === 'production');

function parseCookies(header = '') {
  return Object.fromEntries(header.split(';').map(p => p.trim().split('=')).filter(p => p[0]).map(([k, ...v]) => [k, decodeURIComponent(v.join('='))]));
}

export async function loadUser(req, res, next) {
  try {
    const sid = parseCookies(req.headers.cookie)[COOKIE];
    if (sid) {
      const row = await one(`SELECT u.id, u.email, u.name, c.id AS company_id FROM sessions s JOIN users u ON u.id=s.user_id
        LEFT JOIN companies c ON c.owner_id=u.id WHERE s.id=$1`, [sid]);
      if (row) {
        req.user = row;
        req.company = await one('SELECT * FROM companies WHERE id=$1', [row.company_id]);
      }
    }
    next();
  } catch (e) { next(e); }
}

export function requireUser(req, res, next) {
  if (req.user && req.company) return next();
  if (req.path.startsWith('/api/')) return res.status(401).json({ error: 'Please log in again.' });
  res.redirect(`/login?next=${encodeURIComponent(req.originalUrl)}`);
}

async function startSession(res, userId) {
  const sid = token(24);
  await q('INSERT INTO sessions (id, user_id) VALUES ($1,$2)', [sid, userId]);
  res.setHeader('Set-Cookie', `${COOKIE}=${sid}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${60 * 60 * 24 * 30}${secure() ? '; Secure' : ''}`);
}

export async function login(res, email, password) {
  const u = await one('SELECT * FROM users WHERE email=$1', [String(email || '').trim().toLowerCase()]);
  if (!u || !(await bcrypt.compare(String(password || ''), u.password_hash))) return 'Wrong email or password.';
  await startSession(res, u.id);
  return null;
}

export async function signup(res, { name, email, password, company }) {
  email = String(email || '').trim().toLowerCase();
  name = String(name || '').trim(); company = String(company || '').trim();
  if (!name || !company) return 'Please fill in your name and company.';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return 'Please enter a valid email.';
  if (String(password || '').length < 8) return 'Password must be at least 8 characters.';
  if (await one('SELECT id FROM users WHERE email=$1', [email])) return 'An account with this email already exists. Log in instead.';
  const u = await one('INSERT INTO users (email, name, password_hash) VALUES ($1,$2,$3) RETURNING id', [email, name.slice(0, 100), await bcrypt.hash(password, 10)]);
  await q('INSERT INTO companies (owner_id, name, slug, mcp_token) VALUES ($1,$2,$3,$4)', [u.id, company.slice(0, 100), await uniqueCompanySlug(company), token()]);
  await startSession(res, u.id);
  return null;
}

export async function logout(req, res) {
  const sid = parseCookies(req.headers.cookie)[COOKIE];
  if (sid) await q('DELETE FROM sessions WHERE id=$1', [sid]);
  res.setHeader('Set-Cookie', `${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`);
}
