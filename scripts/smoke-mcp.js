// Smoke test: acts like Claude, calling Hirelane's MCP tools over HTTP.
// Usage: node scripts/smoke-mcp.js http://localhost:3000/mcp/<token>
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';

const url = process.argv[2];
if (!url) { console.error('Pass the MCP URL'); process.exit(1); }
const client = new Client({ name: 'smoke', version: '1.0.0' });
await client.connect(new StreamableHTTPClientTransport(new URL(url)));
const call = async (name, args = {}) => {
  const r = await client.callTool({ name, arguments: args });
  const t = r.content[0].text;
  console.log(`\n--- ${name}${r.isError ? ' (ERROR)' : ''}\n${t.slice(0, 700)}`);
  return r.isError ? null : JSON.parse(t);
};

console.log('Tools:', (await client.listTools()).tools.map(t => t.name).join(', '));
await call('get_company_profile');
const job = await call('create_job_post', {
  title: 'Senior Backend Engineer', team: 'Platform', location: 'Bengaluru (Hybrid)', employment_type: 'Full-time',
  salary_range: '₹35–45 LPA',
  description_markdown: `Acme Robotics is building **affordable sorting robots** for small warehouses.\n\n## What you will do\n- Own the Go services that route parcels\n- Design Postgres schemas\n\n## What we look for\n- 5+ years backend\n- Go or Rust\n\n## Hiring process\n1. 30-min intro call\n2. Take-home\n3. Team day`,
  screening_questions: [
    { label: 'How many years of backend experience do you have?', type: 'number', knockout: 5 },
    { label: 'Can you work from Bengaluru 3 days a week?', type: 'yes_no', knockout: 'yes' },
    { label: 'Primary backend language', type: 'single_choice', options: ['Go', 'Rust', 'Java', 'Other'] },
    { label: 'Tell us about a system you scaled', type: 'long_text', required: false },
  ],
});
await call('update_job_post', { job_id: job.job_id, status: 'open' });
await call('list_job_posts');
await call('list_applicants', { job_id: job.job_id });
await call('review_applicant', { application_id: 99999, score: 50 });
await client.close();
