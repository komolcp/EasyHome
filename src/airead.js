// อ่านแบบจาก PDF ด้วย Claude API โดยตรงจากเบราว์เซอร์ ด้วย API key ของผู้ใช้ (key อยู่ในหน่วยความจำของแท็บนี้เท่านั้น)
// ลำดับ: คัดแผ่น → ถอดทีละงาน → ส่งเฉพาะบรรทัดที่ผิดกลับไปแก้ 1 รอบ · คำตอบถูกอ่านเป็นข้อมูล ไม่ถูกรันเป็นโค้ด
import { parseHouse, tidy, PART } from './importer.js';
import { PROMPT_PARTS, makePrompt, makeFixPrompt } from './aiprompts.js';

const SDK = 'https://cdn.jsdelivr.net/npm/@anthropic-ai/sdk@1.20.0/+esm';
// ดอลลาร์ต่อล้าน token: รับเข้า เขียนแคช อ่านแคช ส่งออก
export const MODELS = { 'claude-opus-5-5': { name: 'Claude Opus 5.5 (แม่นกว่า)', p: [4, 5, 0.2, 20] }, 'claude-sonnet-5-5': { name: 'Claude Sonnet 5.5 (ประหยัดกว่า)', p: [2, 2.5, 0.1, 10] } };
const MAX_SHEETS = 20, BATCH = 25;
const IDS = PROMPT_PARTS.map((p) => p.id);

const b64 = (blob) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result.slice(r.result.indexOf(',') + 1)); r.onerror = no; r.readAsDataURL(blob); });
const image = async (r) => ({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: await b64(r.blob) } });
const inner = (s) => { const f = [...s.matchAll(/```[^\n]*\n([\s\S]*?)```/g)].map((m) => m[1]); return f.length ? f.join('\n') : s; }; // ตัดคำบรรยายนอกกรอบโค้ด
const textOf = (m) => m.content.filter((b) => b.type === 'text').map((b) => b.text).join('\n');

