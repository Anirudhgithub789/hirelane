# Hirelane: 5-minute pitch script

Timings follow the brief exactly. Fill in the parts in [brackets] with your own details. Read it aloud once with a timer; roughly 150 spoken words per minute keeps you under 5:00.

---

## 1. Who you are (0:00–0:45)

> Hi, I'm [Your name], founder of Hirelane.
> I'm a [role / degree, e.g. "final-year CS student at X" or "software engineer with N years at Y"]. I've spent [time] building [what you've built: products, backends, side projects].
> [One line that links you to hiring, e.g. "I've been on both sides of hiring: I ran recruiting for our college club / a 10-person startup, and I saw how much of a small team's week goes into job posts and sifting applications."]
> I built Hirelane in 24 hours. Here's why I think it's a real business.

## 2. Your best work (0:45–1:15)

> The thing I'm proudest of is [project].
> [One sentence on what it does.] [The number: users, revenue, speed-up, rank, stars, e.g. "It reached 2,000 users in 3 months" or "cut report generation from 40 minutes to 2"].
> [Show it on screen: a screenshot, a dashboard, a GitHub page.]

*Tip: one project and one hard number. Show proof on screen, don't just describe it.*

## 3. Why this business will win (1:15–2:15)

> **Who it's for:** founders and hiring managers at 5–200 person companies, plus the small recruiting agencies that hire for them. They don't have an HR team or an ATS budget.
>
> **The problem:** a single hire means writing a good job post, putting it somewhere candidates can apply, and sorting through 100+ applications in spreadsheets and inboxes. Big ATS tools like Greenhouse and Lever cost thousands of dollars a year and take weeks to set up.
>
> **Why not just Claude?** Claude writes a great job post, but then the chat ends. Claude can't host a page that candidates visit at 2 a.m., can't collect 200 applications over three weeks, can't let your co-founder edit the post, and can't keep a pipeline your team shares. Hirelane is the part that stays live.
>
> **Why we win on cost:** AI hiring tools pay an AI company on every request, so they charge a lot. Hirelane has no AI inside. The customer's own Claude plan does the writing and the scoring, and we only pay for hosting. That lets us charge a fraction of what they do and still keep about 95% gross margin.

## 4. Demo (2:15–4:15)

Practise this flow twice before recording. Wake the Render app first by opening it in a browser, and have three windows ready: Claude, the Hirelane dashboard, and an incognito window.

1. **(15 s) Claude.ai, Hirelane connector already on.** Type:
   > We're hiring a Senior Backend Engineer in Bengaluru, hybrid, ₹35–45 LPA. Go and Postgres, 5+ years. Write the job post with 4 screening questions: must have 5+ years and be able to come in 3 days a week. Put it on Hirelane as a draft.

   Say: *"Claude is doing all the thinking here, on my Claude plan. Now it's calling Hirelane's create_job_post tool."*
2. **(20 s) Switch to the Hirelane dashboard.** The job is there, marked as written by ✦ Claude, and the activity feed shows "Claude created…". Open it with the `edit_url` Claude returned.
3. **(25 s) Edit as a human.** Change the salary to "₹40–50 LPA + ESOPs", reword one bullet, add a screening question ("Link to a project you're proud of", type Link), and show the live Markdown preview. The status bar shows "Saved". Click **Publish**.
4. **(20 s) Be the candidate.** In the incognito window, open the careers page, then the job, then apply. Submit one strong application, and one that answers "No" to the 3-days-in-office question.
5. **(25 s) Back to Claude.** Type:
   > Review the new applicants for the backend role on Hirelane, score them out of 100, and shortlist anyone strong.

   Claude calls `list_applicants`, `get_applicant` and `review_applicant`.
6. **(15 s) Hirelane board.** The strong candidate is in Shortlisted with a score and Claude's reason. The other is flagged "✗ Missed a must-have" by Hirelane's own rules, with no AI involved. Open the card and add a team note.

Closing line: *"Claude wrote it and judged it. Hirelane hosted it, collected it and kept it. No AI key anywhere in my code."*

## 5. The money (4:15–5:00)

> **Cost to run:** hosting and the database come to about ₹5–10 per customer per month at a few hundred customers. We spend nothing on AI, because the customer brings their own Claude.
>
> **Pricing:** Starter is free (one live job, which is our growth loop). Team is ₹2,499 a month for unlimited jobs. Agency is ₹7,999 a month for up to 15 client companies.
>
> **First 100 customers:**
> 1. Every careers page and apply form says "Careers page by Hirelane", so each job post markets us to every candidate and every founder who sees it.
> 2. Direct outreach to founders in startup communities and accelerator portfolios who are posting "we're hiring" on LinkedIn: we set up their careers page for them in 5 minutes.
> 3. Small recruiting agencies, where one deal brings in up to 15 companies.
> 4. Listings in Claude's connector directory and MCP directories, where people who already pay for Claude go looking for tools.
>
> **After 1 year:** about 300 paying teams, around ₹90 lakh ARR, and job-board syndication added (LinkedIn, Naukri, Wellfound).
> **After 3 years:** 3,000+ teams and agencies, around ₹10 crore ARR. Hirelane becomes the default hiring workspace for small teams: interview scheduling, offer letters, and a candidate database the customer's Claude can search.
>
> I'm [name], this is Hirelane. Thanks for watching.

---

## Before you hit record

- [ ] Open the Render URL once so the server is awake (the free tier sleeps).
- [ ] Hirelane is connected in Claude.ai under Settings → Connectors, and switched on in the chat.
- [ ] You're logged in to the dashboard as demo@hirelane.app.
- [ ] Use Loom or OBS, 1080p, with the browser zoomed to 110% so text is readable.
- [ ] Final length is under 5:00. Cut section 3 first if you run long.

## What to submit

1. **Video:** your Loom or YouTube (unlisted) link.
2. **Live app:** `https://hirelane-67e5.onrender.com`. Test login `demo@hirelane.app` / `hirelane-demo`.
3. **MCP link:** `https://hirelane-67e5.onrender.com/mcp/<token>` (copy it from Connect Claude when logged in as the demo user), plus the steps from the README's "Connect Claude" section.
