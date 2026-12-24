// ส่งออกแบบ: DXF (AutoCAD), SVG, PDF (ผ่านหน้าพิมพ์), GLB (3 มิติ), JSON (ไฟล์งาน)
import { planGeometry } from './geometry2d.js';
import { planMarkup } from './plan2d.js';
import { tidy } from './tidy.js';
import { eachStorey, fmt } from './model.js';
import { systemPrims } from './systems2d.js';
import { cat } from './catalog.js';

export function download(blob, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}

const stamp = () => new Date().toISOString().slice(0, 16).replace(/[-:T]/g, '');
export const fileBase = (m) => (m.name || 'house').replace(/[\\/:*?"<>|\s]+/g, '_');

// ---------- JSON ----------
export function exportJSON(m, log) {
  const data = { ...m, ...(cat(m).custom ? { houseText: cat(m).text } : {}), revisions: log };
  download(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }), `${fileBase(m)}_${stamp()}.json`);
}

// ---------- DXF (R12, หน่วยมิลลิเมตร, ภาษาไทยเข้ารหัส TIS-620) ----------
const TIS_MAP = { 'Ø': '%%c', '°': '%%d', '±': '%%p', '×': 'x', '–': '-', '−': '-', '—': '-', '≥': '>=', '≤': '<=', '·': '-', '²': '2' };
function encodeTIS620(src) {
  const str = src.replace(/[Ø°±×–−—≥≤·²]/g, (c) => TIS_MAP[c]);
  const out = new Uint8Array(str.length);
  for (let i = 0; i < str.length; i++) {
    const c = str.charCodeAt(i);
    if (c < 0x80) out[i] = c;
    else if (c >= 0x0e01 && c <= 0x0e5b) out[i] = c - 0x0e01 + 0xa1;
    else out[i] = 0x3f;
  }
  return out;
}