// ประมาณค่าใช้จ่ายก่อนเริ่ม (ดอลลาร์)
export function guessCost(model, total, lists) {
  const p = MODELS[model].p, picked = IDS.reduce((a, d) => a + lists[d].length, 0), sort = picked ? 0 : total * 950 + 3000;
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

// get()/put(text) = อ่าน/เพิ่มข้อความในช่องข้อมูลบ้าน · step(msg) = ความคืบหน้า · spend(usd) = ค่าใช้จ่ายสะสม
export async function readPDF({ key, model, pages, signal, get, put, step, spend, onSorted, sdk }) {
  const A = await import(SDK).catch(() => { throw fail('โหลดตัวเชื่อม Claude API ไม่ได้ ต้องต่ออินเทอร์เน็ต'); });
  sdk?.(A);
  const client = new A.default({ apiKey: key, dangerouslyAllowBrowser: true, maxRetries: 3 }), rate = MODELS[model].p;
  let usd = 0;
  async function ask(body, label) {
    const s = client.beta.messages.stream({ model, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default', ...body }, { signal });
    let n = 0, last = 0; s.on('text', (t) => { n += t.length; if (Date.now() - last > 400) { last = Date.now(); step(`${label} · ได้รับแล้ว ${n.toLocaleString()} ตัวอักษร`); } });
    const r = await s.finalMessage(), u = r.usage;
    usd += ((u.input_tokens || 0) * rate[0] + (u.cache_creation_input_tokens || 0) * rate[1] + (u.cache_read_input_tokens || 0) * rate[2] + (u.output_tokens || 0) * rate[3]) / 1e6; spend(usd);
    if (r.stop_reason === 'refusal') throw fail(`AI ปฏิเสธการอ่านในขั้น ${label}`);
    if (r.stop_reason === 'max_tokens') throw fail(`คำตอบยาวเกินกำหนดในขั้น ${label} ลดจำนวนแผ่นของงานนี้แล้วลองใหม่`);
    return r;
  }

  // 1) คัดแผ่น เฉพาะเมื่อยังไม่ได้เลือก
  if (!IDS.some((d) => pages.list(d).length)) {
    const got = Object.fromEntries(IDS.map((d) => [d, []]));
    for (let a = 1; a <= pages.count; a += BATCH) {
      const b = Math.min(pages.count, a + BATCH - 1), content = []; step(`คัดแผ่น ${a}–${b} จาก ${pages.count}`);
      for (let i = a; i <= b; i++) { content.push({ type: 'text', text: `Page ${i}` }, await image(await pages.small(i))); signal.throwIfAborted(); }
      content.push({ type: 'text', text: `These are sheets of one Thai house drawing set. For each page that is needed to transcribe the house, give the disciplines it serves and its short Thai title. Choose the fewest sheets that hold the data:
- arch: floor plan with dimensions, door/window schedule, site plan, stair detail (about 2-4 sheets)
- roof: roof plan, one section or elevation showing roof levels and slope (1-3)
- struct: pile/footing plan, beam and slab plans, roof framing plan, tables or details of footing, column, beam, slab (3-8)
- elec: lighting plan, outlet plan, single-line diagram (2-3)
- san: plumbing plan, enlarged bathroom plan (1-3)
A page may serve several. Leave out covers, general notes, perspectives, accessories, standard details and bills of quantities.` });
      const r = await ask({ max_tokens: 16000, output_config: { effort: 'low', format: { type: 'json_schema', schema: { type: 'object', additionalProperties: false, required: ['pages'], properties: { pages: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['page', 'parts', 'title'], properties: { page: { type: 'integer' }, parts: { type: 'array', items: { type: 'string', enum: IDS } }, title: { type: 'string' } } } } } } } }, messages: [{ role: 'user', content }] }, `คัดแผ่น ${a}–${b}`);
      let j; try { j = JSON.parse(textOf(r)); } catch { throw fail('AI คัดแผ่นไม่สำเร็จ เลือกแผ่นเองในหน้าแผ่นแบบแล้วกดอีกครั้ง'); }
      for (const p of j.pages) if (p.page >= a && p.page <= b) { p.parts.forEach((d) => got[d]?.push(p.page)); pages.title(p.page, String(p.title).slice(0, 60)); }
    }
    for (const d of IDS) pages.set(d, got[d]);
    onSorted();
    if (!got.arch.length) throw fail('AI ไม่พบแปลนพื้นในไฟล์นี้ เลือกแผ่นสถาปัตย์เองแล้วกดอีกครั้ง');
  }

  // 2) ถอดทีละงาน สถาปัตย์ก่อน เพื่อให้งานอื่นใช้กริดเดียวกัน
  const run = IDS.filter((d) => pages.list(d).length);
  for (const [k, d] of run.entries()) {
    const l = pages.list(d), label = `${k + 1}/${run.length} ถอดงาน${PART[d]} (${l.length} แผ่น)`;
    if (l.length > MAX_SHEETS) throw fail(`งาน${PART[d]}เลือกไว้ ${l.length} แผ่น ใช้ได้ครั้งละไม่เกิน ${MAX_SHEETS} แผ่น`);
    step(`${label} · เตรียมภาพ`);
    const content = []; for (const i of l) { content.push({ type: 'text', text: `PDF page ${i}` }, await image(await pages.full(i))); signal.throwIfAborted(); }
    content.at(-1).cache_control = { type: 'ephemeral' }; content.push({ type: 'text', text: makePrompt(d, get()) });
    const messages = [{ role: 'user', content }], call = (lb) => ask({ max_tokens: 64000, output_config: { effort: 'high' }, messages }, lb);
    step(`${label} · AI กำลังอ่าน`);
    const r = await call(label), ans = inner(textOf(r));
    if (!new RegExp(`=\\s*${d}`, 'i').test(ans)) throw fail(`AI ไม่ได้ส่งข้อมูลงาน${PART[d]}กลับมา ลองเลือกแผ่นใหม่`);
    put(ans);
    const bad = blockIssues(get(), d);
    if (bad.length) {
      messages.push({ role: 'assistant', content: r.content }, { role: 'user', content: makeFixPrompt(get(), bad) });
      put(inner(textOf(await call(`${label} · แก้ ${bad.length} จุด`))));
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
