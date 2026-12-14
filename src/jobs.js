// Shared job + application logic, used by both the MCP tools (Claude) and the web dashboard (people).
// Note: there is no AI here. Scores come either from Claude (via MCP) or from simple knockout rules.
import { q, one, uniqueJobSlug, logActivity } from './db.js';

export const JOB_STATUSES = ['draft', 'open', 'closed'];
export const APP_STATUSES = ['new', 'shortlisted', 'interview', 'offer', 'hired', 'rejected'];
export const QUESTION_TYPES = ['short_text', 'long_text', 'yes_no', 'number', 'single_choice', 'url'];

export function baseUrl() {
  return (process.env.PUBLIC_URL || process.env.RENDER_EXTERNAL_URL || `http://localhost:${process.env.PORT || 3000}`).replace(/\/$/, '');
}

export const jobUrls = (company, job) => ({
  public_url: `${baseUrl()}/c/${company.slug}/${job.slug}`,
  edit_url: `${baseUrl()}/app/jobs/${job.id}`,
  applicants_url: `${baseUrl()}/app/jobs/${job.id}/applicants`,
});

// Normalise screening questions coming from Claude or the editor.
export function cleanQuestions(input) {
  if (!Array.isArray(input)) return [];
  return input.slice(0, 15).map((raw, i) => {
    const type = QUESTION_TYPES.includes(raw?.type) ? raw.type : 'short_text';
    const qn = {
      id: String(raw?.id || `q${i + 1}`).replace(/[^\w-]/g, '').slice(0, 20) || `q${i + 1}`,
      label: String(raw?.label || '').trim().slice(0, 300),
      type,
      required: raw?.required !== false,
      options: type === 'single_choice' ? (Array.isArray(raw?.options) ? raw.options.map(String).map(s => s.trim()).filter(Boolean).slice(0, 10) : []) : [],
      knockout: null,
    };
    // A knockout answer means: applicants who don't give this answer are flagged as not meeting a must-have.
    const k = raw?.knockout ?? raw?.required_answer;
    if (k !== undefined && k !== null && k !== '') {
      if (type === 'yes_no') qn.knockout = /^(yes|true|y)$/i.test(String(k)) ? 'yes' : 'no';
      else if (type === 'single_choice' && qn.options.includes(String(k))) qn.knockout = String(k);
      else if (type === 'number' && !isNaN(Number(k))) qn.knockout = Number(k); // minimum value
    }
    return qn;
  }).filter(x => x.label);
}

// Ensure question ids are unique.
function dedupeIds(questions) {
  const seen = new Set();
  return questions.map((qn, i) => {
    let id = qn.id;
    while (seen.has(id)) id = `${qn.id}_${i}`;
    seen.add(id);
    return { ...qn, id };
  });
}

const JOB_FIELDS = ['title', 'team', 'location', 'employment_type', 'salary_range', 'description_md', 'status'];

export async function createJob(company, data, actor) {
  const title = String(data.title || '').trim().slice(0, 140);
  if (!title) throw new Error('A job needs a title.');
  const status = JOB_STATUSES.includes(data.status) ? data.status : 'draft';
  const slug = await uniqueJobSlug(company.id, title);
  const questions = dedupeIds(cleanQuestions(data.questions));
  const job = await one(`INSERT INTO jobs (company_id, slug, title, team, location, employment_type, salary_range, description_md, questions, status, created_by, last_edited_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb,$10,$11,$11) RETURNING *`,
    [company.id, slug, title, str(data.team), str(data.location), str(data.employment_type) || 'Full-time',
     str(data.salary_range), String(data.description_md || ''), JSON.stringify(questions), status, actor]);
  await logActivity(company.id, job.id, actor, `created the job "${title}"${status === 'open' ? ' and published it' : ' as a draft'}`);
  return job;
}

export async function updateJob(company, jobId, data, actor) {
  const job = await getJob(company, jobId);
  if (!job) throw new Error(`No job with id ${jobId} in ${company.name}.`);
  const next = { ...job };
  for (const f of JOB_FIELDS) if (data[f] !== undefined && data[f] !== null) next[f] = f === 'description_md' ? String(data[f]) : str(data[f]);
  if (!next.title) throw new Error('A job needs a title.');
  if (!JOB_STATUSES.includes(next.status)) next.status = job.status;
  if (data.questions !== undefined) next.questions = dedupeIds(cleanQuestions(data.questions));
  if (next.title !== job.title && job.status === 'draft') next.slug = await uniqueJobSlug(company.id, next.title, job.id);
  const saved = await one(`UPDATE jobs SET slug=$2, title=$3, team=$4, location=$5, employment_type=$6, salary_range=$7, description_md=$8,
      questions=$9::jsonb, status=$10, last_edited_by=$11, updated_at=now() WHERE id=$1 RETURNING *`,
    [job.id, next.slug, next.title, next.team, next.location, next.employment_type, next.salary_range, next.description_md,
     JSON.stringify(next.questions), next.status, actor]);
  const changed = Object.keys(data).filter(k => data[k] !== undefined && (k === 'questions' || JOB_FIELDS.includes(k)));
  const statusMsg = job.status !== saved.status ? (saved.status === 'open' ? 'published' : saved.status === 'closed' ? 'closed' : 'unpublished') : null;
  await logActivity(company.id, job.id, actor, statusMsg ? `${statusMsg} "${saved.title}"` : `edited ${changed.join(', ') || 'the job'} on "${saved.title}"`);
  return saved;
}