export function makeDXF(m, log = [], views = []) {
  const V = eachStorey(m), GG = V.map(([v]) => planGeometry(v)), G = GG[0]; let DX = 0; // DX = ระยะเลื่อนของแปลนชั้นบน
  const S = 1000, X = (v) => (v * S).toFixed(1);
  const o = [];
  const add = (...kv) => { for (let i = 0; i < kv.length; i += 2) o.push(String(kv[i]), String(kv[i + 1])); };
  const line = (L, [x1, y1], [x2, y2], lt) => { add(0, 'LINE', 8, L); if (lt) add(6, lt); add(10, X(x1 + DX), 20, X(y1), 30, 0, 11, X(x2 + DX), 21, X(y2), 31, 0); };
  const poly = (L, pts, lt) => pts.forEach((p, i) => line(L, p, pts[(i + 1) % pts.length], lt));
  const polyline = (L, pts) => { for (let i = 0; i + 1 < pts.length; i++) line(L, pts[i], pts[i + 1]); };
  const circle = (L, [x, y], r) => add(0, 'CIRCLE', 8, L, 10, X(x + DX), 20, X(y), 30, 0, 40, X(r));
  const text = (L, [x, y], h, str, rot = 0) => add(0, 'TEXT', 8, L, 10, X(x + DX), 20, X(y), 30, 0, 40, X(h), 1, str, 50, rot, 7, 'THAI', 72, 4, 11, X(x + DX), 21, X(y), 31, 0);
  const deg = ([x, y]) => ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
  const arc = (L, a) => {
    const v1 = [a.from[0] - a.c[0], a.from[1] - a.c[1]], v2 = [a.to[0] - a.c[0], a.to[1] - a.c[1]];
    const ccw = v1[0] * v2[1] - v1[1] * v2[0] > 0;
    const [s, e] = ccw ? [deg(v1), deg(v2)] : [deg(v2), deg(v1)];
    add(0, 'ARC', 8, L, 10, X(a.c[0] + DX), 20, X(a.c[1]), 30, 0, 40, X(a.r), 50, s.toFixed(3), 51, e.toFixed(3));
  };

  const f = G.frame;
  add(0, 'SECTION', 2, 'HEADER', 9, '$ACADVER', 1, 'AC1009', 9, '$DWGCODEPAGE', 3, 'ANSI_874',
    9, '$INSBASE', 10, 0, 20, 0, 30, 0, 9, '$EXTMIN', 10, X(f.x0), 20, X(f.y0 - 1.5), 30, 0, 9, '$EXTMAX', 10, X(f.x1 + 8 * Math.ceil(f.x1 - f.x0 + 6)), 20, X(f.y1), 30, 0,
    9, '$LTSCALE', 40, 20, 0, 'ENDSEC');
  add(0, 'SECTION', 2, 'TABLES');
  add(0, 'TABLE', 2, 'LTYPE', 70, 3);
  add(0, 'LTYPE', 2, 'CONTINUOUS', 70, 0, 3, 'Solid line', 72, 65, 73, 0, 40, 0);
  add(0, 'LTYPE', 2, 'DASHED', 70, 0, 3, '__ __ __', 72, 65, 73, 2, 40, 18, 49, 12, 49, -6);
  add(0, 'LTYPE', 2, 'CENTER', 70, 0, 3, '____ _ ____', 72, 65, 73, 4, 40, 50, 49, 32, 49, -6, 49, 6, 49, -6);
  add(0, 'ENDTAB');
  const layers = [['0', 7, 'CONTINUOUS'], ['A-ELEV', 7, 'CONTINUOUS'], ['A-ELEV-THIN', 8, 'CONTINUOUS'], ['A-SECT', 7, 'CONTINUOUS'], ['A-WALL', 7, 'CONTINUOUS'], ['A-DOOR', 3, 'CONTINUOUS'], ['A-WIND', 4, 'CONTINUOUS'], ['A-GRID', 1, 'CENTER'], ['A-DIMS', 2, 'CONTINUOUS'],
    ['A-TEXT', 7, 'CONTINUOUS'], ['A-ROOF', 30, 'DASHED'], ['A-COLS', 7, 'CONTINUOUS'], ['A-RAIL', 5, 'CONTINUOUS'], ['A-SLAB', 8, 'CONTINUOUS'],
    ...Object.entries({ 'S-FNDN': 4, 'S-PILE': 8, 'S-COLS': 7, 'S-BEAM': 3, 'S-SLAB': 8, 'S-STEL': 30, 'S-TEXT': 2, 'E-LITE': 2, 'E-POWR': 1, 'P-WATR': 5, 'P-SANR': 34, 'P-VENT': 6, 'P-STRM': 8, 'P-FIXT': 4, 'M-HVAC': 140, 'C-PROP': 1, 'L-ZONE': 8, 'L-PLNT': 3, 'L-TEXT': 3 }).map(([n, c]) => [n, c, 'CONTINUOUS'])];
  add(0, 'TABLE', 2, 'LAYER', 70, layers.length);
  for (const [n, c, lt] of layers) add(0, 'LAYER', 2, n, 70, 0, 62, c, 6, lt);
  add(0, 'ENDTAB');
  add(0, 'TABLE', 2, 'STYLE', 70, 1);
  add(0, 'STYLE', 2, 'THAI', 70, 0, 40, 0, 41, 1, 50, 0, 71, 0, 42, 250, 3, 'tahoma.ttf', 4, '');
  add(0, 'ENDTAB');
  add(0, 'ENDSEC');

  add(0, 'SECTION', 2, 'ENTITIES');
  const arch = (G) => {
  for (const w of G.walls) w.parts.forEach((p) => poly(w.kind === 'high' ? 'A-ROOF' : 'A-WALL', p, w.kind === 'high' ? 'DASHED' : undefined));
  for (const op of G.openings) {
    const L = op.kind === 'window' ? 'A-WIND' : 'A-DOOR';
    op.rects.forEach((r) => poly(L, r));
    op.lines.forEach(([a, b]) => line(L, a, b));
    op.arcs.forEach((a) => arc(L, a));
    text(L, op.tagAt, 0.16, op.tag);
  }
  for (const g of G.grids) {
    line('A-GRID', g.line[0], g.line[1]);
    circle('A-GRID', g.bubble, 0.42);
    text('A-GRID', g.bubble, 0.3, g.id);
  }
  for (const d of G.dims) {
    line('A-DIMS', d.a, d.b);
    for (const p of [d.a, d.b]) line('A-DIMS', [p[0] - 0.1, p[1] - 0.1], [p[0] + 0.1, p[1] + 0.1]);
    text('A-DIMS', d.at, 0.2, d.text, d.rot);
  }
  for (const r of G.rooms) {
    text('A-TEXT', [r.center[0], r.center[1] + 0.1], 0.28, r.name);
    text('A-TEXT', [r.center[0], r.center[1] - 0.3], 0.18, `${r.area.toFixed(2)} ตร.ม.  +${fmt(r.level)}`);
  }
  for (const r of G.roofs) r.edges ? r.edges.forEach(([a, b]) => line('A-ROOF', a, b, 'DASHED')) : poly('A-ROOF', r.pts, 'DASHED');
  for (const st of G.stairs) { st.treads.forEach((t) => poly('A-SLAB', t)); line('A-SLAB', st.arrow[0], st.arrow[1]); text('A-SLAB', [st.arrow[0][0], st.arrow[0][1] - 0.3], 0.16, st.text); }
  for (const c of G.columns) poly('A-COLS', c.pts);
  for (const r of G.railings) polyline('A-RAIL', r.pts);
  for (const s of G.slabs) poly('A-SLAB', s.pts);
  for (const rp of G.ramps) { poly('A-SLAB', rp.pts); line('A-SLAB', rp.arrow[0], rp.arrow[1]); text('A-SLAB', [(rp.arrow[0][0] + rp.arrow[1][0]) / 2, rp.arrow[0][1] + 0.2], 0.16, rp.text); }
  };
  arch(G);
  // งานวิศวกรรม: วางเป็นแปลนแยกเรียงไปทางขวา ใช้กริดชุดเดียวกัน
  const step = Math.ceil(f.x1 - f.x0 + 6); let col = 0;
  GG.slice(1).forEach((g, i) => { DX = step * ++col; arch(g); text('A-TEXT', [(f.x0 + f.x1) / 2, f.y0 - 0.6], 0.35, `แปลนพื้นชั้น ${V[i + 1][1]}`); DX = 0; });
  const many = V.length > 1, once = { found: 0, roofbeam: V.length - 1, rafter: V.length - 1 };
  [['found', 'แปลนฐานราก'], ['floor', 'แปลนเสา คาน พื้น'], ['roofbeam', 'แปลนอะเส'], ['rafter', 'แปลนโครงหลังคา'], ['light', 'ไฟฟ้าแสงสว่าง'], ['power', 'เต้ารับ'], ['san', 'สุขาภิบาล'], ['hvac', 'ปรับอากาศ'], ['garden', 'จัดสวน']].filter(([d]) => d !== 'hvac' || !cat(m).noHvac).flatMap(([d, n]) => V.map(([v, fl], i) => [d, many && once[d] === undefined ? `${n} ชั้น ${fl}` : n, v, GG[i], i]).filter((r) => once[d] === undefined || once[d] === r[4])).forEach(([disc, name, m, G]) => {
    const dx = step * ++col, mv = (p) => [p[0] + dx, p[1]];
    for (const g of G.grids) { line('A-GRID', mv(g.line[0]), mv(g.line[1])); circle('A-GRID', mv(g.bubble), 0.42); text('A-GRID', mv(g.bubble), 0.3, g.id); }
    if (disc !== 'found') for (const w of G.walls) w.parts.forEach((p) => poly('A-SLAB', p.map(mv)));
    for (const p of systemPrims(m, disc)) {
      if (p.hit) continue;
      if (p.k === 'pl') p.close ? poly(p.L, p.pts.map(mv), p.dash && 'DASHED') : p.pts.slice(1).forEach((q, j) => line(p.L, mv(p.pts[j]), mv(q), p.dash && 'DASHED'));
      else if (p.k === 'ci') circle(p.L, mv(p.at), p.r);
      else text(p.L, mv(p.at), p.h * 0.8, p.s, p.rot || 0);
    }
    text('A-TEXT', [(f.x0 + f.x1) / 2 + dx, f.y0 - 2.2], 0.35, name);
  });
  // รูปด้านและรูปตัด: เส้นจริงขนาด 1:1 วางเรียงเป็นแถวใต้แปลน
  let vx = f.x0; for (const w of views) {
    const dy = f.y0 - 6 - w.box.y1, dx = vx - w.box.x0, mv = (p) => [p[0] + dx, p[1] + dy]; vx += w.box.x1 - w.box.x0 + 3;
    for (const p of w.prims) {
      const L = p.L || 'A-SECT';
      if (p.k === 'seg') p.segs.forEach((l) => line(L, mv([l[0], l[1]]), mv([l[2], l[3]])));
      else if (p.k === 'pl') p.close ? poly(L, p.pts.map(mv), p.dash && 'DASHED') : p.pts.slice(1).forEach((q, j) => line(L, mv(p.pts[j]), mv(q), p.dash && 'DASHED'));
      else if (p.k === 'ci') circle(L, mv(p.at), p.r); else text(L, mv(p.at), p.h * 0.8, p.s, p.rot || 0);
    }
    text('A-TEXT', [dx + (w.box.x0 + w.box.x1) / 2, dy + w.box.y0 - 0.6], 0.35, w.title);
  }
  text('A-TEXT', [(f.x0 + f.x1) / 2, f.y0 - 0.6], 0.35, `${m.name} - แปลนพื้นชั้นล่าง (แก้ไขแล้ว ${log.length} รายการ)`);
  add(0, 'ENDSEC', 0, 'EOF');
  return new Blob([encodeTIS620(o.join('\r\n') + '\r\n')], { type: 'application/dxf' });
}

