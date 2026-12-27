// แปลน 2 มิติ (SVG) ที่คลิกเลือก ลาก และแก้ไขได้
import { planGeometry } from './geometry2d.js';
import { fmt } from './model.js';
import { tidy } from './tidy.js';
import { systemPrims, primsToSVG } from './systems2d.js';

const n3 = (v) => (+v).toFixed(3);
const P = ([x, y]) => `${n3(x)},${n3(-y)}`;
const pts = (list) => list.map(P).join(' ');
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const NS = 'vector-effect="non-scaling-stroke"';

const ROOM_FILL = { vinyl: '#f6ead2', ramp: '#e3ded4', tile: '#f4eddd', wood: '#f1e2c9', wet: '#dce9ef', porch: '#ebe5d9', concrete: '#e6e3dd', plank: '#f0ebe0' };

function arcPath({ c, r, from, to }) {
  const v1 = [from[0] - c[0], -(from[1] - c[1])], v2 = [to[0] - c[0], -(to[1] - c[1])];
  const sweep = v1[0] * v2[1] - v1[1] * v2[0] > 0 ? 1 : 0;
  return `M${P(from)} A${n3(r)},${n3(r)} 0 0 ${sweep} ${P(to)}`;
}

// สร้างเนื้อหา SVG ของแปลน (ใช้ทั้งบนจอและตอนพิมพ์)
export function planMarkup(m, opts = {}) {
  const G = planGeometry(m);
  const sel = opts.sel || null;
  const isSel = (kind, id, axis) => sel && sel.kind === kind && sel.id === id && (!axis || sel.axis === axis);
  const under = opts.underlay && m.underlay;
  let s = `<defs><pattern id="hatch" patternUnits="userSpaceOnUse" width="0.2" height="0.2" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="0.2" stroke="#8d8d8d" stroke-width="0.025"/></pattern></defs>`;
  if (under) {
    const u = m.underlay;
    s += `<image href="${esc(u.src)}" x="${n3(u.x)}" y="${n3(-u.y)}" width="${n3(u.w)}" height="${n3(u.h)}" opacity="${opts.underlayOpacity ?? 0.45}" preserveAspectRatio="none" pointer-events="none"/>`;
  }
  const fillOp = under ? 0.35 : 1;
  const cad = !!opts.cad; // แบบพิมพ์: เส้นดำ ผนังแรเงาอิฐ ไม่ระบายสีห้อง
  const disc = opts.disc && opts.disc !== 'arch' ? opts.disc : null; // แบบงานวิศวกรรม: สถาปัตย์เป็นพื้นหลังจาง
  if (disc) s += `<g opacity="${opts.ghost ?? 0.3}" pointer-events="none">`;

  for (const r of G.rooms)
    s += `<polygon data-kind="room" data-id="${r.id}" points="${pts(r.pts)}" fill="${cad ? (r.finish === 'wet' ? 'url(#tile)' : 'none') : ROOM_FILL[r.finish] || '#f4eddd'}" fill-opacity="${fillOp}" stroke="${isSel('room', r.id) ? '#2f6fed' : 'none'}" stroke-width="3" ${NS}/>`;
  for (const sl of G.slabs) s += `<polygon points="${pts(sl.pts)}" fill="${cad ? 'none' : '#efebe4'}" fill-opacity="${fillOp}" stroke="#777" stroke-width="0.8" ${NS} pointer-events="none"/>`;
  for (const rp of G.ramps) {
    s += `<polygon points="${pts(rp.pts)}" fill="url(#hatch)" stroke="#666" stroke-width="0.8" ${NS} pointer-events="none"/>`;
    const [a, b] = rp.arrow;
    s += `<line x1="${n3(a[0])}" y1="${n3(-a[1])}" x2="${n3(b[0])}" y2="${n3(-b[1])}" stroke="#444" stroke-width="1" ${NS} marker-end="url(#arr)" pointer-events="none"/>`;
    s += `<text x="${n3((a[0] + b[0]) / 2)}" y="${n3(-(a[1] + b[1]) / 2 - 0.12)}" class="t-small" text-anchor="middle">${rp.text}</text>`;
  }
  for (const st of G.stairs) {
    for (const t of st.treads) s += `<polygon points="${pts(t)}" fill="${cad ? '#fff' : '#f3e3cc'}" fill-opacity="${fillOp}" stroke="#777" stroke-width="0.8" ${NS} pointer-events="none"/>`;
    const [a, b] = st.arrow;
    s += `<line x1="${n3(a[0])}" y1="${n3(-a[1])}" x2="${n3(b[0])}" y2="${n3(-b[1])}" stroke="#444" stroke-width="1" ${NS} marker-end="url(#arr)" pointer-events="none"/><text x="${n3(a[0])}" y="${n3(-a[1] + 0.3)}" class="t-small" text-anchor="middle">${st.text}</text>`;
  }
  s = s.replace('</defs>', `<marker id="arr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="#444"/></marker></defs>`);

  if (opts.roof !== false)
    for (const r of G.roofs)
      if (r.edges) s += r.edges.map(([a, b]) => `<polyline data-kind="roof" data-id="${r.id}" points="${pts([a, b])}" fill="none" stroke="${isSel('roof', r.id) ? '#2f6fed' : '#9b6a2f'}" stroke-width="${isSel('roof', r.id) ? 2.5 : 1}" stroke-dasharray="7 4" ${NS} pointer-events="${disc ? 'none' : 'stroke'}"/>`).join('');
      else s += `<polygon data-kind="roof" data-id="${r.id}" points="${pts(r.pts)}" fill="none" stroke="${isSel('roof', r.id) ? '#2f6fed' : '#9b6a2f'}" stroke-width="${isSel('roof', r.id) ? 2.5 : 1}" stroke-dasharray="7 4" ${NS} pointer-events="${disc ? 'none' : 'stroke'}"/>`;

  s += '<!--grid-->';
  if (cad) { // เส้นรอบผนังรวมเป็นผืนเดียว: วาดเส้นหนาก่อน แล้วทับด้วยเนื้อผนังและลายอิฐ
    const W = G.walls.filter((w) => w.kind !== 'high').flatMap((w) => w.parts.map((p) => pts(p))), all = (a) => W.map((p) => `<polygon points="${p}" ${a}/>`).join('');
    s = s.replace('</defs>', '<pattern id="cadbrick" patternUnits="userSpaceOnUse" width="0.07" height="0.07" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="0.07" stroke="#444" stroke-width="0.011"/></pattern><pattern id="tile" patternUnits="userSpaceOnUse" width="0.3" height="0.3"><path d="M0,0H0.3M0,0V0.3" fill="none" stroke="#c4c4c4" stroke-width="0.008"/></pattern></defs>');
    s += all(`fill="#fff" stroke="#000" stroke-width="2.6" stroke-linejoin="miter" ${NS}`) + all('fill="#fff"') + all('fill="url(#cadbrick)"');
  }
  for (const w of G.walls) {
    const on = isSel('wall', w.id);
    const fill = on ? '#2f6fed' : w.kind === 'ext' ? '#3b3b3b' : '#5a5a5a';
    s += `<g data-kind="wall" data-id="${w.id}">`;
    if (w.kind === 'high') { for (const p of w.parts) s += `<polygon points="${pts(p)}" fill="transparent" stroke="${on ? '#2f6fed' : '#9b6a2f'}" stroke-width="0.8" stroke-dasharray="4 3" ${NS}/>`; s += '</g>'; continue; }
    if (!cad) for (const p of w.parts) s += `<polygon points="${pts(p)}" fill="${fill}" fill-opacity="${under ? 0.85 : 1}" stroke="${fill}" stroke-width="0.5" ${NS}/>`;
    s += `</g>`;
  }

  for (const o of G.openings) {
    const on = isSel('opening', o.id);
    const c = on ? '#2f6fed' : cad ? '#000' : '#222';
    s += `<g data-kind="opening" data-id="${o.id}" class="opening">`;
    s += `<polygon points="${pts(o.hit)}" fill="${on ? 'rgba(47,111,237,.12)' : 'transparent'}"/>`;
    for (const r of o.rects) s += `<polygon points="${pts(r)}" fill="${o.high ? 'none' : '#fff'}"${o.high ? ' stroke-dasharray="4 3"' : ''} stroke="${c}" stroke-width="${on ? 1.6 : 0.9}" ${NS}/>`;
    for (const [a, b] of o.lines) s += `<line x1="${n3(a[0])}" y1="${n3(-a[1])}" x2="${n3(b[0])}" y2="${n3(-b[1])}" stroke="${c}" stroke-width="${on ? 1.6 : 0.9}" ${NS}/>`;
    for (const a of o.arcs) s += `<path d="${arcPath(a)}" fill="none" stroke="${c}" stroke-width="${cad ? 0.5 : 0.7}"${cad ? '' : ' stroke-dasharray="3 2"'} ${NS}/>`;
    if (cad && opts.tags !== false) { const [x, y] = [o.tagAt[0], -o.tagAt[1]], r = 0.21; s += (o.kind === 'window' || o.kind === 'vent' ? `<polygon points="${[0, 1, 2, 3, 4, 5].map((i) => `${n3(x + r * Math.cos((i * Math.PI) / 3))},${n3(y + r * Math.sin((i * Math.PI) / 3))}`).join(' ')}"` : `<circle cx="${n3(x)}" cy="${n3(y)}" r="${r - 0.01}"`) + ` fill="#fff" stroke="#000" stroke-width="0.6" ${NS}/><text x="${n3(x)}" y="${n3(y + 0.055)}" class="t-tag" text-anchor="middle" fill="#000"${o.tag.length > 3 ? ' style="font-size:.12px"' : ''}>${esc(o.tag)}</text>`; }
    else if (opts.tags !== false) s += `<text x="${n3(o.tagAt[0])}" y="${n3(-o.tagAt[1] + 0.06)}" class="t-tag" text-anchor="middle" fill="${on ? '#2f6fed' : '#7a4a14'}">${esc(o.tag)}</text>`;
    s += `</g>`;
  }

  for (const c of G.columns) s += c.post && !disc && !cad // คลิกเลือกได้ ขอบใสช่วยให้จิ้มเสาเล็กได้ง่าย
    ? `<polygon data-kind="post" data-id="${esc(c.id)}" points="${pts(c.pts)}" fill="${isSel('post', c.id) ? '#2f6fed' : '#222'}" stroke="transparent" stroke-width="9" pointer-events="all" ${NS}/>` : `<polygon points="${pts(c.pts)}" fill="#222" pointer-events="none"/>`;
  for (const r of G.railings) s += `<polyline points="${pts(r.pts)}" fill="none" stroke="${cad ? '#222' : '#3d6e8c'}" stroke-width="${cad ? 1 : 1.6}" ${NS} pointer-events="none"/>`;

  for (const r of G.rooms) {
    const [x, y] = r.center;
    if (opts.names === 'small') { s += `<text x="${n3(x)}" y="${n3(-y)}" class="t-tag" text-anchor="middle" fill="#666">${esc(r.name)}</text>`; continue; }
    s += `<text x="${n3(x)}" y="${n3(-y - 0.05)}" class="t-room" text-anchor="middle">${esc(r.name)}</text>`;
    s += `<text x="${n3(x)}" y="${n3(-y + 0.32)}" class="t-small" text-anchor="middle">${r.area.toFixed(2)} ตร.ม. · +${fmt(r.level)}</text>`;
  }
  if (disc) s += '</g>';
  let front = s;
  s = '';
  if (!(cad && disc === 'site')) for (const g of G.grids) {
    const [a, b] = g.line, on = isSel('grid', g.id, g.axis);
    const color = on ? '#2f6fed' : cad ? '#444' : '#d9822b';
    s += `<g data-kind="grid" data-id="${esc(g.id)}" data-axis="${g.axis}" class="grid">`;
    s += `<line x1="${n3(a[0])}" y1="${n3(-a[1])}" x2="${n3(b[0])}" y2="${n3(-b[1])}" stroke="transparent" stroke-width="12" ${NS}/>`;
    s += `<line x1="${n3(a[0])}" y1="${n3(-a[1])}" x2="${n3(b[0])}" y2="${n3(-b[1])}" stroke="${color}" stroke-width="${on ? 2 : cad ? 0.45 : 0.9}" stroke-dasharray="14 4 2 4" ${NS}/>`;
    s += `<circle cx="${n3(g.bubble[0])}" cy="${n3(-g.bubble[1])}" r="0.42" fill="${on ? '#e8efff' : '#fff'}" stroke="${color}" stroke-width="1.3" ${NS}/>`;
    s += `<text x="${n3(g.bubble[0])}" y="${n3(-g.bubble[1] + 0.13)}" class="t-grid" text-anchor="middle">${esc(g.id)}</text></g>`;
  }

  if (opts.dims !== false)
    for (const d of G.dims) {
      const [a, b] = [d.a, d.b];
      s += `<line x1="${n3(a[0])}" y1="${n3(-a[1])}" x2="${n3(b[0])}" y2="${n3(-b[1])}" stroke="#555" stroke-width="0.8" ${NS}/>`;
      for (const p of [a, b]) s += `<line x1="${n3(p[0] - 0.1)}" y1="${n3(-p[1] + 0.1)}" x2="${n3(p[0] + 0.1)}" y2="${n3(-p[1] - 0.1)}" stroke="#333" stroke-width="1.4" ${NS}/>`;
      const tr = d.rot ? ` transform="rotate(-90 ${n3(d.at[0])} ${n3(-d.at[1])})"` : '';
      s += `<text x="${n3(d.at[0])}" y="${n3(-d.at[1])}" class="t-dim" text-anchor="middle"${tr}>${d.text}</text>`;
    }

  s = disc ? front + s : front.replace('<!--grid-->', s);
  if (disc) s += primsToSVG(systemPrims(m, disc), sel);
  if (disc === 'san' || disc === 'garden') G.frame = siteFrame(m, G.frame);
  return { markup: s, G };
}
export const siteFrame = (m, f) => ({ x0: Math.min(f.x0, m.site.x0 - 1.6), x1: Math.max(f.x1, m.site.x1 + 2.6), y0: Math.min(f.y0, m.site.y0 - 1.2), y1: Math.max(f.y1, m.site.y1 + 1.4) });

