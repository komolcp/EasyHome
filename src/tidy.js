// จัดตัวอักษรในแบบ: ขยายตัวที่เล็กเกินอ่าน ย้ายตัวที่ซ้อนกันหรือทับเส้น และใส่ขอบขาวรอบตัวอักษร
// ทำกับ SVG ที่วาดเสร็จแล้ว จึงใช้ได้กับทุกแผ่นและแปลนบนจอ
const FS = { 't-room': 0.28, 't-small': 0.18, 't-dim': 0.22, 't-grid': 0.36, 't-tag': 0.18 }, NS = 'http://www.w3.org/2000/svg';
let ctx = null; const memo = new Map();
const widthOf = (s, bold) => { const k = (bold ? 'b' : 'n') + s; let w = memo.get(k); if (w === undefined) { ctx ||= document.createElement('canvas').getContext('2d'); ctx.font = `${bold ? 600 : 400} 100px Sarabun, Tahoma, sans-serif`; w = ctx.measureText(s).width / 100; if (memo.size > 6000) memo.clear(); memo.set(k, w); } return w; };
const num = (e, k) => +e.getAttribute(k) || 0;
// ความยาวเส้นที่อยู่ในกล่อง
function inside(s, b) {
  let t0 = 0, t1 = 1; const dx = s[2] - s[0], dy = s[3] - s[1];
  for (const [p, q] of [[-dx, s[0] - b[0]], [dx, b[2] - s[0]], [-dy, s[1] - b[1]], [dy, b[3] - s[1]]]) { if (Math.abs(p) < 1e-12) { if (q < 0) return 0; } else { const r = q / p; if (p < 0) { if (r > t1) return 0; if (r > t0) t0 = r; } else { if (r < t0) return 0; if (r < t1) t1 = r; } } }
  return Math.hypot(dx, dy) * (t1 - t0);
}
const over = (a, b) => Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
const ptsOf = (e) => { const v = (e.getAttribute('points') || '').trim().split(/[\s,]+/).map(Number), o = []; for (let i = 0; i + 1 < v.length; i += 2) o.push([v[i], v[i + 1]]); return o; };
const inPoly = (x, y, P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if (P[i][1] > y !== P[j][1] > y && x < ((P[j][0] - P[i][0]) * (y - P[i][1])) / (P[j][1] - P[i][1]) + P[i][0]) c = !c; return c; };

