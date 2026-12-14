// Database layer. Uses real Postgres when DATABASE_URL is set (production on Render),
// and an in-process Postgres (PGlite) for local development.
import crypto from 'node:crypto';

let client;

export async function initDb() {
  if (process.env.DATABASE_URL) {
    const pg = (await import('pg')).default;
    const pool = new pg.Pool({
      connectionString: process.env.DATABASE_URL,
      // Render's internal hostnames (e.g. dpg-abc123-a) have no dots and don't need SSL; external ones do.
      ssl: process.env.DATABASE_SSL === 'false' || !new URL(process.env.DATABASE_URL).hostname.includes('.')
        ? false : { rejectUnauthorized: false },
      max: 5,
    });
    client = { query: (text, params) => pool.query(text, params) };
  } else {
    const { PGlite } = await import('@electric-sql/pglite');
    const dir = process.env.PGLITE_DIR || './.data/pglite';
    (await import('node:fs')).mkdirSync(dir, { recursive: true });
    const db = new PGlite(dir);
    client = { query: (text, params) => db.query(text, params) };
    console.log('Using local PGlite database in ./.data/pglite');
  }
  await migrate();
  await seedDemo();
}

export const q = async (text, params = []) => (await client.query(text, params)).rows;
export const one = async (text, params = []) => (await q(text, params))[0] || null;

async function migrate() {
  const statements = [
    `CREATE TABLE IF NOT EXISTS users (
      id SERIAL PRIMARY KEY,
      email TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      created_at TIMESTAMPTZ DEFAULT now())`,
    `CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY,
      user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at TIMESTAMPTZ DEFAULT now())`,
    `CREATE TABLE IF NOT EXISTS companies (
      id SERIAL PRIMARY KEY,
      owner_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      slug TEXT UNIQUE NOT NULL,
      tagline TEXT DEFAULT '',
      about TEXT DEFAULT '',
      website TEXT DEFAULT '',
      brand_color TEXT DEFAULT '#4f46e5',
      mcp_token TEXT UNIQUE NOT NULL,
      created_at TIMESTAMPTZ DEFAULT now())`,
    `CREATE TABLE IF NOT EXISTS jobs (
      id SERIAL PRIMARY KEY,
      company_id INT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
      slug TEXT NOT NULL,
      title TEXT NOT NULL,
      team TEXT DEFAULT '',
      location TEXT DEFAULT '',
      employment_type TEXT DEFAULT 'Full-time',
      salary_range TEXT DEFAULT '',
      description_md TEXT DEFAULT '',
      questions JSONB DEFAULT '[]'::jsonb,
      status TEXT NOT NULL DEFAULT 'draft',
      created_by TEXT NOT NULL DEFAULT 'web',
      last_edited_by TEXT NOT NULL DEFAULT 'web',
      views INT NOT NULL DEFAULT 0,
      created_at TIMESTAMPTZ DEFAULT now(),
      updated_at TIMESTAMPTZ DEFAULT now(),
      UNIQUE (company_id, slug))`,
    `CREATE TABLE IF NOT EXISTS applications (
      id SERIAL PRIMARY KEY,
      job_id INT NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      email TEXT NOT NULL,
      phone TEXT DEFAULT '',
      links TEXT DEFAULT '',
      cover_note TEXT DEFAULT '',
      answers JSONB DEFAULT '[]'::jsonb,
      knockout_passed BOOLEAN DEFAULT true,
      status TEXT NOT NULL DEFAULT 'new',
      score INT,
      score_reason TEXT DEFAULT '',
      scored_by TEXT DEFAULT '',
      notes TEXT DEFAULT '',
      created_at TIMESTAMPTZ DEFAULT now(),
      updated_at TIMESTAMPTZ DEFAULT now())`,
    `CREATE TABLE IF NOT EXISTS activity (
      id SERIAL PRIMARY KEY,
      company_id INT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
      job_id INT REFERENCES jobs(id) ON DELETE CASCADE,
      actor TEXT NOT NULL,
      message TEXT NOT NULL,
      created_at TIMESTAMPTZ DEFAULT now())`,
  ];
  for (const s of statements) await client.query(s);
}

export const token = (bytes = 18) => crypto.randomBytes(bytes).toString('base64url');

export function slugify(s) {
  return (String(s || '').toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '')
    .trim().replace(/[\s_-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60)) || 'job';
}

export async function uniqueJobSlug(companyId, title, exceptId = null) {
  const base = slugify(title);
  let slug = base, n = 2;
  while (await one('SELECT id FROM jobs WHERE company_id=$1 AND slug=$2 AND ($3::int IS NULL OR id<>$3)', [companyId, slug, exceptId])) {
    slug = `${base}-${n++}`;
  }
  return slug;
}

export async function uniqueCompanySlug(name) {
  const base = slugify(name);
  let slug = base, n = 2;
  while (await one('SELECT id FROM companies WHERE slug=$1', [slug])) slug = `${base}-${n++}`;
  return slug;
}

export async function logActivity(companyId, jobId, actor, message) {
  await q('INSERT INTO activity (company_id, job_id, actor, message) VALUES ($1,$2,$3,$4)', [companyId, jobId, actor, message]);
}

// A demo account so reviewers can log in straight away.
async function seedDemo() {
  const email = (process.env.DEMO_EMAIL || 'demo@hirelane.app').toLowerCase();
  if (await one('SELECT id FROM users WHERE email=$1', [email])) return;
  const bcrypt = (await import('bcryptjs')).default;
  const user = await one('INSERT INTO users (email, name, password_hash) VALUES ($1,$2,$3) RETURNING id',
    [email, 'Demo Recruiter', await bcrypt.hash(process.env.DEMO_PASSWORD || 'hirelane-demo', 10)]);
  await one(`INSERT INTO companies (owner_id, name, slug, tagline, about, website, brand_color, mcp_token)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`,
    [user.id, 'Acme Robotics', 'acme-robotics', 'Robots that sort parcels for small warehouses',
     'Acme Robotics builds affordable sorting robots for small and mid-sized warehouses. We are a team of 24 in Bengaluru and Singapore.',
     'https://example.com', '#4f46e5', process.env.DEMO_MCP_TOKEN || token()]);
  console.log(`Seeded demo account ${email}`);
}