export class Plan2D {
  constructor(svg, hooks) {
    this.svg = svg;
    this.hooks = hooks;
    this.opts = { underlay: false, underlayOpacity: 0.45, roof: true, dims: true, tags: true, disc: 'arch' };
    this.tool = 'select';
    this.draft = null;
    this.view = null;
    this.bind();
    this.userMoved = false;
    new ResizeObserver(() => {
      if (!this.view) return;
      if (!this.userMoved && this.m) this.fit(this.m);
      else this.applyView();
    }).observe(svg);
  }

  fit(m) {
    this.userMoved = false;
    const { G } = planMarkup(m, { disc: this.opts.disc });
    const f = G.frame, w = this.svg.clientWidth || 600, h = this.svg.clientHeight || 600;
    this.view = { cx: (f.x0 + f.x1) / 2, cy: (f.y0 + f.y1) / 2, s: Math.min(w / (f.x1 - f.x0), h / (f.y1 - f.y0)) * 0.95 };
    this.applyView();
  }

  applyView() {
    const w = this.svg.clientWidth || 1, h = this.svg.clientHeight || 1, v = this.view;
    const vw = w / v.s, vh = h / v.s;
    this.svg.setAttribute('viewBox', `${v.cx - vw / 2} ${-v.cy - vh / 2} ${vw} ${vh}`);
    this.overlay();
  }