// ---------- SVG ----------
const PRINT_CSS = `.t-room{font:600 0.3px Sarabun,Tahoma,sans-serif;fill:#222}.t-small{font:0.2px Sarabun,Tahoma,sans-serif;fill:#555}.t-dim{font:0.22px Sarabun,Tahoma,sans-serif;fill:#333}.t-grid{font:600 0.36px Sarabun,Tahoma,sans-serif;fill:#222}.t-tag{font:600 0.17px Sarabun,Tahoma,sans-serif}`;

export function standaloneSVG(m) {
  const { markup, G } = planMarkup(m, { underlay: false, sel: null });
  const f = G.frame;
  const d = document.createElement('div'); d.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${f.x0} ${-f.y1} ${f.x1 - f.x0} ${f.y1 - f.y0}"><style>${PRINT_CSS}</style>${markup}</svg>`;
  tidy(d.firstElementChild, { min: 0.19 }); return new XMLSerializer().serializeToString(d.firstElementChild);
}
export function exportSVG(m) {
  download(new Blob([standaloneSVG(m)], { type: 'image/svg+xml' }), `${fileBase(m)}_plan_${stamp()}.svg`);
}

// ---------- PDF (เปิดหน้าพิมพ์ แล้วเลือก "บันทึกเป็น PDF") ----------
export function printSheet(m, log, snapshot) {
  const esc = (s) => String(s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);
  const G = planGeometry(m);
  const rooms = G.rooms.map((r) => `<tr><td>${esc(r.name)}</td><td>${r.area.toFixed(2)}</td><td>+${fmt(r.level)}</td></tr>`).join('');
  const total = G.rooms.reduce((a, r) => a + r.area, 0);
  const revs = log.length
    ? log.map((l, i) => `<tr><td>${i + 1}</td><td>${new Date(l.t).toLocaleString('th-TH')}</td><td>${esc(l.desc)}</td></tr>`).join('')
    : '<tr><td colspan="3">ยังไม่มีการแก้ไขจากแบบเดิม</td></tr>';
  const html = `<!DOCTYPE html><html lang="th"><head><meta charset="utf-8"><title>${esc(m.name)} - แบบแก้ไข</title>
<link href="https://fonts.googleapis.com/css2?family=Sarabun:wght@400;600&display=swap" rel="stylesheet">
<style>@page{size:A3 landscape;margin:10mm}body{font-family:Sarabun,Tahoma,sans-serif;margin:0;color:#222}
.sheet{display:grid;grid-template-columns:1fr 300px;gap:10px;height:270mm;border:1.5px solid #222;padding:8px;box-sizing:border-box}
.plan svg{width:100%;height:100%}.side{border-left:1.5px solid #222;padding-left:10px;display:flex;flex-direction:column;gap:8px;font-size:12px}
.side img{width:100%;border:1px solid #999}h1{font-size:18px;margin:0}h2{font-size:13px;margin:4px 0 2px}table{border-collapse:collapse;width:100%}
td{border:1px solid #bbb;padding:2px 4px;vertical-align:top}.tb{margin-top:auto;border-top:1.5px solid #222;padding-top:6px}</style></head>
<body><div class="sheet"><div class="plan">${standaloneSVG(m)}</div><div class="side">
<h1>${esc(m.name)}</h1><div>แปลนพื้น${m.storey ? `ชั้น ${m.storey}` : 'ชั้นล่าง'} มาตราส่วนตามขนาดกระดาษ (บอกระยะเป็นเมตร)</div>
${snapshot ? `<img src="${snapshot}" alt="ทัศนียภาพ 3 มิติ">` : ''}
<h2>พื้นที่ห้อง (ตร.ม.)</h2><table>${rooms}<tr><td><b>รวม</b></td><td colspan="2"><b>${total.toFixed(2)}</b></td></tr></table>
<h2>รายการแก้ไข</h2><table>${revs}</table>
<div class="tb">ที่มา: ${esc(m.source || '')}<br>พิมพ์เมื่อ ${new Date().toLocaleString('th-TH')}</div></div></div>
<script>document.fonts.ready.then(()=>setTimeout(()=>print(),300))</script></body></html>`;
  const win = window.open('', '_blank');
  if (!win) { alert('เบราว์เซอร์บล็อกหน้าต่างใหม่ กรุณาอนุญาต pop-up แล้วลองอีกครั้ง'); return; }
  win.document.write(html);
  win.document.close();
}

// ---------- GLB ----------
export async function exportGLB(m, three) {
  const buf = await three.toGLB();
  download(new Blob([buf], { type: 'model/gltf-binary' }), `${fileBase(m)}_3d_${stamp()}.glb`);
}
