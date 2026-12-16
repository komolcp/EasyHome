// อ่านแบบจาก PDF ด้วย Gemini หรือ Claude API โดยตรงจากเบราว์เซอร์ ด้วย API key ของผู้ใช้ (key อยู่ในหน่วยความจำของแท็บนี้เท่านั้น)
// ลำดับ: คัดแผ่น → ถอดทีละงาน → ส่งเฉพาะบรรทัดที่ผิดกลับไปแก้ 1 รอบ · คำตอบถูกอ่านเป็นข้อมูล ไม่ถูกรันเป็นโค้ด
import { parseHouse, tidy, PART, rescalePlan } from './importer.js';
import { PROMPT_PARTS, makePrompt, makeFixPrompt } from './aiprompts.js';

const GEMINI = 'https://generativelanguage.googleapis.com/v1beta/interactions', GEMINI_MAX = 19e6; // คำขอหนึ่งครั้งของ Gemini ไม่เกิน 20 MB
const SDK = 'https://cdn.jsdelivr.net/npm/@anthropic-ai/sdk@1.20.0/+esm';
export const PROVIDERS = {
  gemini: { name: 'Gemini', hold: 'AIza... หรือ AQ...', bad: /^sk-/, note: 'โควตาฟรีจำกัดจำนวนครั้งต่อนาทีและต่อวัน ถ้าหมดกลางทาง ข้อมูลที่อ่านแล้วยังอยู่และทำต่อได้ ในรุ่นฟรี Google ใช้ภาพแบบและคำตอบพัฒนาบริการ และอาจมีคนอ่าน <b>อย่าส่งแบบที่เป็นความลับหรือมีข้อมูลส่วนตัว</b> ถ้าโปรเจกต์ของ key เปิดการเรียกเก็บเงินไว้ จะคิดเงินตามราคาของ Google ผู้ใช้ต้องอายุ 18 ปีขึ้นไป สร้าง key ฟรีได้ที่ <a href="https://aistudio.google.com/api-keys" target="_blank" rel="noopener">aistudio.google.com</a>' },
  claude: { name: 'Claude', hold: 'sk-ant-...', bad: /^(AIza|AQ\.)/, note: 'ภาพแผ่นแบบส่งตรงไป Anthropic และคิดเงินกับบัญชีของคุณ สร้าง key ได้ที่ <a href="https://platform.claude.com/" target="_blank" rel="noopener">platform.claude.com</a>' },
};
// ดอลลาร์ต่อล้าน token: รับเข้า เขียนแคช อ่านแคช ส่งออก · ไม่มี p = ใช้โควตาฟรีได้
export const MODELS = { 'gemini-4-hydrogen': { name: 'Gemini 4 Hydrogen (มีโควตาฟรี)', by: 'gemini' }, 'gemini-3.8-flash': { name: 'Gemini 3.8 Flash (มีโควตาฟรี สำรอง)', by: 'gemini' }, 'claude-opus-5-5': { name: 'Claude Opus 5.5 (เสียเงิน แม่นกว่า)', by: 'claude', p: [4, 5, 0.2, 20] }, 'claude-sonnet-5-5': { name: 'Claude Sonnet 5.5 (เสียเงิน ประหยัดกว่า)', by: 'claude', p: [2, 2.5, 0.1, 10] } };
const MAX_SHEETS = 20, BATCH = 25;
const IDS = PROMPT_PARTS.map((p) => p.id);

const b64 = (blob) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result.slice(r.result.indexOf(',') + 1)); r.onerror = no; r.readAsDataURL(blob); });
const image = async (r) => ({ jpeg: await b64(r.blob) });
const inner = (s) => { const f = [...s.matchAll(/```[^\n]*\n([\s\S]*?)```/g)].map((m) => m[1]); return f.length ? f.join('\n') : s; }; // ตัดคำบรรยายนอกกรอบโค้ด

// ประมาณค่าใช้จ่ายก่อนเริ่ม (ดอลลาร์)
export function guessCost(model, total, lists) {
  const p = MODELS[model].p; if (!p) return 0;
  const picked = IDS.reduce((a, d) => a + lists[d].length, 0), sort = picked ? 0 : total * 950 + 3000;
  return ((sort + (picked || 16) * 4784 * 1.3 + 15000) * p[0] + 45000 * p[3]) / 1e6;
}

