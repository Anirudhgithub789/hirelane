import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { initDb, one, q, token } from './db.js';
import { loadUser, requireUser, login, signup, logout } from './auth.js';
import { mcpHandler } from './mcp.js';
import * as J from './jobs.js';
import * as V from './views.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
app.set('trust proxy', 1);
app.disable('x-powered-by');

const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

// ---- MCP endpoint (for the customer's Claude) ----
const mcpJson = express.json({ limit: '2mb' });
app.all('/mcp/:token', mcpJson, wrap(mcpHandler));
app.all('/mcp', mcpJson, wrap(mcpHandler));

app.get('/static/markdown.js', (req, res) => res.type('application/javascript').sendFile(path.join(__dirname, 'markdown.js')));
app.use('/static', express.static(path.join(__dirname, '..', 'public'), { maxAge: '1h' }));
app.use(express.urlencoded({ extended: false, limit: '200kb' }));
app.use(express.json({ limit: '1mb' }));
app.use(wrap(loadUser));

app.get('/healthz', (req, res) => res.json({ ok: true }));

// ---- Marketing + auth ----
app.get('/', (req, res) => res.send(V.landing(req.user)));
app.get('/login', (req, res) => res.send(V.authPage({ mode: 'login', next: req.query.next })));
app.get('/signup', (req, res) => res.send(V.authPage({ mode: 'signup' })));
const safeNext = (n) => (typeof n === 'string' && n.startsWith('/app') ? n : '/app');
app.post('/login', wrap(async (req, res) => {
  const err = await login(res, req.body.email, req.body.password);
  if (err) return res.status(400).send(V.authPage({ mode: 'login', error: err, values: req.body, next: req.query.next }));
  res.redirect(safeNext(req.query.next));
}));
app.post('/signup', wrap(async (req, res) => {
  const err = await signup(res, req.body);
  if (err) return res.status(400).send(V.authPage({ mode: 'signup', error: err, values: req.body }));
  res.redirect('/app/connect');
}));
app.post('/logout', wrap(async (req, res) => { await logout(req, res); res.redirect('/'); }));

// ---- Employer app ----
const appRouter = express.Router();
appRouter.use(requireUser);

