import { esc, renderMarkdown } from './markdown.js';
import { baseUrl, APP_STATUSES } from './jobs.js';

const json = (v) => JSON.stringify(v).replace(/</g, '\\u003c');

export function ago(d) {
  const s = Math.max(1, Math.round((Date.now() - new Date(d).getTime()) / 1000));
  if (s < 60) return 'just now';
  const m = Math.round(s / 60); if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60); if (h < 24) return `${h} h ago`;
  const dd = Math.round(h / 24); return dd < 30 ? `${dd} d ago` : new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

const LOGO = `<svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><rect width="24" height="24" rx="6" fill="currentColor"/><path d="M7 6v12M17 6v12M7 12h10" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/></svg>`;

export function page({ title, body, head = '', bodyClass = '' }) {
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title><link rel="stylesheet" href="/static/app.css">
<link rel="icon" href="data:image/svg+xml,${encodeURIComponent(LOGO.replace('currentColor', '#4f46e5'))}">${head}</head>
<body class="${bodyClass}">${body}</body></html>`;
}

export function appShell(req, { title, active, body, head }) {
  const c = req.company;
  const link = (href, label, key) => `<a href="${href}" class="${active === key ? 'active' : ''}">${label}</a>`;
  return page({ title: `${title} · Hirelane`, head, body: `
<header class="topbar"><div class="wrap topbar-in">
  <a class="brand" href="/app">${LOGO}<span>Hirelane</span></a>
  <nav>${link('/app', 'Jobs', 'jobs')}${link('/app/applicants', 'Applicants', 'applicants')}${link('/app/connect', 'Connect Claude', 'connect')}${link('/app/settings', 'Company', 'settings')}</nav>
  <div class="topbar-right"><a class="muted small" href="/c/${esc(c.slug)}" target="_blank">Careers page ↗</a>
  <form method="post" action="/logout"><button class="linkbtn small">Log out</button></form></div>
</div></header>
<main class="wrap">${body}</main>` });
}

const statusPill = (s) => `<span class="pill pill-${esc(s)}">${s === 'open' ? 'Live' : esc(s[0].toUpperCase() + s.slice(1))}</span>`;
const byBadge = (who) => who === 'claude' ? `<span class="by by-claude">✦ Claude</span>` : who === 'candidate' ? `<span class="by by-cand">Candidate</span>` : `<span class="by by-you">You</span>`;

// ---------------- Marketing + auth ----------------

export function landing(user) {
  return page({ title: 'Hirelane: job posts written by your Claude, run by us', bodyClass: 'landing', body: `
<header class="topbar plain"><div class="wrap topbar-in"><a class="brand" href="/">${LOGO}<span>Hirelane</span></a>
<div class="topbar-right">${user ? '<a class="btn" href="/app">Open dashboard</a>' : '<a href="/login">Log in</a><a class="btn" href="/signup">Start free</a>'}</div></div></header>
<section class="hero wrap">
  <p class="eyebrow">Hiring for small teams · works with your Claude</p>
  <h1>Tell Claude who you need.<br>Hirelane runs the hiring.</h1>
  <p class="lede">Claude writes the job post and screening questions. Hirelane puts it live on your careers page, collects applications around the clock and gives your team one board to review, edit and decide on. No AI keys or AI bill on our side: your own Claude plan does the thinking.</p>
  <div class="cta"><a class="btn btn-lg" href="${user ? '/app' : '/signup'}">${user ? 'Open dashboard' : 'Create your careers page'}</a><a class="btn btn-ghost btn-lg" href="/c/acme-robotics">See a live example</a></div>
</section>
<section class="wrap steps">
  <div class="step"><span class="num">1</span><h3>Ask Claude</h3><p>“We need a senior backend engineer in Bengaluru, ₹35–45 LPA. Post it on Hirelane.”</p></div>
  <div class="step"><span class="num">2</span><h3>Edit in Hirelane</h3><p>The post appears as a draft. Change a line, tweak a screening question, then publish.</p></div>
  <div class="step"><span class="num">3</span><h3>Collect applicants</h3><p>Your careers page takes applications 24/7 and flags anyone who misses a must-have.</p></div>
  <div class="step"><span class="num">4</span><h3>Decide with Claude</h3><p>“Review the new applicants.” Claude scores them, Hirelane keeps the pipeline.</p></div>
</section>
<section class="wrap pricing">
  <h2>Simple pricing</h2>
  <div class="plans">
    <div class="plan"><h3>Starter</h3><p class="price">₹0</p><ul><li>1 live job</li><li>Careers page + apply form</li><li>Claude connector</li></ul></div>
    <div class="plan featured"><h3>Team</h3><p class="price">₹2,499<span>/month</span></p><ul><li>Unlimited jobs</li><li>Applicant pipeline + notes</li><li>Custom brand colour</li></ul></div>
    <div class="plan"><h3>Agency</h3><p class="price">₹7,999<span>/month</span></p><ul><li>Up to 15 client companies</li><li>One Claude connector per client</li><li>Priority support</li></ul></div>
  </div>
</section>
<footer class="wrap foot muted small">Hirelane has no AI inside it. Claude does the writing, Hirelane does everything else.</footer>` });
}

export function authPage({ mode, error = '', values = {}, next = '' }) {
  const isLogin = mode === 'login';
  return page({ title: `${isLogin ? 'Log in' : 'Sign up'} · Hirelane`, bodyClass: 'auth', body: `
<div class="authbox"><a class="brand" href="/">${LOGO}<span>Hirelane</span></a>
<h1>${isLogin ? 'Welcome back' : 'Create your careers page'}</h1>
${error ? `<p class="alert">${esc(error)}</p>` : ''}
<form method="post" action="/${mode}${next ? `?next=${encodeURIComponent(next)}` : ''}" class="stack">
  ${isLogin ? '' : `<label>Your name<input name="name" required value="${esc(values.name)}"></label>
  <label>Company<input name="company" required value="${esc(values.company)}" placeholder="Acme Inc"></label>`}
  <label>Work email<input name="email" type="email" required value="${esc(values.email)}"></label>
  <label>Password<input name="password" type="password" required minlength="${isLogin ? 1 : 8}"></label>
  <button class="btn btn-lg">${isLogin ? 'Log in' : 'Create account'}</button>
</form>
${isLogin ? `<p class="muted small">Reviewing Hirelane? Use <b>demo@hirelane.app</b> / <b>hirelane-demo</b>.</p><p class="small">New here? <a href="/signup">Create an account</a></p>`
    : '<p class="small">Already have an account? <a href="/login">Log in</a></p>'}
</div>` });
}

// ---------------- Dashboard ----------------

export function dashboard(req, jobs, activity) {
  const c = req.company;
  const live = jobs.filter(j => j.status === 'open').length;
  const total = jobs.reduce((n, j) => n + j.applicant_count, 0);
  const fresh = jobs.reduce((n, j) => n + j.new_count, 0);
  const rows = jobs.map(j => `<tr>
    <td><a class="strong" href="/app/jobs/${j.id}">${esc(j.title)}</a><div class="muted small">${esc([j.team, j.location, j.employment_type].filter(Boolean).join(' · '))}</div></td>
    <td>${statusPill(j.status)}</td>
    <td class="small">${byBadge(j.created_by)}${j.last_edited_by !== j.created_by ? ` <span class="muted">edited by</span> ${byBadge(j.last_edited_by)}` : ''}</td>
    <td><a href="/app/jobs/${j.id}/applicants">${j.applicant_count}</a>${j.new_count ? ` <span class="pill pill-new">${j.new_count} new</span>` : ''}</td>
    <td class="muted small">${ago(j.updated_at)}</td></tr>`).join('');
  return appShell(req, { title: 'Jobs', active: 'jobs', head: '<meta http-equiv="refresh" content="20">', body: `
<div class="pagehead"><div><h1>Jobs</h1><p class="muted">${esc(c.name)} · <a href="/c/${esc(c.slug)}" target="_blank">${esc(baseUrl().replace(/^https?:\/\//, ''))}/c/${esc(c.slug)}</a></p></div>
<form method="post" action="/app/jobs"><button class="btn">+ New job</button></form></div>
<div class="stats"><div><b>${live}</b><span>live jobs</span></div><div><b>${total}</b><span>applicants</span></div><div><b>${fresh}</b><span>waiting for review</span></div></div>
<div class="grid-2">
<section class="card">${jobs.length ? `<table class="table"><thead><tr><th>Role</th><th>Status</th><th>Written by</th><th>Applicants</th><th>Updated</th></tr></thead><tbody>${rows}</tbody></table>`
    : `<div class="empty"><h3>No jobs yet</h3><p>Connect Claude and ask it to write your first job post, or start one by hand.</p><a class="btn" href="/app/connect">Connect Claude</a></div>`}</section>
<aside class="card"><h3>Activity</h3><ul class="feed">${activity.map(a => `<li>${byBadge(a.actor)} <span>${esc(a.message)}</span><time>${ago(a.created_at)}</time></li>`).join('') || '<li class="muted">Nothing yet.</li>'}</ul></aside>
</div>` });
}

export function jobEditor(req, job, applicantCount) {
  const c = req.company;
  const pub = `${baseUrl()}/c/${c.slug}/${job.slug}`;
  return appShell(req, { title: job.title, active: 'jobs', body: `
<div class="pagehead"><div><a class="muted small" href="/app">← All jobs</a><h1 id="hdr-title">${esc(job.title)}</h1>
<p class="small">${statusPill(job.status)} Created by ${byBadge(job.created_by)} · last edit by ${byBadge(job.last_edited_by)} <span class="muted">${ago(job.updated_at)}</span></p></div>
<div class="actions">
  <a class="btn btn-ghost" href="/app/jobs/${job.id}/applicants">Applicants (${applicantCount})</a>
  ${job.status === 'open' ? `<a class="btn btn-ghost" href="${esc(pub)}" target="_blank">View live ↗</a>` : `<a class="btn btn-ghost" href="${esc(pub)}?preview=1" target="_blank">Preview ↗</a>`}
</div></div>
<div id="editor" class="editor">
  <section class="card stack">
    <label>Job title<input data-f="title"></label>
    <div class="row3"><label>Team<input data-f="team"></label><label>Location<input data-f="location"></label>
    <label>Type<select data-f="employment_type">${['Full-time', 'Part-time', 'Contract', 'Internship', 'Freelance'].map(t => `<option>${t}</option>`).join('')}</select></label></div>
    <label>Salary range <span class="muted small">(optional, shown on the post)</span><input data-f="salary_range"></label>
    <div class="md-grid"><label>Description <span class="muted small">(Markdown)</span><textarea data-f="description_md" rows="22"></textarea></label>
      <div><span class="lbl">Preview</span><div id="preview" class="prose preview"></div></div></div>
  </section>
  <section class="card stack">
    <div class="pagehead tight"><h3>Application form</h3><button type="button" class="btn btn-ghost btn-sm" id="addq">+ Add question</button></div>
    <p class="muted small">Name, email, phone, links and a cover note are always asked. Add screening questions below. A <b>must-have answer</b> flags applicants who don't give it.</p>
    <div id="questions" class="questions"></div>
  </section>
  <div class="savebar"><span id="savestate" class="muted small">All changes saved</span>
    <div class="actions">
      <button class="btn btn-danger-ghost btn-sm" id="del" type="button">Delete</button>
      <button class="btn btn-ghost" id="save" type="button">Save</button>
      <span id="statusbtns"></span>
    </div></div>
</div>
<script>window.__JOB__=${json(job)};</script><script src="/static/editor.js"></script>` });
}

export function applicantsBoard(req, job, apps, jobs) {
  const cols = APP_STATUSES.map(s => {
    const list = apps.filter(a => a.status === s);
    return `<div class="col"><h4>${esc(s[0].toUpperCase() + s.slice(1))} <span class="muted">${list.length}</span></h4>${list.map(a => `
      <a class="cardlet" href="/app/applications/${a.id}">
        <div class="cl-top"><b>${esc(a.name)}</b>${a.score !== null ? `<span class="score ${a.score >= 70 ? 'hi' : a.score >= 40 ? 'mid' : 'lo'}">${a.score}</span>` : ''}</div>
        ${job ? '' : `<div class="muted small">${esc(a.job_title)}</div>`}
        <div class="small">${a.knockout_passed ? '<span class="ok">✓ Meets must-haves</span>' : '<span class="warn">✗ Missed a must-have</span>'}</div>
        ${a.scored_by ? `<div class="small muted">Scored by ${a.scored_by === 'claude' ? '✦ Claude' : 'you'}</div>` : ''}
        <div class="muted small">${ago(a.created_at)}</div></a>`).join('') || '<p class="muted small empty-col">—</p>'}</div>`;
  }).join('');
  return appShell(req, { title: 'Applicants', active: job ? 'jobs' : 'applicants', head: '<meta http-equiv="refresh" content="30">', body: `
<div class="pagehead"><div>${job ? `<a class="muted small" href="/app/jobs/${job.id}">← ${esc(job.title)}</a>` : ''}<h1>Applicants${job ? '' : ' · all jobs'}</h1>
<p class="muted small">Sorted by must-haves, then score. Ask Claude: “Review the new applicants for ${esc(job ? job.title : 'my open roles')} on Hirelane.”</p></div>
<form method="get" action="/app/applicants"><select name="job" onchange="this.form.submit()"><option value="">All jobs</option>${jobs.map(j => `<option value="${j.id}" ${job && job.id === j.id ? 'selected' : ''}>${esc(j.title)}</option>`).join('')}</select></form></div>
<div class="board">${cols}</div>` });
}

export function applicationDetail(req, a, job) {
  return appShell(req, { title: a.name, active: 'applicants', body: `
<div class="pagehead"><div><a class="muted small" href="/app/jobs/${job.id}/applicants">← ${esc(job.title)} applicants</a><h1>${esc(a.name)}</h1>
<p class="muted">${esc(a.email)}${a.phone ? ' · ' + esc(a.phone) : ''} · applied ${ago(a.created_at)}</p></div></div>
<div class="grid-2">
<section class="card stack">
  ${a.knockout_passed ? '<p class="ok">✓ Meets every must-have</p>' : `<p class="warn">✗ ${esc(a.score_reason && !a.scored_by ? a.score_reason : 'Missed a must-have answer')}</p>`}
  ${a.links ? `<div><span class="lbl">Links</span><p>${esc(a.links).replace(/(https?:\/\/[^\s,]+)/g, '<a href="$1" target="_blank" rel="noopener nofollow">$1</a>')}</p></div>` : ''}
  ${a.cover_note ? `<div><span class="lbl">Cover note</span><p class="pre">${esc(a.cover_note)}</p></div>` : ''}
  ${a.answers.map(x => {
    const qn = job.questions.find(q => q.id === x.id);
    const miss = qn && qn.knockout !== null && qn.knockout !== undefined && (qn.type === 'number' ? !(Number(x.answer) >= Number(qn.knockout)) : String(x.answer).toLowerCase() !== String(qn.knockout).toLowerCase());
    return `<div class="qa ${miss ? 'miss' : ''}"><span class="lbl">${esc(x.label)}</span><p class="pre">${esc(x.answer) || '<span class="muted">No answer</span>'}</p></div>`;
  }).join('')}
</section>
<aside class="card stack">
  <form method="post" action="/app/applications/${a.id}" class="stack">
    <label>Stage<select name="status">${APP_STATUSES.map(s => `<option value="${s}" ${a.status === s ? 'selected' : ''}>${s[0].toUpperCase() + s.slice(1)}</option>`).join('')}</select></label>
    <label>Fit score (0–100) ${a.scored_by ? `<span class="muted small">last set by ${a.scored_by === 'claude' ? '✦ Claude' : 'you'}</span>` : ''}<input name="score" type="number" min="0" max="100" value="${a.score ?? ''}"></label>
    <label>Why this score<textarea name="score_reason" rows="3">${esc(a.scored_by ? a.score_reason : '')}</textarea></label>
    <label>Team notes<textarea name="notes" rows="6">${esc(a.notes)}</textarea></label>
    <button class="btn">Save</button>
  </form>
</aside></div>` });
}

export function connectPage(req) {
  const c = req.company;
  const url = `${baseUrl()}/mcp/${c.mcp_token}`;
  return appShell(req, { title: 'Connect Claude', active: 'connect', body: `
<div class="pagehead"><div><h1>Connect Claude</h1><p class="muted">Your own Claude plan does the writing. Hirelane never calls an AI and never needs an AI key.</p></div></div>
<div class="grid-2">
<section class="card stack">
  <span class="lbl">Your private connector link</span>
  <div class="copyrow"><input id="mcpurl" readonly value="${esc(url)}"><button class="btn btn-sm" type="button" onclick="navigator.clipboard.writeText(document.getElementById('mcpurl').value);this.textContent='Copied'">Copy</button></div>
  <p class="muted small">Anyone with this link can manage ${esc(c.name)}'s jobs. Keep it private. <form method="post" action="/app/connect/rotate" style="display:inline" onsubmit="return confirm('Make a new link? The old one stops working.')"><button class="linkbtn small">Make a new link</button></form></p>
  <h3>Claude.ai or Claude Desktop</h3>
  <ol class="steps-list">
    <li>Open <b>Settings → Connectors</b> (Pro / Max / Team plans).</li>
    <li>Click <b>Add custom connector</b>, name it <b>Hirelane</b> and paste the link above. Leave OAuth fields empty.</li>
    <li>In a new chat, open the <b>+</b> menu → <b>Connectors</b>, and turn on Hirelane.</li>
  </ol>
  <h3>Claude Code</h3>
  <pre><code>claude mcp add --transport http hirelane ${esc(url)}</code></pre>
</section>
<aside class="card stack"><h3>Try asking Claude</h3>
<ul class="prompts">
<li>“We're hiring a senior backend engineer in Bengaluru, hybrid, ₹35–45 LPA, Go and Postgres. Write the job post with 4 screening questions and put it on Hirelane as a draft.”</li>
<li>“Here's our old JD from Google Docs. Rewrite it to be clearer and more inclusive, then update the Hirelane post.”</li>
<li>“Review the new applicants for the backend role on Hirelane. Score each one out of 100 and shortlist the top 3.”</li>
<li>“Write a short ‘About us’ for our careers page based on our website.”</li>
</ul></aside></div>` });
}

export function settingsPage(req, saved) {
  const c = req.company;
  return appShell(req, { title: 'Company', active: 'settings', body: `
<div class="pagehead"><div><h1>Company</h1><p class="muted">Shown at the top of your public careers page.</p></div></div>
${saved ? '<p class="notice">Saved.</p>' : ''}
<form method="post" action="/app/settings" class="card stack narrow">
  <label>Company name<input name="name" required value="${esc(c.name)}"></label>
  <label>Tagline<input name="tagline" value="${esc(c.tagline)}"></label>
  <label>About<textarea name="about" rows="5">${esc(c.about)}</textarea></label>
  <label>Website<input name="website" value="${esc(c.website)}"></label>
  <label>Brand colour<input name="brand_color" type="color" value="${esc(c.brand_color)}"></label>
  <button class="btn">Save</button>
</form>` });
}

// ---------------- Public careers pages ----------------

function publicShell(c, title, body) {
  return page({ title, bodyClass: 'public', head: `<style>:root{--brand:${/^#[0-9a-f]{6}$/i.test(c.brand_color) ? c.brand_color : '#4f46e5'}}</style>`, body: `
<header class="pub-head"><div class="wrap-narrow"><a href="/c/${esc(c.slug)}" class="pub-brand">${esc(c.name)}</a>${c.website ? `<a class="muted small" href="${esc(c.website)}" target="_blank" rel="noopener">Website ↗</a>` : ''}</div></header>
<main class="wrap-narrow">${body}</main>
<footer class="wrap-narrow foot muted small">Careers page by <a href="/">Hirelane</a></footer>` });
}

export function careersPage(c, jobs) {
  return publicShell(c, `Careers at ${c.name}`, `
<section class="pub-hero"><h1>Work at ${esc(c.name)}</h1>${c.tagline ? `<p class="lede">${esc(c.tagline)}</p>` : ''}${c.about ? `<p>${esc(c.about)}</p>` : ''}</section>
<h2>Open roles</h2>
<div class="joblist">${jobs.map(j => `<a class="jobrow" href="/c/${esc(c.slug)}/${esc(j.slug)}"><div><b>${esc(j.title)}</b><div class="muted small">${esc([j.team, j.location, j.employment_type].filter(Boolean).join(' · '))}</div></div><span class="arrow">→</span></a>`).join('')
    || '<p class="muted">No open roles right now. Check back soon.</p>'}</div>`);
}

export function jobPublic(c, job, { errors = [], values = {}, preview = false } = {}) {
  const field = (qn) => {
    const name = `q_${qn.id}`, v = values[name] ?? '', req = qn.required ? 'required' : '';
    const label = `${esc(qn.label)}${qn.required ? ' <span class="req">*</span>' : ''}`;
    switch (qn.type) {
      case 'long_text': return `<label>${label}<textarea name="${name}" rows="4" ${req}>${esc(v)}</textarea></label>`;
      case 'yes_no': return `<fieldset><legend>${label}</legend><div class="radios">${['yes', 'no'].map(o => `<label class="radio"><input type="radio" name="${name}" value="${o}" ${v === o ? 'checked' : ''} ${req}> ${o === 'yes' ? 'Yes' : 'No'}</label>`).join('')}</div></fieldset>`;
      case 'single_choice': return `<fieldset><legend>${label}</legend><div class="radios">${qn.options.map(o => `<label class="radio"><input type="radio" name="${name}" value="${esc(o)}" ${v === o ? 'checked' : ''} ${req}> ${esc(o)}</label>`).join('')}</div></fieldset>`;
      case 'number': return `<label>${label}<input type="number" step="any" name="${name}" value="${esc(v)}" ${req}></label>`;
      case 'url': return `<label>${label}<input type="url" name="${name}" value="${esc(v)}" placeholder="https://" ${req}></label>`;
      default: return `<label>${label}<input name="${name}" value="${esc(v)}" ${req}></label>`;
    }
  };
  const meta = [job.team, job.location, job.employment_type, job.salary_range].filter(Boolean);
  return publicShell(c, `${job.title} at ${c.name}`, `
${preview ? '<p class="notice">Preview: this job is not live yet. Publish it in Hirelane to accept applications.</p>' : ''}
${job.status === 'closed' ? '<p class="notice">This role is closed and no longer accepting applications.</p>' : ''}
<a class="muted small" href="/c/${esc(c.slug)}">← All roles at ${esc(c.name)}</a>
<h1 class="job-title">${esc(job.title)}</h1>
<div class="chips">${meta.map(m => `<span class="chip">${esc(m)}</span>`).join('')}</div>
<article class="prose">${renderMarkdown(job.description_md)}</article>
${job.status === 'open' || preview ? `
<section class="apply" id="apply"><h2>Apply for this role</h2>
${errors.length ? `<div class="alert"><b>Please fix:</b><ul>${errors.map(e => `<li>${esc(e)}</li>`).join('')}</ul></div>` : ''}
<form method="post" action="/c/${esc(c.slug)}/${esc(job.slug)}/apply#apply" class="stack">
  <div class="row2"><label>Full name <span class="req">*</span><input name="name" required value="${esc(values.name)}"></label>
  <label>Email <span class="req">*</span><input name="email" type="email" required value="${esc(values.email)}"></label></div>
  <div class="row2"><label>Phone<input name="phone" value="${esc(values.phone)}"></label>
  <label>LinkedIn / portfolio / CV link<input name="links" value="${esc(values.links)}" placeholder="https://"></label></div>
  ${job.questions.map(field).join('')}
  <label>Anything else you'd like us to know?<textarea name="cover_note" rows="4">${esc(values.cover_note)}</textarea></label>
  <button class="btn btn-lg brand" ${preview && job.status !== 'open' ? 'disabled title="Publish the job to accept applications"' : ''}>Submit application</button>
</form></section>` : ''}`);
}

export function thanksPage(c, job) {
  return publicShell(c, 'Application received', `
<section class="pub-hero center"><div class="tick">✓</div><h1>Thanks for applying!</h1>
<p class="lede">Your application for <b>${esc(job.title)}</b> at ${esc(c.name)} is in. The team will reply by email.</p>
<a class="btn btn-ghost" href="/c/${esc(c.slug)}">See other roles</a></section>`);
}

export function notFound(msg = 'Page not found') {
  return page({ title: msg, bodyClass: 'auth', body: `<div class="authbox"><h1>${esc(msg)}</h1><p><a href="/">Go home</a></p></div>` });
}