export function friendly(e, A) {
  if (e?.friendly) return e.message;
  if (A) {
    if (e instanceof A.APIUserAbortError) return 'หยุดแล้ว ข้อมูลที่อ่านเสร็จยังอยู่';
    if (e instanceof A.AuthenticationError) return 'API key ไม่ถูกต้องหรือหมดอายุ';
    if (e instanceof A.PermissionDeniedError) return 'API key นี้ไม่มีสิทธิ์ใช้โมเดลที่เลือก';
    if (e instanceof A.RateLimitError) return 'เรียกใช้เกินอัตราที่กำหนด รอสักครู่แล้วกดใหม่';
    if (e instanceof A.APIConnectionError) return 'ต่อ Anthropic API ไม่ได้ ตรวจอินเทอร์เน็ต';
    if (e instanceof A.APIError) return `Anthropic API ตอบผิดพลาด ${e.status || ''}: ${e.error?.error?.message || e.message}`;
  }
  return e?.message || String(e);
}
const fail = (msg) => Object.assign(new Error(msg), { friendly: true });

// ---------- ตัวเชื่อมแต่ละค่าย ----------
// chat = [{ role:'user', parts:[{text}|{jpeg}] } | { role:'ai', raw }] · คืน { text, raw, usd }
async function claude({ key, model, signal, sdk }) {
  const A = await import(SDK).catch(() => { throw fail('โหลดตัวเชื่อม Claude API ไม่ได้ ต้องต่ออินเทอร์เน็ต'); });
  sdk?.(A);
  const client = new A.default({ apiKey: key, dangerouslyAllowBrowser: true, maxRetries: 3 }), rate = MODELS[model].p;
  return async ({ chat, effort, schema, label, onText }) => {
    const messages = chat.map((m) => {
      if (m.role === 'ai') return { role: 'assistant', content: m.raw };
      const content = m.parts.map((x) => (x.jpeg ? { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: x.jpeg } } : { type: 'text', text: x.text })), last = content.filter((x) => x.type === 'image').at(-1);
      if (last && !schema) last.cache_control = { type: 'ephemeral' };
      return { role: 'user', content };
    });
    const s = client.beta.messages.stream({ model, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default', max_tokens: schema ? 16000 : 64000, output_config: { effort, ...(schema && { format: { type: 'json_schema', schema } }) }, messages }, { signal });
    s.on('text', onText);
    const r = await s.finalMessage(), u = r.usage, usd = ((u.input_tokens || 0) * rate[0] + (u.cache_creation_input_tokens || 0) * rate[1] + (u.cache_read_input_tokens || 0) * rate[2] + (u.output_tokens || 0) * rate[3]) / 1e6;
    if (r.stop_reason === 'refusal') throw Object.assign(fail(`AI ปฏิเสธการอ่านในขั้น ${label}`), { usd });
    if (r.stop_reason === 'max_tokens') throw Object.assign(fail(TOO_LONG(label)), { usd });
    return { text: r.content.filter((b) => b.type === 'text').map((b) => b.text).join('\n'), raw: r.content, usd };
  };
}
const TOO_LONG = (label) => `คำตอบยาวเกินกำหนดในขั้น ${label} ลดจำนวนแผ่นของงานนี้แล้วลองใหม่`;
const wait = (s, signal) => new Promise((ok, no) => { const stop = () => { clearTimeout(t); no(signal.reason); }, t = setTimeout(() => { signal.removeEventListener('abort', stop); ok(); }, s * 1000); signal.addEventListener('abort', stop, { once: true }); });

async function gemini({ key, model, signal, step }) {
  return async ({ chat, effort, schema, label, onText }) => {
    const input = chat.flatMap((m) => (m.role === 'ai' ? m.raw : [{ type: 'user_input', content: m.parts.map((x) => (x.jpeg ? { type: 'image', data: x.jpeg, mime_type: 'image/jpeg', resolution: schema ? 'high' : 'ultra_high' } : { type: 'text', text: x.text })) }]));
    const body = JSON.stringify({ model, input, store: false, stream: true, generation_config: { thinking_level: effort, max_output_tokens: 65536 }, ...(schema && { response_format: { type: 'text', mime_type: 'application/json', schema } }) });
    if (body.length > GEMINI_MAX) throw fail(`ภาพในขั้น ${label} รวมกันใหญ่เกิน 20 MB ลดจำนวนแผ่นแล้วลองใหม่`);
    for (let n = 1; ; n++) {
      let r;
      try { r = await fetch(GEMINI, { method: 'POST', signal, headers: { 'content-type': 'application/json', 'x-goog-api-key': key }, body }); } catch (e) { signal.throwIfAborted(); throw fail('ต่อ Gemini API ไม่ได้ ตรวจอินเทอร์เน็ต'); }
      if (!r.ok) {
        const j = await r.json().catch(() => ({})), e = (Array.isArray(j) ? j[0] : j)?.error || {}, all = JSON.stringify(e);
        if (/API_KEY|API key/i.test(all) || r.status === 401) throw fail('Gemini API key ไม่ถูกต้องหรือหมดอายุ');
        if (r.status === 403) throw fail('Gemini API key นี้ไม่มีสิทธิ์ใช้งาน หรือโปรเจกต์ยังไม่ผ่านการยืนยันใน Google AI Studio');
        if (r.status === 429 && /per ?day/i.test(all)) throw fail('โควตาฟรีของโมเดลนี้หมดสำหรับวันนี้ ลองโมเดล Gemini อีกตัว หรือทำต่อพรุ่งนี้ งานที่อ่านเสร็จยังอยู่');
        if ((r.status === 429 || r.status >= 500) && n < 5) { const s = Math.min(90, Math.ceil(+(all.match(/retry ?(?:Delay"?:|in) ?"?([\d.]+)/i)?.[1] || 0) + 1) || 1), w = Math.max(s, 8 * 2 ** (n - 1)); step(`${label} · ${r.status === 429 ? 'เกินโควตาต่อนาที' : 'Gemini ไม่ว่าง'} รอ ${w} วินาทีแล้วลองใหม่`); await wait(w, signal); continue; }
        throw fail(r.status === 429 ? 'เกินโควตา Gemini รอสักครู่แล้วกดใหม่ งานที่อ่านเสร็จยังอยู่' : `Gemini API ตอบผิดพลาด ${r.status}: ${e.message || ''}`);
      }
      // อ่านคำตอบแบบทยอยส่ง (SSE)
      const steps = [], dec = new TextDecoder(), rd = r.body.getReader(); let buf = '', status = '', err = null;
      const line = (l) => {
        if (!l.startsWith('data:')) return; let d; try { d = JSON.parse(l.slice(5)); } catch { return; }
        if (d.event_type === 'step.start') steps[d.index] = { type: d.step.type, ...(d.step.signature && { signature: d.step.signature }), t: '' };
        if (d.event_type === 'step.delta' && steps[d.index]) { const x = d.delta, s = steps[d.index]; if (x.type === 'thought_signature') s.signature = x.signature; else if (s.type === 'model_output' && typeof x.text === 'string') { s.t += x.text; onText(x.text); } }
        if (d.event_type === 'interaction.completed') status = d.interaction?.status || 'completed';
        if (d.event_type === 'error') err = d.error || {};
      };
      try { for (;;) { const { done, value } = await rd.read(); buf += done ? dec.decode() : dec.decode(value, { stream: true }); const L = buf.split(/\r?\n/); buf = done ? '' : L.pop(); L.forEach(line); if (done) break; } } catch (e) { signal.throwIfAborted(); throw fail('การเชื่อมต่อ Gemini หลุดกลางคัน กดอ่านใหม่ได้ งานที่อ่านเสร็จยังอยู่'); }
      if (err) throw fail(`Gemini หยุดกลางคันในขั้น ${label}: ${err.message || err.code || ''}`);
      if (status === 'incomplete') throw fail(TOO_LONG(label));
      const text = steps.filter((s) => s?.type === 'model_output').map((s) => s.t).join('\n');
      if (status !== 'completed' || !text.trim()) throw fail(`Gemini ไม่ส่งคำตอบในขั้น ${label} ลองใหม่หรือเปลี่ยนแผ่น`);
      return { text, raw: steps.filter((s) => s && (s.type === 'model_output' || s.signature)).map((s) => (s.type === 'model_output' ? { type: s.type, content: [{ type: 'text', text: s.t }] } : { type: s.type, signature: s.signature })), usd: 0 };
    }
  };
}

// get()/put(text) = อ่าน/เพิ่มข้อความในช่องข้อมูลบ้าน · step(msg) = ความคืบหน้า · spend(usd) = ค่าใช้จ่ายสะสม
export async function readPDF({ key, model, pages, signal, get, put, step, spend, onSorted, sdk, skip = [] }) {
  const send = await (MODELS[model].by === 'gemini' ? gemini : claude)({ key, model, signal, sdk, step });
  let usd = 0;
  async function ask(o) {
    let n = 0, last = 0;
    const onText = (t) => { n += t.length; if (Date.now() - last > 400) { last = Date.now(); step(`${o.label} · ได้รับแล้ว ${n.toLocaleString()} ตัวอักษร`); } };
    try { const r = await send({ ...o, onText }); usd += r.usd; if (usd) spend(usd); return r; } catch (e) { if (e?.usd) spend(usd += e.usd); throw e; }
  }

  // 1) คัดแผ่น เฉพาะเมื่อยังไม่ได้เลือก
  if (!IDS.some((d) => pages.list(d).length)) {
    const got = Object.fromEntries(IDS.map((d) => [d, []]));
    for (let a = 1; a <= pages.count; a += BATCH) {
      const b = Math.min(pages.count, a + BATCH - 1), content = []; step(`คัดแผ่น ${a}–${b} จาก ${pages.count}`);
      for (let i = a; i <= b; i++) { content.push({ text: `Page ${i}` }, await image(await pages.small(i))); signal.throwIfAborted(); }
      content.push({ text: `These are sheets of one Thai house drawing set. For each page that is needed to transcribe the house, give the disciplines it serves and its short Thai title. Choose the fewest sheets that hold the data:
- arch: floor plan with dimensions, door/window schedule, site plan, stair detail (about 2-4 sheets)
- roof: roof plan, one section or elevation showing roof levels and slope (1-3). If there is no roof plan or section, choose the best perspective picture (it also gives the colours)
- struct: pile/footing plan, beam and slab plans, roof framing plan, tables or details of footing, column, beam, slab (3-8)
- elec: lighting plan, outlet plan, single-line diagram (2-3)
- san: plumbing plan, enlarged bathroom plan (1-3)
A page may serve several. Leave out covers, general notes, accessories, standard details and bills of quantities, and leave out perspectives when a roof plan or section exists. A brochure page that has both a floor plan and a perspective serves arch and roof.` });
      const r = await ask({ label: `คัดแผ่น ${a}–${b}`, effort: 'low', schema: { type: 'object', additionalProperties: false, required: ['pages'], properties: { pages: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['page', 'parts', 'title'], properties: { page: { type: 'integer' }, parts: { type: 'array', items: { type: 'string', enum: IDS } }, title: { type: 'string' } } } } } }, chat: [{ role: 'user', parts: content }] });
      let j; try { j = JSON.parse(inner(r.text)); } catch { throw fail('AI คัดแผ่นไม่สำเร็จ เลือกแผ่นเองในหน้าแผ่นแบบแล้วกดอีกครั้ง'); }
      for (const p of j.pages) if (p.page >= a && p.page <= b) { p.parts.forEach((d) => got[d]?.push(p.page)); pages.title(p.page, String(p.title).slice(0, 60)); }
    }
    for (const d of IDS) pages.set(d, got[d]);
    onSorted();
    if (!got.arch.length) throw fail('AI ไม่พบแปลนพื้นในไฟล์นี้ เลือกแผ่นสถาปัตย์เองแล้วกดอีกครั้ง');
  }

  // 2) ถอดทีละงาน สถาปัตย์ก่อน เพื่อให้งานอื่นใช้กริดเดียวกัน
  const run = IDS.filter((d) => pages.list(d).length && !skip.includes(d));
  for (const [k, d] of run.entries()) {
    const l = pages.list(d), label = `${k + 1}/${run.length} ถอดงาน${PART[d]} (${l.length} แผ่น)`;
    if (l.length > MAX_SHEETS) throw fail(`งาน${PART[d]}เลือกไว้ ${l.length} แผ่น ใช้ได้ครั้งละไม่เกิน ${MAX_SHEETS} แผ่น`);
    step(`${label} · เตรียมภาพ`);
    const content = []; for (const i of l) { content.push({ text: `PDF page ${i}` }, await image(await pages.full(i))); signal.throwIfAborted(); }
    content.push({ text: makePrompt(d, get()) });
    const chat = [{ role: 'user', parts: content }], call = (lb) => ask({ label: lb, effort: 'high', chat });
    step(`${label} · AI กำลังอ่าน`);
    const r = await call(label); let ans = inner(r.text);
    if (d === 'arch') { const k = parseHouse(tidy(ans)).issues.find((x) => x.scale)?.scale; if (k) { ans = rescalePlan(tidy(ans), k); step(`${label} · ปรับมาตราส่วนแปลน x${k} ตามขนาดห้องที่เขียนในแบบ`); } }
    if (!new RegExp(`=\\s*${d}`, 'i').test(ans)) throw fail(`AI ไม่ได้ส่งข้อมูลงาน${PART[d]}กลับมา ลองเลือกแผ่นใหม่`);
    put(ans);
    const bad = blockIssues(get(), d);
    if (bad.length) {
      chat.push({ role: 'ai', raw: r.raw }, { role: 'user', parts: [{ text: makeFixPrompt(get(), bad) }] });
      put(inner((await call(`${label} · แก้ ${bad.length} จุด`)).text));
    }
  }
  return usd;
}

// ข้อผิดพลาดเฉพาะบรรทัดของงานนั้น
export function blockIssues(text, d) {
  const t = tidy(text), L = t.split('\n'), a = L.findIndex((s) => s.trim().toUpperCase().startsWith('=' + d.toUpperCase())); if (a < 0) return [];
  let b = L.findIndex((s, i) => i > a && s.trim().startsWith('=')); if (b < 0) b = L.length;
  return parseHouse(t).issues.filter((x) => x.line > a && x.line <= b);
}
