// The MCP server: the "plug" between the customer's own Claude and Hirelane.
// Claude does the thinking and writing; these tools only save, read and update data.
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { z } from 'zod';
import { one, logActivity } from './db.js';
import * as J from './jobs.js';

const ACTOR = 'claude';

const questionSchema = z.object({
  label: z.string().describe('The question shown to applicants, e.g. "Do you have 3+ years of React experience?"'),
  type: z.enum(J.QUESTION_TYPES).default('short_text').describe('short_text, long_text, yes_no, number, single_choice or url'),
  required: z.boolean().default(true),
  options: z.array(z.string()).optional().describe('Choices, only for single_choice'),
  knockout: z.union([z.string(), z.number()]).optional().describe(
    'Optional must-have answer. yes_no: "yes" or "no". single_choice: one of the options. number: the minimum acceptable value. Applicants who miss it are flagged.'),
});

const jobFields = {
  title: z.string().describe('Job title, e.g. "Senior Backend Engineer"'),
  team: z.string().optional().describe('Team or department'),
  location: z.string().optional().describe('e.g. "Bengaluru (Hybrid)" or "Remote, India"'),
  employment_type: z.string().optional().describe('Full-time, Part-time, Contract, Internship'),
  salary_range: z.string().optional().describe('e.g. "₹30–40 LPA" or "$120k–$150k"'),
  description_markdown: z.string().optional().describe(
    'The full job post in Markdown: intro, what you will do, what we look for, nice to have, benefits, hiring process. Use ## headings and - bullets.'),
  screening_questions: z.array(questionSchema).optional().describe('3–6 short screening questions for the application form'),
};

const text = (obj) => ({ content: [{ type: 'text', text: typeof obj === 'string' ? obj : JSON.stringify(obj, null, 2) }] });
const fail = (e) => ({ isError: true, content: [{ type: 'text', text: `Error: ${e.message || e}` }] });

function jobSummary(company, j) {
  return {
    job_id: j.id, title: j.title, status: j.status, team: j.team, location: j.location,
    employment_type: j.employment_type, salary_range: j.salary_range,
    applicants: j.applicant_count, new_applicants: j.new_count, ...J.jobUrls(company, j),
  };
}

function appSummary(a, full = false) {
  const base = {
    application_id: a.id, job_id: a.job_id, job_title: a.job_title, name: a.name, email: a.email, status: a.status,
    meets_must_haves: a.knockout_passed, score: a.score, score_reason: a.score_reason || undefined, applied_at: a.created_at,
  };
  if (!full) return base;
  return { ...base, phone: a.phone, links: a.links, cover_note: a.cover_note,
    answers: a.answers.map(x => ({ question: x.label, answer: x.answer })), notes: a.notes };
}