  render(m, sel) {
    this.m = m;
    const { markup } = planMarkup(m, { ...this.opts, sel });
    this.svg.innerHTML = markup + '<g id="ov"></g>';
    if (!this.view) this.fit(m);
    tidy(this.svg, { min: Math.max(0.19, Math.min(0.3, 10 / this.view.s)) }); // ตัวเล็กสุดราว 10 พิกเซลบนจอ
    this.overlay();
  }

  // ชั้นบนสุด: ระยะชั่วคราว จุดจับ เส้นร่าง (ขนาดคงที่บนจอ จึงวาดใหม่ทุกครั้งที่ซูม)
  overlay() {
    const g = this.svg.querySelector('#ov');
    if (g && this.view) g.innerHTML = this.hooks.overlay({ k: 1 / this.view.s, tool: this.tool, draft: this.draft, at: this.at });
  }

  toWorld(e) {
    const p = this.svg.createSVGPoint();
    p.x = e.clientX;
    p.y = e.clientY;
    const q = p.matrixTransform(this.svg.getScreenCTM().inverse());
    return [q.x, -q.y];
  }

  setTool(t) {
    this.tool = t;
    this.draft = null;
    this.svg.dataset.tool = t;
    this.at = null;
    this.overlay();
  }

  bind() {
    const svg = this.svg;
    let pan = null, drag = null;
    const capture = (e) => { try { svg.setPointerCapture(e.pointerId); } catch { /* ไม่มี pointer จริง */ } };
    svg.addEventListener('contextmenu', (e) => e.preventDefault());
    svg.addEventListener('wheel', (e) => {
      e.preventDefault();
      this.userMoved = true;
      const [wx, wy] = this.toWorld(e), v = this.view, f = e.deltaY < 0 ? 1.15 : 1 / 1.15;
      const s2 = Math.max(5, Math.min(400, v.s * f)), k = v.s / s2;
      v.cx = wx - (wx - v.cx) * k;
      v.cy = wy - (wy - v.cy) * k;
      v.s = s2;
      this.applyView();
    }, { passive: false });

    svg.addEventListener('pointerdown', (e) => {
      const w = this.toWorld(e), td = e.target.closest('[data-td]');
      if (td && e.button === 0) { e.preventDefault(); this.hooks.editDim(td.dataset.td, e); return; }
      const tgt = e.target.closest('[data-kind]');
      const info = tgt ? { kind: tgt.dataset.kind, id: tgt.dataset.id, axis: tgt.dataset.axis } : null;
      if (e.button === 1 || e.button === 2 || (!info && this.tool === 'select')) {
        pan = { x: e.clientX, y: e.clientY, cx: this.view.cx, cy: this.view.cy };
        capture(e);
        if (e.button === 0 && !info) this.hooks.select(null);
        return;
      }
      if (this.tool === 'wall') {
        const p = this.hooks.snapPoint(w, this.draft?.a).p;
        if (this.draft) this.hooks.addWall(this.draft.a, p);
        this.draft = { a: p };
        this.overlay();
        return;
      }
      if (this.tool === 'beam') { // คานที่เพิ่มเอง: คลิกจุดเริ่ม แล้วคลิกจุดปลาย
        if (!this.draft) this.draft = { a: w };
        else { const a = this.draft.a; this.draft = null; this.hooks.addBeam(a, w); }
        this.overlay();
        return;
      }
      if (['align', 'trim', 'measure'].includes(this.tool)) { this.hooks.toolClick(this.tool, info, w); this.overlay(); return; }
      if (this.tool === 'col' || this.tool === 'cut') { this.hooks.structClick(this.tool, w); return; }
      if (this.tool === 'window' || this.tool === 'door' || this.tool === 'slide') {
        if (info && info.kind === 'wall') this.hooks.addOpening(info.id, w, this.tool);
        return;
      }
      if (!info) return;
      if (info.kind !== 'wend') this.hooks.select(info);
      if (['grid', 'opening', 'wall', 'wend', 'device', 'plant', 'furn'].includes(info.kind)) {
        drag = { info, start: w, moved: false, alt: e.altKey };
        this.hooks.dragStart(drag);
        capture(e);
      }
    });

    svg.addEventListener('pointermove', (e) => {
      if (pan) {
        this.userMoved = true;
        this.view.cx = pan.cx - (e.clientX - pan.x) / this.view.s;
        this.view.cy = pan.cy + (e.clientY - pan.y) / this.view.s;
        this.applyView();
        return;
      }
      const w = this.toWorld(e);
      this.hooks.hover && this.hooks.hover(w);
      if (drag) {
        if (!drag.moved && Math.hypot(w[0] - drag.start[0], w[1] - drag.start[1]) * this.view.s < 3) return;
        drag.moved = true;
        drag.k = 1 / this.view.s;
        this.hooks.dragMove(drag, w);
        return;
      }
      if (this.tool !== 'select') { this.at = w; this.last = [e.clientX, e.clientY]; this.overlay(); }
    });

    const end = (e) => {
      if (pan) pan = null;
      if (drag) {
        this.hooks.dragEnd(drag);
        drag = null;
      }
      if (svg.hasPointerCapture(e.pointerId)) svg.releasePointerCapture(e.pointerId);
    };
    svg.addEventListener('pointerup', end);
    svg.addEventListener('pointercancel', end);
  }
}