export function tidy(svg, { min = 0.18, keepGhost = false, grow = false } = {}) {
  const segs = [], shapes = [], texts = [], rooms = new Map(), faint = new Map();
  const isFaint = (e) => { const p = e.parentNode; if (!p || p === svg) return false; let v = faint.get(p); if (v === undefined) { v = (p.hasAttribute('opacity') && +p.getAttribute('opacity') < 0.7) || isFaint(p); faint.set(p, v); } return v; };
  for (const e of svg.querySelectorAll('line,polyline,polygon,path,circle,text')) {
    if (e.closest('defs,marker,pattern,#ov')) continue; const t = e.tagName, soft = isFaint(e);
    if (t === 'text') { texts.push({ e, soft }); continue; }
    const st = e.getAttribute('stroke'), sw = e.getAttribute('stroke-width'), on = st && st !== 'none' && st !== 'transparent' && sw !== '0', fill = e.getAttribute('fill'), w = soft ? 0.12 : /^(14 4|7 4)/.test(e.getAttribute('stroke-dasharray') || '') ? 0.45 : 1, add = (a, b) => { if (on) segs.push([a[0], a[1], b[0], b[1], w]); };
    if (t === 'line') add([num(e, 'x1'), num(e, 'y1')], [num(e, 'x2'), num(e, 'y2')]);
    else if (t === 'circle') { const c = [num(e, 'cx'), num(e, 'cy')], r = num(e, 'r'); if (r < 0.75 && on) shapes.push({ e, soft, c, r, box: [c[0] - r, c[1] - r, c[0] + r, c[1] + r] }); if (r >= 0.05) { let p = null; for (let i = 0; i <= 12; i++) { const q = [c[0] + r * Math.cos(i * 0.5236), c[1] + r * Math.sin(i * 0.5236)]; if (p) add(p, q); p = q; } } }
    else if (t === 'path') { let p = null; for (const m of (e.getAttribute('d') || '').matchAll(/([MLA])([^MLAZz]*)/g)) { const v = m[2].trim().split(/[\s,]+/).map(Number), q = v.slice(-2); if (q.length < 2 || q.some(Number.isNaN)) continue; if (m[1] !== 'M' && p) { if (m[1] === 'A') { const r = v[0], L = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, h = r - Math.sqrt(Math.max(0, r * r - (L * L) / 4)), s = v[4] ? 1 : -1, c = [(p[0] + q[0]) / 2 + (s * h * (q[1] - p[1])) / L, (p[1] + q[1]) / 2 - (s * h * (q[0] - p[0])) / L]; add(p, c); add(c, q); } else add(p, q); } p = q; } }
    else { const P = ptsOf(e); if (P.length < 2) continue; if (e.dataset.kind === 'room') { rooms.set(e.dataset.id, P); continue; } for (let i = 1; i < P.length; i++) add(P[i - 1], P[i]); if (t === 'polygon') { add(P.at(-1), P[0]); const xs = P.map((q) => q[0]), ys = P.map((q) => q[1]), b = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]; if (P.length > 4 && b[2] - b[0] < 1.5 && fill && !['none', 'transparent'].includes(fill)) shapes.push({ e, soft, c: [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2], r: (b[3] - b[1]) / 2, box: b }); } }
  }
  if (!texts.length) return;
  // ขนาดและกล่องของตัวอักษร
  const T = [];
  for (const { e, soft } of texts) {
    const s = e.textContent, cls = e.getAttribute('class') || '', fs0 = parseFloat(e.style.fontSize) || FS[cls] || 0.2, bold = +e.style.fontWeight >= 600 || /t-(room|grid|tag)/.test(cls), rot = -(+(e.getAttribute('transform')?.match(/rotate\((-?[\d.]+)/)?.[1] || 0)), x = num(e, 'x'), y = num(e, 'y');
    if (!s.trim() || fs0 > 1.2) continue; const t = { e, s, cls, soft, bold, rot, x, y, h: fs0, an: e.getAttribute('text-anchor') || 'start', w1: widthOf(s, bold) };
    t.vert = Math.abs(Math.abs(rot) - 90) < 1; t.skew = Math.abs(rot) > 1 && !t.vert;
    t.box = (dx = 0, dy = 0, h = t.h) => { const w = t.w1 * h, a = t.an === 'middle' ? -w / 2 : t.an === 'end' ? -w : 0, u = t.y + dy, v = t.x + dx; return t.vert ? (rot > 0 ? [v - h * 0.8, u - a - w, v + h * 0.22, u - a] : [v - h * 0.22, u + a, v + h * 0.8, u + a + w]) : [v + a, u - h * 0.8, v + a + w, u + h * 0.22]; };
    const b = t.box(), cx = (b[0] + b[2]) / 2, cy = (b[1] + b[3]) / 2; const own = e.closest('[data-kind]'); t.in = own?.dataset.kind === 'furn' ? undefined : shapes.find((q) => q.soft === soft && (q.e.closest('[data-kind]') === own || !q.e.closest('[data-kind=opening]')) && Math.hypot(q.c[0] - cx, q.c[1] - cy) < q.r * 0.75 && Math.max(b[2] - b[0], b[3] - b[1]) < q.r * 2.1);
    T.push(t);
  }
  const placed = [], put = (b, w = 1) => placed.push([...b, w]);
  // ป้ายในวงกลม: ตัวอักษรอยู่กับวง · ป้ายประตูหน้าต่างย้ายได้ทั้งวง
  const loose = []; const set = (t, h) => { t.h = h; t.big = true; };
  for (const t of T) {
    if (!t.in) { if (t.h < min && !t.soft) set(t, min); loose.push(t); continue; }
    const q = t.in, room = q.r * (q.e.tagName === 'polygon' ? 1.5 : 1.6), most = Math.min(q.r * 1.15, room / t.w1); if (t.h < min && most > t.h) { const h = Math.min(min, most), mid = t.vert ? 0 : (h - t.h) * 0.29; set(t, h); t.y += mid; }
    if (t.h < min * 0.99 && !q.soft && !q.k && q.e.getAttribute('fill') === '#fff') { const k = Math.min(1.45, min / t.h), mid = t.vert ? 0 : t.h * (k - 1) * 0.29; q.k = k; q.r0 = q.r; q.r *= k; q.box = [q.c[0] - q.r, q.c[1] - q.r, q.c[0] + q.r, q.c[1] + q.r]; set(t, t.h * k); t.y += mid; } // วงเล็กไป: ขยายวงพร้อมตัวอักษร
    const g = t.e.closest('[data-kind=opening]'); if (g && !q.tag) { q.tag = t; t.tag = q; loose.push(t); } else if (!q.soft) put(q.box, 3);
  }
  // ชื่อห้องกับพื้นที่เป็นก้อนเดียวกัน
  for (let i = 0; i < loose.length; i++) { const a = loose[i], b = loose[i + 1]; if (a.cls === 't-room' && b?.cls === 't-small' && a.e.nextElementSibling === b.e) { a.sub = b; b.skip = true; } }
  const isDim = (t) => t.cls === 't-dim' || /^[\d.,]+$/.test(t.s), rank = (t) => (t.soft ? 9 : t.tag ? 2 : t.cls === 't-room' || t.sub ? 3 : isDim(t) ? 1 : 2.5);
  const list = loose.filter((t) => !t.skip).sort((a, b) => rank(a) - rank(b) || b.h - a.h), kill = [];
  const blockOf = (t, dx, dy, k = 1) => { if (t.tag) { const q = t.tag.box; return [q[0] + dx, q[1] + dy, q[2] + dx, q[3] + dy]; } const b = t.box(dx, dy, t.h * k); if (t.sub) { const c = t.sub.box(dx + t.x - t.sub.x, dy + t.y + t.h * 0.95 * k - t.sub.y + t.sub.h * 0.25, t.sub.h); return [Math.min(b[0], c[0]), b[1], Math.max(b[2], c[2]), c[3]]; } return b; };
  for (const t of list) {
    const b0 = blockOf(t, 0, 0), reach = t.sub || t.cls === 't-room' ? 4 : 1.4 + t.h * 3, cx = (b0[0] + b0[2]) / 2, cy = (b0[1] + b0[3]) / 2, ext = Math.max(b0[2] - b0[0], b0[3] - b0[1]) / 2 + reach, near = segs.filter((s) => Math.min(s[0], s[2]) < cx + ext && Math.max(s[0], s[2]) > cx - ext && Math.min(s[1], s[3]) < cy + ext && Math.max(s[1], s[3]) > cy - ext), blk = placed.filter((p) => p[0] < cx + ext && p[2] > cx - ext && p[1] < cy + ext && p[3] > cy - ext);
    const own = t.tag ? new Set() : null; if (own) { const q = t.tag, r0 = q.r0 || q.r; for (const s of near) if (Math.abs(Math.hypot(s[0] - q.c[0], s[1] - q.c[1]) - r0) < 0.03 && Math.abs(Math.hypot(s[2] - q.c[0], s[3] - q.c[1]) - r0) < 0.03) own.add(s); }
    const room = t.sub || t.cls === 't-room' ? [...rooms.values()].find((P) => inPoly(t.x, t.y, P)) : null, H = t.tag ? t.tag.r * 2 : t.h;
    const cost = (dx, dy, k = 1) => { const b = blockOf(t, dx, dy, k), p = 0.02, B = [b[0] - p, b[1] - p, b[2] + p, b[3] + p]; let c = 0; for (const q of blk) { const o = over(B, q); if (o > 1e-5) c += (3 + (o / (H * H)) * 6) * q[4]; } for (const s of near) if (!own?.has(s)) { const L = inside(s, B); if (L > 0.01) c += Math.min(2.2, 0.35 + L / H) * s[4]; } if (room) for (const q of [[b[0], b[1]], [b[2], b[1]], [b[2], b[3]], [b[0], b[3]]]) if (!inPoly(q[0], q[1], room)) c += 1.5; return c; };
    if (t.skew) { put(t.box(), 0.4); continue; }
    let best = [cost(0, 0), 0, 0, 1]; const seek = () => {
    const tryAt = (dx, dy, extra = 0, k = 1) => { const c = cost(dx, dy, k) + (Math.hypot(dx, dy) / H) * (room ? 0.05 : 0.22) + extra; if (c < best[0] - 0.05) best = [c, dx, dy, k]; };
    if (best[0] > 0.1) {
      if (room) { const xs = room.map((q) => q[0]), ys = room.map((q) => q[1]), n = 9; for (const k of [1, 0.85]) for (let i = 1; i < n; i++) for (let j = 1; j < n; j++) tryAt(Math.min(...xs) + ((Math.max(...xs) - Math.min(...xs)) * i) / n - t.x, Math.min(...ys) + ((Math.max(...ys) - Math.min(...ys)) * j) / n - t.y, k < 1 ? 0.6 : 0, k); }
      else if (isDim(t) || t.vert) { // ตัวเลขระยะ: เลื่อนออกตั้งฉากกับเส้นก่อน แล้วค่อยเลื่อนตามแนว
        for (const a of [0, 1.25, -1.25, 2.3, -2.3, 3.4, -3.4]) for (const u of [0, 0.7, -0.7, 1.4, -1.4]) { const A = a * H, U = u * (t.w1 * t.h * 0.6 + 0.04); t.vert ? tryAt(A, U, u ? 0.25 : 0) : tryAt(U, A, u ? 0.25 : 0); } }
      else for (const r of t.tag ? [0.4, 0.75, 1.1, 1.6, 2.2] : [0.5, 1, 1.5, 2.2, 3]) for (let i = 0; i < 12; i++) { const a = (i * Math.PI) / 6, wide = t.tag ? 1 : Math.max(1, Math.min(2.4, (t.w1 * 0.5))); tryAt(Math.cos(a) * r * H * wide, Math.sin(a) * r * H); }
    } };
    seek();
    if (grow && t.sub && best[0] > 1.6) { t.sub.e.remove(); t.sub = null; best = [cost(0, 0), 0, 0, 1]; seek(); } // ห้องเล็กมาก: เหลือแต่ชื่อ พื้นที่และระดับดูจากตารางข้างแบบ
    const [c, dx, dy, k] = best, B = blockOf(t, dx, dy, k);
    if (t.soft && !keepGhost && (c > 0.9 || dx || dy)) { kill.push(t); if (t.tag) kill.push(t.tag); if (t.sub) kill.push(t.sub); continue; } // ตัวอักษรพื้นหลังจาง: ชนของจริงให้ตัดทิ้ง
    if (t.sub) { t.sub.x = t.x + dx; t.sub.y = t.y + dy + t.h * 0.95 * k + t.sub.h * 0.02; t.sub.moved = true; }
    if (k !== 1) set(t, t.h * k); if (dx || dy) { t.x += dx; t.y += dy; t.moved = true; if (t.tag) t.tag.shift = [dx, dy]; } put(B, t.soft ? 0.3 : 1);
  }
  for (const t of kill) t.e.remove();
  // เขียนกลับ: ตัวอักษรอยู่บนสุดเสมอ พร้อมขอบขาวกันเส้นทับ
  const top = document.createElementNS(NS, 'g'); const hold = (e) => { const g = e.closest('[data-kind]'); if (!g || g === e) return top; const w = g.cloneNode(false); top.append(w); return w; };
  for (const t of T) {
    const e = t.e; if (!e.parentNode) continue;
    const f = (v) => +v.toFixed(3); e.setAttribute('x', f(t.x)); e.setAttribute('y', f(t.y)); if (t.rot) e.setAttribute('transform', `rotate(${-t.rot} ${f(t.x)} ${f(t.y)})`); if (t.big) e.style.fontSize = `${f(t.h)}px`;
    if (t.soft) continue; const q = t.in, box = hold(e);
    if (q && !q.done) { q.done = true; if (q.shift || q.k) { const [a, b] = q.shift || [0, 0], k = q.k || 1; q.e.setAttribute('transform', `translate(${f(a + q.c[0] * (1 - k))} ${f(b + q.c[1] * (1 - k))}) scale(${f(k)})`); } if (q.tag || q.e.getAttribute('fill') === '#fff') box.append(q.e); }
    if (!q && !e.hasAttribute('stroke')) { e.setAttribute('stroke', '#fff'); e.setAttribute('stroke-width', f(t.h * 0.26)); e.setAttribute('stroke-linejoin', 'round'); e.setAttribute('paint-order', 'stroke'); }
    box.append(e);
  }
  // ตัวอักษรที่ล้นขอบรูป: ขยายกรอบรูปออกให้เห็นครบ (มาตราส่วนคงเดิม)
  if (grow) {
    const V = svg.getAttribute('viewBox').split(/\s+/).map(Number), was = [V[2], V[3]]; let [x0, y0, x1, y1] = [V[0], V[1], V[0] + V[2], V[1] + V[3]];
    for (const t of T) if (t.e.parentNode && !t.soft) { const b = t.box(); if (b[0] > V[0] + V[2] || b[2] < V[0] || b[1] > V[1] + V[3] || b[3] < V[1]) continue; x0 = Math.min(x0, b[0] - 0.02); x1 = Math.max(x1, b[2] + 0.02); y0 = Math.min(y0, b[1]); y1 = Math.max(y1, b[3]); }
    if (x1 - x0 > was[0] + 1e-6 || y1 - y0 > was[1] + 1e-6) { svg.setAttribute('viewBox', `${x0} ${y0} ${x1 - x0} ${y1 - y0}`); svg.style.width = `${(parseFloat(svg.style.width) * (x1 - x0)) / was[0]}mm`; svg.style.height = `${(parseFloat(svg.style.height) * (y1 - y0)) / was[1]}mm`; }
  }
  const ov = svg.querySelector('#ov'); ov ? svg.insertBefore(top, ov) : svg.append(top);
}

// จัดทุกรูปที่มีมาตราส่วนใน HTML ของแผ่นแบบ · mm = ขนาดตัวอักษรเล็กสุดบนกระดาษ
export function tidyHTML(html, mm = 2.1) {
  return html.replace(/<figure>[\s\S]*?<\/figure>/g, (f) => {
    const n = +(f.match(/มาตราส่วน 1:(\d+)</)?.[1] || 0); if (!n) return f;
    return f.replace(/<svg[\s\S]*?<\/svg>/, (s) => { const d = document.createElement('div'); d.innerHTML = s; const v = d.firstElementChild; try { tidy(v, { min: (mm * n) / 1000, grow: true }); } catch (e) { console.error('จัดตัวอักษรไม่ได้', e); return s; } return d.innerHTML; });
  });
}