export const getJob = (company, jobId) =>
  one('SELECT * FROM jobs WHERE company_id=$1 AND id=$2', [company.id, Number(jobId) || 0]);

export const listJobs = (company) => q(`SELECT j.*,
    (SELECT count(*)::int FROM applications a WHERE a.job_id=j.id) AS applicant_count,
    (SELECT count(*)::int FROM applications a WHERE a.job_id=j.id AND a.status='new') AS new_count
  FROM jobs j WHERE company_id=$1 ORDER BY (status='open') DESC, updated_at DESC`, [company.id]);

export async function deleteJob(company, jobId, actor) {
  const job = await getJob(company, jobId);
  if (!job) throw new Error('Job not found.');
  await q('DELETE FROM jobs WHERE id=$1', [job.id]);
  await logActivity(company.id, null, actor, `deleted the job "${job.title}"`);
}

// ---------- Applications ----------

export function evaluateKnockouts(questions, answers) {
  const byId = Object.fromEntries((answers || []).map(a => [a.id, a.answer]));
  const failed = [];
  for (const qn of questions) {
    if (qn.knockout === null || qn.knockout === undefined) continue;
    const a = byId[qn.id];
    if (qn.type === 'number') { if (!(Number(a) >= Number(qn.knockout))) failed.push(qn.label); }
    else if (String(a ?? '').toLowerCase() !== String(qn.knockout).toLowerCase()) failed.push(qn.label);
  }
  return failed;
}

export async function createApplication(company, job, body) {
  const name = str(body.name), email = str(body.email).toLowerCase();
  const errors = [];
  if (!name) errors.push('Please enter your name.');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.push('Please enter a valid email.');
  const answers = job.questions.map(qn => {
    let a = body[`q_${qn.id}`];
    a = Array.isArray(a) ? a[0] : a;
    a = String(a ?? '').trim().slice(0, 5000);
    if (qn.required && !a) errors.push(`Please answer: ${qn.label}`);
    if (qn.type === 'single_choice' && a && !qn.options.includes(a)) errors.push(`Please choose an option for: ${qn.label}`);
    return { id: qn.id, label: qn.label, answer: a };
  });
  if (errors.length) return { errors };
  const failed = evaluateKnockouts(job.questions, answers);
  const app = await one(`INSERT INTO applications (job_id, name, email, phone, links, cover_note, answers, knockout_passed, score_reason)
    VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb,$8,$9) RETURNING *`,
    [job.id, name.slice(0, 120), email.slice(0, 200), str(body.phone).slice(0, 40), str(body.links).slice(0, 500),
     String(body.cover_note || '').trim().slice(0, 5000), JSON.stringify(answers), failed.length === 0,
     failed.length ? `Missed must-have: ${failed.join('; ')}` : '']);
  await logActivity(company.id, job.id, 'candidate', `${app.name} applied to "${job.title}"`);
  return { app };
}

export const listApplications = (company, jobId, status) => q(`SELECT a.*, j.title AS job_title FROM applications a
    JOIN jobs j ON j.id=a.job_id WHERE j.company_id=$1 AND ($2::int IS NULL OR a.job_id=$2) AND ($3::text IS NULL OR a.status=$3)
    ORDER BY a.knockout_passed DESC, a.score DESC NULLS LAST, a.created_at DESC`,
  [company.id, jobId ? Number(jobId) : null, status || null]);

export const getApplication = (company, appId) => one(`SELECT a.*, j.title AS job_title, j.id AS job_id FROM applications a
    JOIN jobs j ON j.id=a.job_id WHERE j.company_id=$1 AND a.id=$2`, [company.id, Number(appId) || 0]);

export async function updateApplication(company, appId, data, actor) {
  const app = await getApplication(company, appId);
  if (!app) throw new Error(`No application with id ${appId}.`);
  const status = data.status !== undefined ? (APP_STATUSES.includes(data.status) ? data.status : null) : app.status;
  if (!status) throw new Error(`Status must be one of: ${APP_STATUSES.join(', ')}`);
  let score = app.score, reason = app.score_reason, scoredBy = app.scored_by;
  if (data.score !== undefined && data.score !== null && data.score !== '') {
    score = Math.max(0, Math.min(100, Math.round(Number(data.score))));
    if (Number.isNaN(score)) throw new Error('Score must be a number 0-100.');
    scoredBy = actor;
    if (data.score_reason !== undefined) reason = String(data.score_reason).slice(0, 2000);
  }
  let notes = app.notes;
  if (data.notes !== undefined) notes = String(data.notes).slice(0, 5000);
  if (data.append_note) notes = (notes ? notes + '\n' : '') + `[${actor}] ${String(data.append_note).slice(0, 2000)}`;
  const saved = await one(`UPDATE applications SET status=$2, score=$3, score_reason=$4, scored_by=$5, notes=$6, updated_at=now()
    WHERE id=$1 RETURNING *`, [app.id, status, score, reason, scoredBy, notes]);
  const bits = [];
  if (status !== app.status) bits.push(`moved ${app.name} to ${status}`);
  if (score !== app.score) bits.push(`scored ${app.name} ${score}/100`);
  if (bits.length) await logActivity(company.id, app.job_id, actor, `${bits.join(' and ')} for "${app.job_title}"`);
  return { ...saved, job_title: app.job_title };
}

export const recentActivity = (company, limit = 12) =>
  q('SELECT * FROM activity WHERE company_id=$1 ORDER BY created_at DESC LIMIT $2', [company.id, limit]);

function str(v) { return v === undefined || v === null ? '' : String(v).trim(); }
