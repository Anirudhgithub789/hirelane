# Hirelane

**Tell Claude who you need. Hirelane runs the hiring.**

Hirelane is a careers page plus applicant pipeline for small teams. The customer's own Claude writes job posts, screening questions and applicant reviews over MCP. Hirelane keeps everything live after the chat ends: it hosts the careers page, collects applications 24/7, flags candidates who miss a must-have, and gives the team one board to edit and decide on.

**There is no AI inside Hirelane.** It holds no OpenAI, Anthropic or other AI keys and makes no model calls. Every bit of writing and judgement comes from the customer's Claude plan, through the MCP connector.

| Claude does | Hirelane does |
|---|---|
| Writes the job post and screening questions | Saves it as a draft, lets a person edit it, publishes it at a public URL |
| Rewrites and improves posts on request | Hosts the careers page and apply form, and collects applications 24/7 |
| Reads applications and scores them out of 100 with reasons | Runs must-have (knockout) rules, keeps the pipeline board, notes and activity log |

## Try it

- **Live app:** `https://hirelane-67e5.onrender.com`
- **Test login:** `demo@hirelane.app` / `hirelane-demo`
- **Example careers page:** `https://hirelane-67e5.onrender.com/c/acme-robotics`

## Connect Claude (MCP)

1. Log in, then open **Connect Claude**. Copy your private connector link. It looks like `https://hirelane-67e5.onrender.com/mcp/<token>`.
2. **Claude.ai / Claude Desktop** (Pro, Max, Team or Enterprise):
   1. Go to **Settings → Connectors → Add custom connector**.
   2. Name it `Hirelane`, paste the link and click **Add**. No OAuth is needed.
   3. In a chat, open **+ → Connectors** and switch Hirelane on.
3. **Claude Code:**
   ```bash
   claude mcp add --transport http hirelane https://hirelane-67e5.onrender.com/mcp/<token>
   ```
4. Ask Claude something like:
   > We're hiring a senior backend engineer in Bengaluru, hybrid, ₹35–45 LPA, Go and Postgres. Write the job post with 4 screening questions and put it on Hirelane as a draft.

   Open the `edit_url` Claude gives you, change something, and click **Publish**.

> The free Render plan sleeps after 15 minutes without traffic. If Claude's first call times out, open the app in a browser once to wake it, then try again.

### MCP tools

| Tool | What it does |
|---|---|
| `get_company_profile` | Company context and a list of jobs |
| `update_company_profile` | Sets the careers page tagline and About text |
| `create_job_post` | Creates a post with screening questions. Saved as a draft unless `publish: true` |
| `update_job_post` | Edits any field, or publishes or closes the post |
| `list_job_posts` / `get_job_post` | Reads posts, including edits people made in the app |
| `list_applicants` / `get_applicant` | Reads applications and their answers |
| `review_applicant` | Saves a 0–100 score and reason, moves the stage, adds a note |

## Run locally

```bash
npm install
npm run dev          # http://localhost:3000, uses an embedded Postgres (PGlite) in ./.data
node scripts/smoke-mcp.js http://localhost:3000/mcp/<token>   # acts as Claude to test the tools
```

Set `DATABASE_URL` to use a real Postgres database.

## Deploy (Render)

`render.yaml` sets up a free web service and a free Postgres database. In Render, choose **New → Blueprint**, pick this repo and click **Apply**.

## Stack

Node 22, Express 5, Postgres, and the official `@modelcontextprotocol/sdk` (Streamable HTTP, stateless). Pages are rendered on the server, with no front-end framework. Markdown is rendered by a small built-in renderer that escapes HTML.