export function buildServer(company) {
  const server = new McpServer({ name: 'hirelane', version: '1.0.0' }, {
    instructions: `Hirelane hosts live careers pages and collects applications for "${company.name}".
You (Claude) write job posts and review applicants; Hirelane saves them, publishes them on the web and keeps collecting applications after this chat ends.
Workflow: 1) call get_company_profile for context, 2) write a complete, specific, inclusive job post and call create_job_post (it is saved as a draft unless publish=true),
3) give the user the edit_url so they can review and edit it in Hirelane, 4) later, use list_applicants / get_applicant and review_applicant to score and move candidates.`,
  });

  server.registerTool('get_company_profile', {
    title: 'Get company profile',
    description: 'Get the company name, tagline, about text and website, plus a summary of its jobs. Call this first for context before writing a job post.',
    inputSchema: {}, annotations: { readOnlyHint: true },
  }, async () => {
    const jobs = await J.listJobs(company);
    return text({ name: company.name, tagline: company.tagline, about: company.about, website: company.website,
      careers_page: `${J.baseUrl()}/c/${company.slug}`, jobs: jobs.map(j => jobSummary(company, j)) });
  });

  server.registerTool('update_company_profile', {
    title: 'Update company profile',
    description: 'Update the tagline / about text shown at the top of the public careers page.',
    inputSchema: { tagline: z.string().optional(), about: z.string().optional().describe('2–4 sentences about the company'), website: z.string().optional() },
  }, async (args) => {
    try {
      const c = await one(`UPDATE companies SET tagline=COALESCE($2,tagline), about=COALESCE($3,about), website=COALESCE($4,website) WHERE id=$1 RETURNING *`,
        [company.id, args.tagline ?? null, args.about ?? null, args.website ?? null]);
      Object.assign(company, c);
      await logActivity(company.id, null, ACTOR, 'updated the company profile');
      return text({ ok: true, careers_page: `${J.baseUrl()}/c/${company.slug}` });
    } catch (e) { return fail(e); }
  });

  server.registerTool('create_job_post', {
    title: 'Create job post',
    description: 'Create a job post with its application form in Hirelane. Saved as a draft for a person to review unless publish is true. Returns the edit link and the public link.',
    inputSchema: { ...jobFields, publish: z.boolean().default(false).describe('Publish immediately. Default false: the user reviews it first.') },
  }, async (a) => {
    try {
      const job = await J.createJob(company, {
        title: a.title, team: a.team, location: a.location, employment_type: a.employment_type, salary_range: a.salary_range,
        description_md: a.description_markdown, questions: a.screening_questions, status: a.publish ? 'open' : 'draft',
      }, ACTOR);
      return text({ ok: true, message: `Created "${job.title}" as ${job.status === 'open' ? 'a live post' : 'a draft'}. Share the edit_url with the user so they can review and publish it.`,
        ...jobSummary(company, job), screening_questions: job.questions.length });
    } catch (e) { return fail(e); }
  });

  server.registerTool('update_job_post', {
    title: 'Update job post',
    description: 'Change any field of an existing job post, or publish / close it. Only the fields you pass are changed. Passing screening_questions replaces the whole list.',
    inputSchema: {
      job_id: z.number().int(),
      ...Object.fromEntries(Object.entries(jobFields).map(([k, v]) => [k, v.optional()])),
      status: z.enum(['draft', 'open', 'closed']).optional().describe('open = live on the careers page'),
    },
  }, async (a) => {
    try {
      const job = await J.updateJob(company, a.job_id, {
        title: a.title, team: a.team, location: a.location, employment_type: a.employment_type, salary_range: a.salary_range,
        description_md: a.description_markdown, questions: a.screening_questions, status: a.status,
      }, ACTOR);
      return text({ ok: true, ...jobSummary(company, job) });
    } catch (e) { return fail(e); }
  });

  server.registerTool('list_job_posts', {
    title: 'List job posts',
    description: 'List all job posts with status, applicant counts and links.',
    inputSchema: {}, annotations: { readOnlyHint: true },
  }, async () => text((await J.listJobs(company)).map(j => jobSummary(company, j))));

  server.registerTool('get_job_post', {
    title: 'Get job post',
    description: 'Get the full content of a job post, including the Markdown description and screening questions, as currently saved (it may have been edited by a person).',
    inputSchema: { job_id: z.number().int() }, annotations: { readOnlyHint: true },
  }, async ({ job_id }) => {
    const j = await J.getJob(company, job_id);
    if (!j) return fail(new Error(`No job with id ${job_id}`));
    return text({ ...jobSummary(company, j), description_markdown: j.description_md, screening_questions: j.questions,
      created_by: j.created_by, last_edited_by: j.last_edited_by, updated_at: j.updated_at });
  });

  server.registerTool('list_applicants', {
    title: 'List applicants',
    description: 'List applicants, optionally for one job and/or one pipeline status. Sorted: must-haves met first, then by score.',
    inputSchema: { job_id: z.number().int().optional(), status: z.enum(J.APP_STATUSES).optional() },
    annotations: { readOnlyHint: true },
  }, async ({ job_id, status }) => text((await J.listApplications(company, job_id, status)).map(a => appSummary(a))));

  server.registerTool('get_applicant', {
    title: 'Get applicant',
    description: 'Get one application in full: contact details, links, cover note and every screening answer. Use this before scoring.',
    inputSchema: { application_id: z.number().int() }, annotations: { readOnlyHint: true },
  }, async ({ application_id }) => {
    const a = await J.getApplication(company, application_id);
    return a ? text(appSummary(a, true)) : fail(new Error(`No application with id ${application_id}`));
  });

  server.registerTool('review_applicant', {
    title: 'Review applicant',
    description: `Save your review of an applicant: a 0–100 fit score with a short reason, and/or move them in the pipeline (${J.APP_STATUSES.join(', ')}), and/or add a note. The hiring team sees this on their board.`,
    inputSchema: {
      application_id: z.number().int(),
      score: z.number().min(0).max(100).optional(),
      reason: z.string().optional().describe('1–3 sentences explaining the score, citing their answers'),
      status: z.enum(J.APP_STATUSES).optional(),
      note: z.string().optional().describe('A note added to the candidate'),
    },
  }, async (a) => {
    try {
      const saved = await J.updateApplication(company, a.application_id,
        { score: a.score, score_reason: a.reason, status: a.status, append_note: a.note }, ACTOR);
      return text({ ok: true, ...appSummary(saved) });
    } catch (e) { return fail(e); }
  });

  return server;
}

// Express handler: /mcp/:token (token in the URL so it works as a Claude custom connector),
// or /mcp with "Authorization: Bearer <token>".
export async function mcpHandler(req, res) {
  const tok = req.params.token || (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  const company = tok ? await one('SELECT * FROM companies WHERE mcp_token=$1', [tok]) : null;
  if (!company) {
    return res.status(401).json({ jsonrpc: '2.0', error: { code: -32001, message: 'Unknown Hirelane connector link. Copy it again from Hirelane → Connect Claude.' }, id: null });
  }
  if (req.method !== 'POST') {
    return res.status(405).set('Allow', 'POST').json({ jsonrpc: '2.0', error: { code: -32000, message: 'Method not allowed.' }, id: null });
  }
  const server = buildServer(company);
  const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  res.on('close', () => { transport.close(); server.close(); });
  try {
    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
  } catch (e) {
    console.error('MCP error', e);
    if (!res.headersSent) res.status(500).json({ jsonrpc: '2.0', error: { code: -32603, message: 'Internal server error' }, id: null });
  }
}