appRouter.get('/', wrap(async (req, res) => {
  res.send(V.dashboard(req, await J.listJobs(req.company), await J.recentActivity(req.company)));
}));
appRouter.post('/jobs', wrap(async (req, res) => {
  const job = await J.createJob(req.company, { title: 'Untitled role', description_md: '## About the role\n\n\n## What you will do\n\n- \n\n## What we look for\n\n- ' }, 'web');
  res.redirect(`/app/jobs/${job.id}`);
}));
appRouter.get('/jobs/:id', wrap(async (req, res) => {
  const job = await J.getJob(req.company, req.params.id);
  if (!job) return res.status(404).send(V.notFound('Job not found'));
  const [{ n }] = await q('SELECT count(*)::int AS n FROM applications WHERE job_id=$1', [job.id]);
  res.send(V.jobEditor(req, job, n));
}));
appRouter.get('/jobs/:id/applicants', wrap(async (req, res) => {
  const job = await J.getJob(req.company, req.params.id);
  if (!job) return res.status(404).send(V.notFound('Job not found'));
  res.send(V.applicantsBoard(req, job, await J.listApplications(req.company, job.id), await J.listJobs(req.company)));
}));
appRouter.get('/applicants', wrap(async (req, res) => {
  if (req.query.job) return res.redirect(`/app/jobs/${Number(req.query.job)}/applicants`);
  res.send(V.applicantsBoard(req, null, await J.listApplications(req.company), await J.listJobs(req.company)));
}));
appRouter.get('/applications/:id', wrap(async (req, res) => {
  const a = await J.getApplication(req.company, req.params.id);
  if (!a) return res.status(404).send(V.notFound('Application not found'));
  res.send(V.applicationDetail(req, a, await J.getJob(req.company, a.job_id)));
}));
appRouter.post('/applications/:id', wrap(async (req, res) => {
  const a = await J.updateApplication(req.company, req.params.id, {
    status: req.body.status, score: req.body.score, score_reason: req.body.score_reason, notes: req.body.notes }, 'you');
  res.redirect(`/app/applications/${a.id}`);
}));
appRouter.get('/connect', (req, res) => res.send(V.connectPage(req)));
appRouter.post('/connect/rotate', wrap(async (req, res) => {
  await q('UPDATE companies SET mcp_token=$2 WHERE id=$1', [req.company.id, token()]);
  res.redirect('/app/connect');
}));
appRouter.get('/settings', (req, res) => res.send(V.settingsPage(req, req.query.saved)));
appRouter.post('/settings', wrap(async (req, res) => {
  const b = req.body;
  await q('UPDATE companies SET name=$2, tagline=$3, about=$4, website=$5, brand_color=$6 WHERE id=$1',
    [req.company.id, String(b.name || req.company.name).slice(0, 100), String(b.tagline || '').slice(0, 200), String(b.about || '').slice(0, 2000),
     String(b.website || '').slice(0, 200), /^#[0-9a-f]{6}$/i.test(b.brand_color) ? b.brand_color : req.company.brand_color]);
  res.redirect('/app/settings?saved=1');
}));
app.use('/app', appRouter);

// JSON API used by the job editor.
app.put('/api/jobs/:id', requireUser, wrap(async (req, res) => {
  try { res.json(await J.updateJob(req.company, req.params.id, req.body, 'you')); }
  catch (e) { res.status(400).json({ error: e.message }); }
}));
app.delete('/api/jobs/:id', requireUser, wrap(async (req, res) => {
  await J.deleteJob(req.company, req.params.id, 'you'); res.json({ ok: true });
}));

// ---- Public careers pages ----
async function loadPublic(req) {
  const c = await one('SELECT * FROM companies WHERE slug=$1', [req.params.company]);
  if (!c) return {};
  const job = req.params.job ? await one('SELECT * FROM jobs WHERE company_id=$1 AND slug=$2', [c.id, req.params.job]) : null;
  return { c, job };
}
const canPreview = (req, c) => req.user && req.company && req.company.id === c.id;

app.get('/c/:company', wrap(async (req, res) => {
  const { c } = await loadPublic(req);
  if (!c) return res.status(404).send(V.notFound('Company not found'));
  res.send(V.careersPage(c, await q(`SELECT * FROM jobs WHERE company_id=$1 AND status='open' ORDER BY updated_at DESC`, [c.id])));
}));
app.get('/c/:company/:job', wrap(async (req, res) => {
  const { c, job } = await loadPublic(req);
  if (!c || !job || (job.status === 'draft' && !canPreview(req, c))) return res.status(404).send(V.notFound('This job is not available'));
  if (job.status === 'open' && !canPreview(req, c)) await q('UPDATE jobs SET views=views+1 WHERE id=$1', [job.id]);
  res.send(V.jobPublic(c, job, { preview: job.status === 'draft' }));
}));
app.post('/c/:company/:job/apply', wrap(async (req, res) => {
  const { c, job } = await loadPublic(req);
  if (!c || !job || job.status !== 'open') return res.status(404).send(V.notFound('This job is not accepting applications'));
  const { errors, app: created } = await J.createApplication(c, job, req.body);
  if (errors) return res.status(400).send(V.jobPublic(c, job, { errors, values: req.body }));
  res.redirect(303, `/c/${c.slug}/${job.slug}/thanks`);
}));
app.get('/c/:company/:job/thanks', wrap(async (req, res) => {
  const { c, job } = await loadPublic(req);
  if (!c || !job) return res.redirect('/');
  res.send(V.thanksPage(c, job));
}));

app.use((req, res) => res.status(404).send(V.notFound()));
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).send(V.notFound('Something went wrong. Please try again.'));
});

const port = Number(process.env.PORT) || 3000;
await initDb();
app.listen(port, () => console.log(`Hirelane running on ${J.baseUrl()}`));
