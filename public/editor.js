// Job editor: edit fields, live Markdown preview, screening-question builder, autosave + publish.
(async () => {
  const { renderMarkdown, esc } = await import('/static/markdown.js');
  const job = window.__JOB__;
  const root = document.getElementById('editor');
  const state = JSON.parse(JSON.stringify(job));
  const $ = (s) => root.querySelector(s);
  const saveState = document.getElementById('savestate');
  let dirty = false, timer = null, saving = false;

  // Plain fields
  root.querySelectorAll('[data-f]').forEach((el) => {
    const f = el.dataset.f;
    if (el.tagName === 'SELECT' && ![...el.options].some(o => o.value === state[f]) && state[f]) el.add(new Option(state[f], state[f]));
    el.value = state[f] ?? '';
    el.addEventListener('input', () => { state[f] = el.value; changed(); if (f === 'description_md') preview(); if (f === 'title') document.getElementById('hdr-title').textContent = el.value || 'Untitled'; });
  });
  const preview = () => { $('#preview').innerHTML = renderMarkdown(state.description_md); };
  preview();

  // Screening questions
  const TYPES = { short_text: 'Short answer', long_text: 'Paragraph', yes_no: 'Yes / No', number: 'Number', single_choice: 'Multiple choice', url: 'Link' };
  const qWrap = document.getElementById('questions');
  function renderQuestions() {
    qWrap.innerHTML = state.questions.map((q, i) => `
      <div class="q" data-i="${i}">
        <div class="q-main">
          <input class="q-label" value="${esc(q.label)}" placeholder="Question">
          <select class="q-type">${Object.entries(TYPES).map(([k, v]) => `<option value="${k}" ${q.type === k ? 'selected' : ''}>${v}</option>`).join('')}</select>
        </div>
        ${q.type === 'single_choice' ? `<input class="q-options" value="${esc((q.options || []).join(', '))}" placeholder="Options, separated by commas">` : ''}
        <div class="q-foot">
          <label class="check"><input type="checkbox" class="q-req" ${q.required ? 'checked' : ''}> Required</label>
          ${['yes_no', 'single_choice', 'number'].includes(q.type) ? `<label class="small">Must-have ${q.type === 'number' ? '(minimum)' : 'answer'}:
            ${q.type === 'number' ? `<input class="q-ko" type="number" step="any" value="${q.knockout ?? ''}" style="width:90px">`
              : `<select class="q-ko"><option value="">None</option>${(q.type === 'yes_no' ? ['yes', 'no'] : q.options || []).map(o => `<option ${String(q.knockout) === o ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select>`}</label>` : ''}
          <span class="q-tools"><button type="button" class="linkbtn q-up" title="Move up">↑</button><button type="button" class="linkbtn q-down" title="Move down">↓</button><button type="button" class="linkbtn danger q-del">Remove</button></span>
        </div>
      </div>`).join('') || '<p class="muted small">No screening questions yet.</p>';
  }
  qWrap.addEventListener('input', (e) => {
    const el = e.target, box = el.closest('.q'); if (!box) return;
    const q = state.questions[+box.dataset.i];
    if (el.classList.contains('q-label')) q.label = el.value;
    else if (el.classList.contains('q-options')) { q.options = el.value.split(',').map(s => s.trim()).filter(Boolean); }
    else if (el.classList.contains('q-ko')) q.knockout = el.value === '' ? null : (q.type === 'number' ? Number(el.value) : el.value);
    changed();
  });
  qWrap.addEventListener('change', (e) => {
    const el = e.target, box = el.closest('.q'); if (!box) return;
    const i = +box.dataset.i, q = state.questions[i];
    if (el.classList.contains('q-type')) { q.type = el.value; q.knockout = null; if (q.type === 'single_choice' && !q.options?.length) q.options = ['Option 1', 'Option 2']; renderQuestions(); }
    if (el.classList.contains('q-req')) q.required = el.checked;
    if (el.classList.contains('q-options')) renderQuestions();
    changed();
  });
  qWrap.addEventListener('click', (e) => {
    const box = e.target.closest('.q'); if (!box) return;
    const i = +box.dataset.i, qs = state.questions;
    if (e.target.classList.contains('q-del')) qs.splice(i, 1);
    else if (e.target.classList.contains('q-up') && i > 0) [qs[i - 1], qs[i]] = [qs[i], qs[i - 1]];
    else if (e.target.classList.contains('q-down') && i < qs.length - 1) [qs[i + 1], qs[i]] = [qs[i], qs[i + 1]];
    else return;
    renderQuestions(); changed();
  });
  document.getElementById('addq').addEventListener('click', () => {
    let n = state.questions.length + 1; while (state.questions.some(q => q.id === `q${n}`)) n++;
    state.questions.push({ id: `q${n}`, label: '', type: 'short_text', required: true, options: [], knockout: null });
    renderQuestions(); changed(); qWrap.querySelector('.q:last-child .q-label')?.focus();
  });
  renderQuestions();

  // Status buttons
  function renderStatus() {
    const s = state.status, b = document.getElementById('statusbtns');
    b.innerHTML = s === 'open' ? '<button class="btn btn-ghost" data-s="closed">Close job</button>'
      : s === 'closed' ? '<button class="btn" data-s="open">Reopen</button>'
      : '<button class="btn" data-s="open">Publish</button>';
  }
  document.getElementById('statusbtns').addEventListener('click', async (e) => {
    const s = e.target.dataset.s; if (!s) return;
    state.status = s; await save(); location.reload();
  });
  renderStatus();

  // Saving
  function changed() { dirty = true; saveState.textContent = 'Unsaved changes…'; clearTimeout(timer); timer = setTimeout(save, 1500); }
  async function save() {
    if (saving) { timer = setTimeout(save, 500); return; }
    clearTimeout(timer); saving = true; saveState.textContent = 'Saving…';
    const body = { ...state, questions: state.questions.filter(q => q.label.trim()) };
    try {
      const r = await fetch(`/api/jobs/${job.id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || 'Save failed');
      dirty = false; state.slug = data.slug;
      saveState.textContent = `Saved ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
    } catch (err) { saveState.textContent = `⚠ ${err.message}`; }
    finally { saving = false; }
  }
  document.getElementById('save').addEventListener('click', save);
  document.addEventListener('keydown', (e) => { if ((e.ctrlKey || e.metaKey) && e.key === 's') { e.preventDefault(); save(); } });
  window.addEventListener('beforeunload', (e) => { if (dirty) { e.preventDefault(); e.returnValue = ''; } });
  document.getElementById('del').addEventListener('click', async () => {
    if (!confirm('Delete this job and all its applications? This cannot be undone.')) return;
    await fetch(`/api/jobs/${job.id}`, { method: 'DELETE' }); dirty = false; location.href = '/app';
  });
})();
