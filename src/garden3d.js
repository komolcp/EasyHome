// สวนรอบบ้านในภาพ 3 มิติ: พื้นที่แต่ละชนิด รั้ว และต้นไม้ที่มีองค์ประกอบตามธรรมชาติ
// ต้นไม้แต่ละพันธุ์มีทรงต้น กิ่ง ใบตามรูปใบจริง ดอกตามรูปและสีดอก ผล และเอนไหวตามลม
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { V } from './scene3d.js';
import { PLANTS, ZONES, zones, gardenOf, fenceOf, youngSize } from './garden.js';

const mat = new Map(), M = (c, o = {}) => { const k = `${c}|${JSON.stringify(o)}`; if (!mat.has(k)) mat.set(k, new THREE.MeshStandardMaterial({ color: c, roughness: 0.9, ...o })); return mat.get(k); };
const v3 = (x, y, z) => new THREE.Vector3(x, y, z), UP = v3(0, 1, 0);
const GEO = { box: new THREE.BoxGeometry(1, 1, 1) };
// ตัวเลขสุ่มแบบคงที่ต่อต้น ต้นเดิมจึงหน้าตาเหมือนเดิมทุกครั้ง
const rnd = (seed) => { let s = 0; for (const ch of seed) s = (s * 31 + ch.charCodeAt(0)) >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); };

// ---------- ลม ----------
// ความแรงลม 0 = สงบ 0.5 = ลมเบา 1.2 = ลมแรง · ทิศลมมรสุมตะวันตกเฉียงใต้ (พัดไปทางตะวันออกเฉียงเหนือของแปลน)
export const WIND = { time: { value: 0 }, wind: { value: 0.5 } };
const WDIR = [Math.SQRT1_2, Math.SQRT1_2];
export const setWind = (v) => { WIND.wind.value = v; };
// ใบไหวสองจังหวะ: ทั้งกิ่งโยกตามคลื่นลมที่วิ่งผ่านสวน (ยิ่งสูงยิ่งโยกมาก) และใบแต่ละใบสั่นเอง · เงาใช้สูตรเดียวกันจึงไหวตาม
const SWAY = `
  vec4 mvPosition = vec4( transformed, 1.0 );
  #ifdef USE_INSTANCING
  mvPosition = instanceMatrix * mvPosition;
  #endif
  mvPosition = modelMatrix * mvPosition;
  { float hg = clamp( mvPosition.y * 0.55, 0.0, 1.6 ), along = dot( mvPosition.xz, vec2( 0.7071, -0.7071 ) );
    float wave = sin( uTime * 1.7 - along * 0.55 ) * 0.6 + sin( uTime * 2.9 - along * 1.3 + mvPosition.x ) * 0.4, puffy = 0.65 + 0.35 * sin( uTime * 0.37 - along * 0.12 );
    float push = uWind * hg * puffy * ( 0.035 + 0.05 * wave );
    mvPosition.x += push * 0.7071; mvPosition.z -= push * 0.7071; mvPosition.y -= abs( push ) * 0.18; }
  mvPosition = viewMatrix * mvPosition;
  gl_Position = projectionMatrix * mvPosition;`;
function flutter(m, depth) {
  m.onBeforeCompile = (s) => {
    s.uniforms.uTime = WIND.time; s.uniforms.uWind = WIND.wind;
    s.vertexShader = 'uniform float uTime;\nuniform float uWind;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      #ifdef USE_INSTANCING
      float ph = float(gl_InstanceID) * 1.618;
      #else
      float ph = 0.0;
      #endif
      float tip = clamp(position.y + 0.5, 0.0, 1.0), one = position.x * 9.0 + position.y * 5.0;
      transformed.z += (sin(uTime * (3.0 + mod(ph, 2.0)) + ph) * 0.11 + sin(uTime * 7.3 + ph + one) * 0.035) * uWind * tip;
      transformed.x += (cos(uTime * 2.6 + ph * 0.7) * 0.07 + cos(uTime * 6.1 + ph + one) * 0.025) * uWind * tip;`)
      .replace('#include <project_vertex>', SWAY)
      // แสงตกตามหน้าใบจริง ผสมกับทิศของพุ่มทั้งก้อน พุ่มจึงมีมิติแต่ไม่กระด้าง
      .replace('#include <defaultnormal_vertex>', `#include <defaultnormal_vertex>
      #ifdef USE_INSTANCING
      vec3 puff = normalize(normalMatrix * normalize(instanceMatrix[3].xyz + vec3(0.0, 0.35, 0.0))), face = normalize(transformedNormal);
      transformedNormal = normalize(mix(dot(face, puff) < 0.0 ? -face : face, puff, 0.55));
      #endif`);
    if (!depth) s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);');
  };
  m.customProgramCacheKey = () => (depth ? 'flutterD2' : 'flutter2');
  return m;
}

// ---------- ลวดลายที่วาดด้วย canvas (สร้างครั้งเดียว) ----------
const tex = new Map();
function canvasTex(key, w, h, draw, srgb = true) {
  if (tex.has(key)) return tex.get(key);
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  tex.set(key, t); return t;
}
// รูปใบเดี่ยว: k = ตำแหน่งส่วนกว้างสุด (0 โคน 1 ปลาย) · ใบวาดจาก (x,y) ชี้ไปทางมุม a ยาว L กว้าง W
function leafPath(g, x, y, a, L, W, k = 0.5, fill = '#f4f4f4', vein = '#b9c2b0') {
  g.save(); g.translate(x, y); g.rotate(a);
  g.beginPath(); g.moveTo(0, 0);
  g.bezierCurveTo(W * 0.62, -L * k * 0.5, W * 0.55, -L * (k + (1 - k) * 0.55), 0, -L);
  g.bezierCurveTo(-W * 0.55, -L * (k + (1 - k) * 0.55), -W * 0.62, -L * k * 0.5, 0, 0);
  g.fillStyle = fill; g.fill();
  g.strokeStyle = vein; g.lineWidth = Math.max(1, W * 0.06); g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -L * 0.95); g.stroke();
  g.lineWidth = Math.max(0.5, W * 0.03); for (let i = 1; i < 5; i++) { const t = (i / 5) * L * 0.9; g.beginPath(); g.moveTo(0, -t); g.lineTo(W * 0.32, -t - L * 0.08); g.moveTo(0, -t); g.lineTo(-W * 0.32, -t - L * 0.08); g.stroke(); }
  g.restore();
}
const SHAPE = { elliptic: [0.5, 0.42], oval: [0.5, 0.55], ovate: [0.35, 0.6], obovate: [0.68, 0.55], lance: [0.35, 0.26], oblong: [0.5, 0.3], strap: [0.4, 0.16] };
// ใบจริงเป็นแผ่น 3 มิติ พับตามเส้นกลางใบและโค้งลงที่ปลาย ใบอยู่ที่ p ชี้ไปทาง d ยาว L กว้าง W
// fine: ขอบโค้งมน 8 สามเหลี่ยม (ไม้พุ่มใกล้สายตา) · ไม่ fine: 4 สามเหลี่ยม (ต้นไม้ใหญ่) · 'far': 2 สามเหลี่ยม (มองจากไกล)
function blade(B, p, d, L, W, k, tone, fine, curl = 0.18) {
  const y = d.clone().normalize(), x = new THREE.Vector3().crossVectors(y, UP); if (x.lengthSq() < 1e-4) x.set(1, 0, 0); x.normalize();
  const z = new THREE.Vector3().crossVectors(x, y).normalize(), at = (u, v, w) => p.clone().addScaledVector(x, u).addScaledVector(y, v).addScaledVector(z, w - curl * L * (v / L) * (v / L));
  const tri = (a, b, c, ta, tb, tc) => { for (const [q, s] of [[a, ta], [b, tb], [c, tc]]) { B.pos.push(q.x, q.y, q.z); B.col.push(s * 0.98, s, s * 0.9); } };
  const st = fine ? [[k * 0.55, 0.86], [k + (1 - k) * 0.45, 0.84]] : [[k, 1]], base = at(0, 0, 0), tip = at(0, L, 0), mid = tone * 1.18, edge = tone * 0.92;
  if (fine === 'far') { const e = [at(-W * 0.55, k * L, W * 0.16), at(W * 0.55, k * L, W * 0.16)]; tri(base, e[0], tip, tone * 0.85, tone * 0.95, tone * 1.1); tri(base, tip, e[1], tone * 0.85, tone * 1.1, tone * 0.95); return; } // ไกล: 2 สามเหลี่ยม
  for (const s of [-1, 1]) {
    const o = st.map(([v, w]) => at((s * w * W) / 2, v * L, W * 0.16)), c = st.map(([v]) => at(0, v * L, 0));
    tri(base, o[0], c[0], tone * 0.8, edge, mid); for (let i = 1; i < o.length; i++) { tri(o[i - 1], o[i], c[i], edge, edge, mid); tri(o[i - 1], c[i], c[i - 1], edge, mid, mid); } tri(o.at(-1), tip, c.at(-1), edge, tone * 1.1, mid);
  }
}
const stalk = (B, a, b, w) => { const d = b.clone().sub(a), x = new THREE.Vector3().crossVectors(d, UP); if (x.lengthSq() < 1e-6) x.set(1, 0, 0); x.setLength(w); for (const q of [a.clone().sub(x), a.clone().add(x), b]) { B.pos.push(q.x, q.y, q.z); B.col.push(0.75, 0.55, 0.4); } };
const leafGeos = new Map();
// กิ่งย่อยหนึ่งกิ่ง (โคน y = -0.5 ปลาย y = 0.5): ใบเรียงเวียนรอบกิ่งแบบธรรมชาติ ใบประกอบ หรือใบเดี่ยวยาว
function sprig(shape, fine) {
  const key = `${shape}|${fine}`; if (leafGeos.has(key)) return leafGeos.get(key);
  const B = { pos: [], col: [] }, r = rnd(key), P = (x, y, z) => new THREE.Vector3(x, y, z), tone = () => 0.82 + r() * 0.3;
  if (shape === 'one' || shape === 'ribbon') { const n = 5, w = shape === 'one' ? 0.5 : 0.5; // ใบเดี่ยวยาว: โค้งหลายช่วง
    const wide = (t) => w * (shape === 'one' ? Math.pow(Math.sin(Math.PI * Math.min(1, 0.06 + t * 0.94)), 0.7) : Math.pow(Math.sin(Math.PI * (0.12 + 0.88 * t)), 0.8)), q = (t, s) => P(s * wide(t), t - 0.5, Math.abs(s) * 0.1 * wide(t) - 0.32 * t * t);
    for (let i = 0; i < n; i++) for (const s of [-1, 1]) { const a = i / n, b = (i + 1) / n; for (const [T, v] of [[[q(a, 0), q(a, s), q(b, s)], [1.18, 0.9, 0.9]], [[q(a, 0), q(b, s), q(b, 0)], [1.18, 0.9, 1.18]]]) T.forEach((p, j) => { B.pos.push(p.x, p.y, p.z); B.col.push(v[j], v[j], v[j] * 0.92); }); }
  } else if (shape === 'pinnate') { for (const [x0, a0] of [[-0.05, -0.35], [0.05, 0.4]]) { const b = P(0, -0.5, 0), dir = P(Math.sin(a0), Math.cos(a0), x0 * 3).normalize(), side = P(Math.cos(a0), -Math.sin(a0), 0); stalk(B, b, b.clone().addScaledVector(dir, 0.92), 0.008); for (let i = 0; i < 6; i++) for (const s of [-1, 1]) blade(B, b.clone().addScaledVector(dir, 0.2 + i * 0.125), side.clone().multiplyScalar(s).add(dir.clone().multiplyScalar(0.45)).add(P(0, 0, (r() - 0.5) * 0.4)), 0.22, 0.1, 0.45, tone(), fine === 'far' && fine); } }
  else if (shape === 'palmate') { for (const [x, y, z] of [[-0.22, 0.02, 0.1], [0.2, 0.1, -0.08], [0, 0.28, 0.05]]) { const c = P(x, y, z); stalk(B, P(0, -0.5, 0), c, 0.01); for (let i = 0; i < 5; i++) { const a = (i - 2) * 0.62; blade(B, c, P(Math.sin(a), Math.cos(a) * 0.8, (r() - 0.5) * 0.5 + 0.2), 0.32 - Math.abs(i - 2) * 0.04, 0.12, 0.55, tone(), fine === 'far' && fine); } } }
  else { const [k, q] = SHAPE[shape] || SHAPE.elliptic, n = fine === 'far' ? 6 : fine ? 8 : 7, L = fine === 'far' ? 0.5 : fine ? 0.4 : 0.44; stalk(B, P(0, -0.5, 0), P(0, 0.28, 0), 0.012);
    for (let i = 0; i < n; i++) { const t = i / (n - 1), a = i * 2.4 + r() * 0.5, up = 0.35 + t * 1.1, s = 0.8 + 0.3 * Math.sin(t * Math.PI); blade(B, P(0, -0.38 + t * 0.62, 0), P(Math.cos(a), up, Math.sin(a)), L * s, L * s * Math.max(q, 0.3), k, tone(), fine); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(B.pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(B.col, 3)); g.computeVertexNormals(); g.userData.keep = true; leafGeos.set(key, g); return g;
}
// ทางใบปาล์ม: ก้านกลางโค้งและใบย่อยเรียวยาวสองข้าง ห้อยลงตามน้ำหนัก
function frond() {
  if (leafGeos.has('frond')) return leafGeos.get('frond');
  const B = { pos: [], col: [] }, r = rnd('frond'), at = (t) => new THREE.Vector3(0, t - 0.5, -0.55 * t * t), n = 26;
  for (let i = 0; i < 6; i++) stalk(B, at(i / 6), at((i + 1) / 6), 0.018 * (1 - i / 8));
  for (let i = 0; i < n; i++) for (const s of [-1, 1]) { const t = 0.14 + (0.86 * i) / n, len = 0.5 * Math.sin(Math.PI * (0.16 + 0.74 * t)); blade(B, at(t), new THREE.Vector3(s, 0.55 + t * 0.7, 0.12 - 0.35 * r()), len, 0.052, 0.35, 0.85 + r() * 0.25, false, 0.5); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(B.pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(B.col, 3)); g.computeVertexNormals(); g.userData.keep = true; leafGeos.set('frond', g); return g;
}
// ดอกตามรูปจริง วาดด้วยสีจริงของดอก
const css = (c) => `#${new THREE.Color(c).getHexString()}`;
const shade = (c, k) => css(new THREE.Color(c).multiplyScalar(k));
function flowerTex(shape, color) {
  return canvasTex(`fl:${shape}:${color}`, 64, shape === 'raceme' ? 128 : 64, (g, w, h) => {
    g.clearRect(0, 0, w, h); const c = css(color), dark = shade(color, 0.75);
    const petals = (x, y, n, r, pw, col, rot = 0) => { for (let i = 0; i < n; i++) { const a = rot + (i / n) * Math.PI * 2; g.save(); g.translate(x, y); g.rotate(a); g.beginPath(); g.ellipse(r * 0.55, 0, r * 0.55, pw, 0.35, 0, Math.PI * 2); g.fillStyle = col; g.fill(); g.restore(); } };
    if (shape === 'star5') { petals(32, 32, 5, 28, 9, c, 0.3); g.beginPath(); g.arc(32, 32, 7, 0, 7); g.fillStyle = '#f2c94c'; g.fill(); }
    else if (shape === 'trumpet') { for (const [x, y, r] of [[22, 24, 13], [42, 22, 13], [32, 40, 14], [16, 42, 11], [48, 42, 11]]) { petals(x, y, 5, r, r * 0.45, c); g.beginPath(); g.arc(x, y, r * 0.3, 0, 7); g.fillStyle = '#f5e46a'; g.fill(); } }
    else if (shape === 'raceme') { g.strokeStyle = '#7a8a3a'; g.lineWidth = 2; g.beginPath(); g.moveTo(32, 0); g.lineTo(32, 124); g.stroke(); for (let y = 8; y < 124; y += 7) { const s = 1 - y / 150; petals(32 + Math.sin(y) * 10 * s, y, 5, 13 * s, 5 * s, c, y); } }
    else if (shape === 'umbel') { for (let i = 0; i < 26; i++) { const a = i * 2.4, r = Math.sqrt(i / 26) * 26; petals(32 + Math.cos(a) * r, 34 + Math.sin(a) * r * 0.8, 4, 7, 2.6, i % 3 ? c : dark, a); } }
    else if (shape === 'bract') { for (const [x, y] of [[20, 26], [44, 24], [32, 44], [14, 46], [50, 46]]) { petals(x, y, 3, 14, 7, c, x); g.beginPath(); g.arc(x, y, 2.5, 0, 7); g.fillStyle = '#fff8e0'; g.fill(); } }
    else { for (let i = 0; i < 40; i++) { const t = i / 40, y = 60 - t * 56, x = 32 + (Math.sin(i * 7.1) * (1 - t)) * 22; g.beginPath(); g.arc(x, y, 3.2, 0, 7); g.fillStyle = i % 4 ? c : dark; g.fill(); } }
  });
}
// เปลือกไม้: ลายแนวตั้งไม่สม่ำเสมอ · ลำปาล์ม: วงข้อ
const barkTex = (palm) => canvasTex(`bark:${palm}`, 64, 128, (g, w, h) => {
  g.fillStyle = '#d9d2c4'; g.fillRect(0, 0, w, h); const r = rnd('bark' + palm);
  if (palm) for (let y = 0; y < h; y += 9) { g.fillStyle = '#9d9282'; g.fillRect(0, y, w, 2); g.fillStyle = '#ece6da'; g.fillRect(0, y + 2, w, 1); }
  else for (let i = 0; i < 70; i++) { g.fillStyle = r() < 0.5 ? '#a89e8e' : '#efe9df'; g.fillRect(r() * w, r() * h, 1 + r() * 2, 8 + r() * 30); }
});
const leafMat = new Map();
// เขียวอมเหลืองแบบใบไม้กลางแดด (ท้องฟ้าสีฟ้าทำให้เขียวล้วนดูอมฟ้าเกินจริง)
const sunny = (c, k = 1) => new THREE.Color(c).multiply(new THREE.Color(1.5 * k, 1.02 * k, 0.5 * k)).getHex();
function leafMaterial(map, color, sel) { // map มีเฉพาะดอก ใบเป็นรูปทรงจริงสีตามจุด
  const k = `${map?.uuid}|${color}|${sel}`; if (leafMat.has(k)) return leafMat.get(k);
  const m = flutter(new THREE.MeshStandardMaterial({ map: map || null, vertexColors: !map, color: sel ? 0x6f9cff : color, alphaTest: map ? 0.45 : 0, side: THREE.DoubleSide, roughness: map ? 0.75 : 0.62, emissive: sel ? 0x2f6fed : map ? 0 : color, emissiveIntensity: sel ? 0.35 : 0.05 }));
  m.userData.depth = flutter(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: map || null, alphaTest: map ? 0.45 : 0, side: THREE.DoubleSide }), true);
  leafMat.set(k, m); return m;
}
const barkMat = (c, palm) => M(c, { map: barkTex(palm), roughness: 1 });
// ดอก: สองแผ่นตั้งฉากกัน
const CROSS = mergeGeometries([new THREE.PlaneGeometry(1, 1), new THREE.PlaneGeometry(1, 1).rotateY(Math.PI / 2)]);

// ---------- ประกอบต้นไม้ ----------
// ชิ้นทรงกระบอกจาก a ถึง b รัศมี r0 ที่โคน r1 ที่ปลาย (รวมกิ่งทั้งต้นเป็นชิ้นเดียว)
function limb(list, a, b, r0, r1, seg = 7) {
  const d = b.clone().sub(a), L = d.length(); if (L < 0.01) return;
  const g = new THREE.CylinderGeometry(r1, r0, L, seg, 1, false); g.translate(0, L / 2, 0);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, d.normalize())); g.translate(a.x, a.y, a.z); list.push(g);
}
// ใบหนึ่งแผ่น: โคนชี้เข้าหากิ่ง ปลายชี้ออก หน้าใบหงายรับแสง
const _m = new THREE.Matrix4(), _x = v3(), _z = v3();
function leafM(p, dir, w, l, roll, zs = 1) {
  const y = dir.clone().normalize(); _x.crossVectors(y, UP); if (_x.lengthSq() < 1e-4) _x.set(1, 0, 0); _x.normalize();
  _z.crossVectors(_x, y).normalize(); _x.applyAxisAngle(y, roll); _z.applyAxisAngle(y, roll);
  _m.makeBasis(_x.clone().multiplyScalar(w), y.clone().multiplyScalar(l), _z.clone().multiplyScalar(zs)); _m.setPosition(p.x + y.x * l * 0.5, p.y + y.y * l * 0.5, p.z + y.z * l * 0.5); return _m.clone();
}
// รวมแผ่นใบหรือดอกเป็น InstancedMesh เดียว สีแต่ละแผ่นต่างกันเล็กน้อย
function instanced(geo, material, mats, r, vary = 0.18) {
  if (!mats.length) return null;
  const o = new THREE.InstancedMesh(geo, material, mats.length), c = new THREE.Color();
  let y0 = Infinity, y1 = -Infinity; for (const x of mats) { y0 = Math.min(y0, x.elements[13]); y1 = Math.max(y1, x.elements[13]); }
  mats.forEach((x, i) => { o.setMatrixAt(i, x); const k = (1 - vary / 2 + r() * vary) * (vary > 0.15 ? 0.62 + 0.5 * ((x.elements[13] - y0) / (y1 - y0 || 1)) : 1) * (x.ao ?? 1); /* ใต้พุ่มและด้านในมืดกว่ายอด */ o.setColorAt(i, c.setRGB(k, k * (0.97 + r() * 0.06), k)); });
  o.castShadow = true; o.receiveShadow = true; if (material.userData.depth) o.customDepthMaterial = material.userData.depth; return o;
}
// กระจุกใบรอบจุด c ขนาด R (รี: ry ต่อ R) · n แผ่น · out = ทิศหลักของใบ
function cluster(r, c, R, ry, n, size, list, out, in0 = 0.55) { // in0 = ใบชั้นในสุด (สัดส่วนของรัศมี)
  for (let i = 0; i < n; i++) {
    const u = r() * 2 * Math.PI, v = Math.acos(2 * r() - 1), s = in0 + (1 - in0) * Math.cbrt(r());
    const d = v3(Math.sin(v) * Math.cos(u), Math.cos(v) * ry, Math.sin(v) * Math.sin(u)), p = c.clone().addScaledVector(d, R * s);
    const dir = (out ? out.clone() : d.clone()).add(v3((r() - 0.5) * 0.9, 0.35 + r() * 0.5, (r() - 0.5) * 0.9));
    const l = size * (0.75 + r() * 0.5); const M1 = leafM(p, dir, l, l, (r() - 0.5) * 2.4, l); M1.ao = 0.5 + 0.55 * s; list.push(M1);
  }
}
// ดอกบนผิวทรงพุ่ม: hang = ช่อห้อย (ราชพฤกษ์)
function blooms(r, centers, n, size, list, hang) {
  for (let i = 0; i < n; i++) {
    const [c, R, ry] = centers[Math.floor(r() * centers.length)], u = r() * 2 * Math.PI, v = Math.acos(0.9 - 1.6 * r());
    const p = c.clone().add(v3(Math.sin(v) * Math.cos(u) * R * 0.95, Math.cos(v) * R * ry * (hang ? 0.4 : 0.95), Math.sin(v) * Math.sin(u) * R * 0.95));
    const s = size * (0.8 + r() * 0.4);
    list.push(hang ? new THREE.Matrix4().compose(p.add(v3(0, -s * 0.9, 0)), new THREE.Quaternion().setFromAxisAngle(UP, r() * 3), v3(s * 0.45, s * 1.8, s * 0.45)) : new THREE.Matrix4().compose(p, new THREE.Quaternion().setFromEuler(new THREE.Euler((r() - 0.5) * 0.8 - 0.4, r() * 6, 0)), v3(s, s, s)));
  }
}

function plant(p, P, sel) {
  const Y = youngSize(P), r = rnd(p.id + p.t), s = 0.85 + r() * 0.3, H = Y.h * s, D = Y.d * s, form = P.form || 'mound';
  const root = new THREE.Group(), body = new THREE.Group(), crown = new THREE.Group(); root.add(body);
  const yaw = r() * Math.PI * 2, wood = [], crownWood = [], leaves = [], flowers = [], fruits = [];
  let crownTop = null, flex = P.flex ?? 0.4, shape = P.leafShape || 'elliptic', leafGeo = sprig(shape, !(P.kind === 'tree')), farGeo = sprig(shape, 'far'), leafSize = 0.5, fl = null;
  const flowerSize = { raceme: 0.42, trumpet: 0.3, star5: 0.12, umbel: 0.11, bract: 0.13, panicle: 0.25 }[P.flowerShape] * (P.kind === 'tree' ? 0.62 : 1) || 0.15;
  const tree = P.kind === 'tree';
  if (tree) {
    const th = form === 'candelabra' ? H * 0.25 : form === 'tiered' ? H * 0.3 : H * 0.38, lean = v3((r() - 0.5) * 0.25, 1, (r() - 0.5) * 0.25).normalize();
    const top = lean.clone().multiplyScalar(th), rt = 0.035 + D * 0.02;
    limb(wood, v3(0, -0.05, 0), top, rt * 1.25, rt * 0.85, 9);
    limb(wood, v3(0, 0, 0), v3(rt * 2, -0.02, 0), rt * 0.6, rt * 0.2); limb(wood, v3(0, 0, 0), v3(-rt * 1.5, -0.02, rt), rt * 0.5, rt * 0.2); // รากโผล่
    const at = (q) => q.clone().sub(top); crownTop = top; // พิกัดในทรงพุ่ม (หมุนรอบยอดลำต้น)
    const ends = [];
    if (form === 'tiered') { // หูกระจง: ลำตรงถึงยอด กิ่งแผ่เป็นชั้น
      limb(crownWood, at(top), at(v3(top.x, H * 0.93, top.z)), rt * 0.85, rt * 0.2, 7);
      const tiers = 5; for (let t = 0; t < tiers; t++) { const y = th + ((H * 0.84 - th) * t) / (tiers - 1), R = (D / 2) * (1 - t / (tiers + 1.2)), n = 5; for (let k = 0; k < n; k++) { const a = (k / n) * Math.PI * 2 + t * 0.7 + r() * 0.4, e = v3(top.x + Math.cos(a) * R, y + R * 0.14, top.z + Math.sin(a) * R); limb(crownWood, at(v3(top.x, y, top.z)), at(e), rt * 0.35, rt * 0.08, 5); ends.push([at(e), R * 0.42, 0.28]); ends.push([at(v3(top.x + Math.cos(a) * R * 0.55, y + 0.15, top.z + Math.sin(a) * R * 0.55)), R * 0.35, 0.3]); } }
      ends.push([at(v3(top.x, H * 0.92, top.z)), D * 0.1, 0.7]); // ยอดมีใบ ไม่ใช่กิ่งโล้น
      leafSize = 0.24;
    } else if (form === 'candelabra') { // ลีลาวดี: กิ่งอวบแตกเป็นง่าม ใบเป็นกระจุกที่ปลายกิ่ง
      const fork = (a, dir, L, rad, depth) => { const b = a.clone().addScaledVector(dir, L); limb(crownWood, at(a), at(b), rad, rad * 0.8, 7); if (depth) for (let k = 0; k < 2 + (r() < 0.4 ? 1 : 0); k++) { const d = dir.clone().add(v3((r() - 0.5) * 1.4, 0.55, (r() - 0.5) * 1.4)).normalize(); fork(b, d, L * 0.8, rad * 0.78, depth - 1); } else ends.push([at(b).add(v3(0, 0.06, 0)), 0.24, 0.55]); };
      for (let k = 0; k < 3; k++) { const a = yaw + (k / 3) * Math.PI * 2; fork(top, v3(Math.cos(a) * 0.7, 1, Math.sin(a) * 0.7).normalize(), (H - th) * 0.32, rt * 0.75, 2); }
      leafSize = 0.38;
      for (const [c] of ends) for (let i = 0; i < 15; i++) { const a = i * 2.4 + r() * 0.6, d = v3(Math.cos(a), 0.1 + (i / 15) * 1.5, Math.sin(a)); leaves.push(leafM(c.clone().add(v3(0, -0.1, 0)), d, P.leafSize[1] * 1.3, P.leafSize[0] * 0.95, (r() - 0.5) * 0.4, P.leafSize[0] * 0.8)); }
      leafGeo = farGeo = sprig('one', true);
    } else { // ทรงพุ่มกลม รี หรือโปร่ง: กิ่งหลัก 4–6 กิ่ง แตกกิ่งรอง
      const n = form === 'dome' ? 6 : 5, spread = form === 'oval' ? 0.65 : form === 'open' ? 1.05 : 0.95, ch = H - th;
      for (let k = 0; k < n; k++) {
        const a = yaw + (k / n) * Math.PI * 2 + r() * 0.5, out = v3(Math.cos(a) * spread, 0.85 + r() * 0.4, Math.sin(a) * spread).normalize(), L = ch * (0.45 + r() * 0.15), b = top.clone().addScaledVector(out, L);
        limb(crownWood, at(top), at(b), rt * 0.6, rt * 0.25, 6);
        for (let j = 0; j < 2; j++) { const o2 = out.clone().add(v3((r() - 0.5) * 1.2, 0.3, (r() - 0.5) * 1.2)).normalize(), c = b.clone().addScaledVector(o2, L * 0.45); limb(crownWood, at(b), at(c), rt * 0.25, rt * 0.08, 5); ends.push([at(c), D * (form === 'dome' ? 0.24 : 0.2), form === 'oval' ? 1.1 : 0.75]); }
        ends.push([at(b), D * 0.2, 0.8]);
      }
      ends.push([v3(0, ch * 0.62, 0), D * (form === 'dome' ? 0.32 : 0.26), form === 'oval' ? 1.15 : 0.75]);
      leafSize = form === 'open' ? 0.36 : 0.3;
    }
    if (form !== 'candelabra') for (const [c, R, ry] of ends) { cluster(r, c, R * (0.85 + r() * 0.35), ry * (0.85 + r() * 0.3), Math.round((form === 'open' ? 150 : 210) * (0.3 + R * R)), leafSize * (P.leafShape === 'pinnate' || P.leafShape === 'palmate' ? 1.2 : 1), leaves); }
    if (P.flower) blooms(r, form === 'candelabra' ? ends.map(([c]) => [c.clone().add(v3(0, 0.08, 0)), 0.15, 0.6]) : ends, form === 'candelabra' ? 60 : form === 'open' ? 70 : 90, flowerSize, flowers, P.flowerShape === 'raceme');
    if (P.fruit) for (let i = 0; i < 26; i++) { const [c, R] = ends[Math.floor(r() * ends.length)], a = r() * 6.3; fruits.push(new THREE.Matrix4().compose(c.clone().add(v3(Math.cos(a) * R * 0.8, -R * 0.55, Math.sin(a) * R * 0.8)), new THREE.Quaternion(), v3(0.055, 0.08, 0.05))); }
    fl = P.flowerShape;
  } else if (P.kind === 'palm' || P.kind === 'clump') {
    const n = P.kind === 'clump' ? 8 : 1; leafGeo = farGeo = frond();
    for (let c = 0; c < n; c++) {
      const ca = c * 2.4 + r() * 0.5, cr = 0.07 + 0.09 * Math.sqrt(c), ox = n > 1 ? Math.cos(ca) * cr : 0, oz = n > 1 ? Math.sin(ca) * cr : 0, h = H * (n > 1 ? 0.25 + r() * 0.35 : 0.92), bend = n > 1 ? 0.2 + r() * 0.2 : 0.35; // หมากเหลือง: ลำเล็กเอนออกจากกลางกอ
      const base = v3(ox, 0, oz), mid = n > 1 ? v3(ox + Math.cos(ca) * bend * h * 0.4, h * 0.5, oz + Math.sin(ca) * bend * h * 0.4) : v3(ox + bend * h * 0.25, h * 0.5, oz), tip = n > 1 ? v3(ox + Math.cos(ca) * bend * h, h, oz + Math.sin(ca) * bend * h) : v3(ox + bend * h * 0.6, h, oz + (r() - 0.5) * 0.2), rad = n > 1 ? 0.017 : 0.11;
      limb(wood, base, mid, rad * 1.25, rad, 8); limb(wood, mid, tip, rad, rad * 0.85, 8);
      const nf = n > 1 ? 7 : 14, L = (P.leafSize?.[0] || 3) * (n > 1 ? 0.6 + r() * 0.4 : 1) * s * Y.k;
      for (let k = 0; k < nf; k++) { const a = (k / nf) * Math.PI * 2 + r() * 0.4, up = n > 1 ? 0.7 + r() * 1.5 : k % 3 === 0 ? 0.9 : 0.25 + r() * 0.4, d = v3(Math.cos(a), up, Math.sin(a)).normalize(); leaves.push(leafM(tip, d, L * 0.8, L, (r() - 0.5) * 0.5, L * (0.45 + r() * 0.3))); }
      if (n === 1) for (let k = 0; k < 9; k++) { const a = r() * 6.3; fruits.push(new THREE.Matrix4().compose(tip.clone().add(v3(Math.cos(a) * 0.22, -0.18 - r() * 0.2, Math.sin(a) * 0.22)), new THREE.Quaternion(), v3(0.13, 0.15, 0.13))); }
    }
    flex = P.flex ?? 0.8;
  } else if (P.kind === 'hedge') {
    // ทรงพุ่มโค้งมนผิวไม่เรียบ ต่อกับต้นข้าง ๆ เป็นแถว: ลำต้นหลายลำจากดิน ใบแน่นด้านนอก บางและมืดด้านใน มียอดอ่อนแทงขึ้น
    const w = P.gap * 1.3, h = H * (0.93 + r() * 0.14), d = D * (0.88 + r() * 0.16), l0 = P.leafSize[0] * 3.4, n = Math.min(320, Math.round((2 * (w * h + d * h) + w * d) / (l0 * l0 * 0.32))), b1 = r() * 6.3, b2 = r() * 6.3;
    const lump = (a, v) => 1 + 0.09 * Math.sin(a * 3 + b1) * Math.sin(v * 4 + b2) + 0.06 * Math.sin(a * 5 + b2 + v * 3), skin = (a, v) => { const x = Math.sin(v) * Math.cos(a), y = Math.cos(v), z = Math.sin(v) * Math.sin(a), k = lump(a, v) / Math.pow(Math.abs(x) ** 2.8 + Math.abs(y) ** 2.8 + Math.abs(z) ** 2.8, 1 / 2.8); return v3(x * k, y * k, z * k); };
    const side = (a, y) => { const c = Math.cos(a), z = Math.sin(a), k = (lump(a, 1.6 - y * 1.4) * Math.pow(1 - Math.abs(y) ** 2.8, 1 / 2.8)) / Math.pow(Math.abs(c) ** 2.8 + Math.abs(z) ** 2.8, 1 / 2.8); return v3(c * k, y, z * k); }; // ผิวด้านข้างที่ระดับ y (-1 ถึง 1)
    const place = (q, s) => v3(q.x * s * w * 0.5, h * 0.53 + q.y * s * h * 0.45, q.z * s * d * 0.5);
    for (let k = 0; k < 5; k++) { const a = (k / 5) * 6.3 + r(), foot = v3(Math.cos(a) * 0.04, -0.02, Math.sin(a) * 0.04), knee = v3(Math.cos(a) * w * 0.2, h * 0.35, Math.sin(a) * d * 0.2); limb(wood, foot, knee, 0.014, 0.01, 5); limb(wood, knee, place(skin(a, 0.7), 0.85), 0.01, 0.004, 4); }
    for (let i = 0; i < n; i++) { const a = r() * 6.3, q = i % 5 ? side(a, -0.93 + 1.88 * r()) : skin(a, r() * 0.9), s = i % 5 < 3 ? 0.84 + r() * 0.17 : 0.35 + r() * 0.45, dir = q.clone().normalize().add(v3((r() - 0.5) * 0.9, 0.35 + r() * 0.4, (r() - 0.5) * 0.9)), l = l0 * (0.8 + r() * 0.45), M1 = leafM(place(q, s), dir, l, l, r() * 6.3, l); M1.ao = 0.25 + 0.75 * s * s; leaves.push(M1); }
    for (let i = 0; i < 9; i++) { const a = r() * 6.3, q = skin(a, r() * 0.7), l = l0 * (1.1 + r() * 0.6), M1 = leafM(place(q, 0.97), v3((r() - 0.5) * 0.5, 1, (r() - 0.5) * 0.5), l * 0.8, l, r() * 6.3, l * 0.8); M1.ao = 1.18; leaves.push(M1); }
    if (P.flower) for (let i = 0; i < 14; i++) flowers.push(new THREE.Matrix4().compose(place(skin(r() * 6.3, r() * 1.3), 1.04), new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2 + 0.3, 0, r() * 6)), v3(0.05, 0.05, 0.05)));
    fl = P.flowerShape;
  } else { // ไม้พุ่ม
    const stems = form === 'cane' ? 2 + Math.floor(r() * 2) : 5;
    if (form === 'cane') { // หมากผู้หมากเมีย: ลำเล็กตั้งตรง ใบเรียวยาวเป็นกระจุกที่ปลายลำ
      for (let k = 0; k < stems; k++) { const tip = v3((r() - 0.5) * 0.25, H * (0.65 + r() * 0.3), (r() - 0.5) * 0.25); limb(wood, v3(tip.x * 0.3, 0, tip.z * 0.3), tip, 0.022, 0.016, 5); for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2 + r(), up = 0.35 + r() * 1.1, d = v3(Math.cos(a), up, Math.sin(a)); leaves.push(leafM(tip.clone().add(v3(0, -0.05 * i / 14, 0)), d, P.leafSize[1] * 1.3, P.leafSize[0] * (0.8 + r() * 0.4), (r() - 0.5) * 0.5, P.leafSize[0] * 0.9)); } }
      leafGeo = farGeo = sprig('ribbon', true);
    } else {
      const ry = form === 'upright' ? 1.25 : form === 'arching' ? 0.7 : 0.8, R = D / 2, c = v3(0, H * 0.52, 0);
      for (let k = 0; k < stems; k++) { const a = (k / stems) * 6.3 + r(), e = v3(Math.cos(a) * R * (form === 'arching' ? 0.95 : 0.5), H * (form === 'arching' ? 0.75 : 0.8), Math.sin(a) * R * (form === 'arching' ? 0.95 : 0.5)); limb(wood, v3(0, 0, 0), e, 0.025, 0.01, 5); }
      const size = Math.max(0.12, P.leafSize[0] * 2.4), n = Math.round(Math.min(520, 120 + R * R * 950));
      cluster(r, c, R, ry, n, size, leaves, null, 0.15);
      if (P.flower) blooms(r, [[c, R, ry]], form === 'arching' ? 46 : 30, flowerSize * (form === 'arching' ? 1.3 : 1), flowers, false);
      fl = P.flowerShape;
    }
  }
  // ประกอบ: ลำต้นอยู่ใน body (เอนทั้งต้นเล็กน้อย) ส่วนทรงพุ่มอยู่ใน crown (ไหวมากกว่า)
  const spin = new THREE.Group(); spin.rotation.y = yaw; body.add(spin);
  const add = (grp, o) => { if (o) { o.castShadow = true; o.receiveShadow = true; grp.add(o); } return o; };
  if (wood.length) add(spin, new THREE.Mesh(mergeGeometries(wood), barkMat(P.trunk || 0x6b4f37, P.kind === 'palm' || P.kind === 'clump')));
  const cs = new THREE.Group(); cs.rotation.y = yaw; crown.add(cs); if (crownTop) crown.position.copy(crownTop.clone().applyAxisAngle(UP, yaw)); body.add(crown);
  const tgt = tree ? cs : spin;
  if (crownWood.length) add(tgt, new THREE.Mesh(mergeGeometries(crownWood), barkMat(P.trunk || 0x6b4f37, false)));
  const lm = leafMaterial(null, sunny(P.leaf, tree ? 0.95 : 1.12), sel);
  const foliage = add(tgt, instanced(leafGeo, lm, leaves, r));
  if (flowers.length && P.flower) add(tgt, instanced(CROSS, leafMaterial(flowerTex(fl, P.flower), 0xffffff, false), flowers, r, 0.1));
  if (fruits.length) add(tgt, instanced(new THREE.SphereGeometry(1, 8, 6), M(P.fruit, { roughness: 0.6 }), fruits, r, 0.2));
  root.position.copy(V(p.at[0], 0, p.at[1]));
  root.userData.sway = { foliage, nearGeo: leafGeo, farGeo, full: leaves.length, thin: P.kind === 'palm' || form === 'cane' || form === 'candelabra' ? 1 : tree ? 0.6 : 0.5, root, body, crown, flex, ph: -(p.at[0] * WDIR[0] + p.at[1] * WDIR[1]) * 0.45 + r() * 0.9, tree }; // ลมถึงต้นที่อยู่ต้นลมก่อน
  return root;
}

// พื้นแต่ละชนิดรวมเป็นแผ่นเดียว (ต่อช่องที่อยู่ติดกันในแถวเดียวกันเป็นสี่เหลี่ยม)
function surfaces(Z, real) {
  const g = new THREE.Group(), by = {};
  for (let j = 0; j < Z.ny; j++) for (let i = 0; i < Z.nx; ) {
    const k = Z.cell[j * Z.nx + i]; let e = i; while (e + 1 < Z.nx && Z.cell[j * Z.nx + e + 1] === k) e++;
    if (ZONES[k]) (by[k] ||= []).push([Z.S.x0 + i * 0.25, Z.S.x0 + (e + 1) * 0.25, Z.S.y0 + j * 0.25, Z.S.y0 + (j + 1) * 0.25]);
    i = e + 1;
  }
  const lift = { lawn: 0.012, gravel: 0.014, bed: 0.016, walk: 0.03, drive: 0.035 };
  for (const [k, R] of Object.entries(by)) {
    if (real && k === 'lawn') continue; // โหมดสมจริงใช้พื้นหญ้าของฉาก
    const pos = [], uv = [], h = lift[k];
    for (const [x0, x1, y0, y1] of R) { const a = V(x0, h, y0), b = V(x1, h, y0), c = V(x1, h, y1), d = V(x0, h, y1); pos.push(...a.toArray(), ...b.toArray(), ...c.toArray(), ...a.toArray(), ...c.toArray(), ...d.toArray()); uv.push(x0, y0, x1, y0, x1, y1, x0, y0, x1, y1, x0, y1); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.computeVertexNormals();
    const o = new THREE.Mesh(geo, M(ZONES[k][1], { side: THREE.DoubleSide, map: groundTex(k) })); o.receiveShadow = true; g.add(o);
  }
  return g;
}
// ผิวพื้นสวน: หญ้า กรวด ดินปลูก คอนกรีต (ทำซ้ำทุก 2 ม.)
function groundTex(k) {
  const t = canvasTex(`ground:${k}`, 128, 128, (g, w, h) => {
    const r = rnd(k); g.fillStyle = '#e6e6e6'; g.fillRect(0, 0, w, h);
    const n = k === 'lawn' ? 2200 : k === 'gravel' ? 700 : k === 'bed' ? 900 : 500;
    for (let i = 0; i < n; i++) { const x = r() * w, y = r() * h, v = Math.floor(170 + r() * 85); g.fillStyle = `rgb(${v},${v},${v})`; if (k === 'lawn') g.fillRect(x, y, 1, 3 + r() * 3); else if (k === 'gravel') { g.beginPath(); g.ellipse(x, y, 1.5 + r() * 2.5, 1 + r() * 2, r() * 3, 0, 7); g.fill(); } else g.fillRect(x, y, 1 + r() * 2, 1 + r() * 2); }
    if (k === 'walk' || k === 'drive') { g.fillStyle = '#b4b4b4'; g.fillRect(0, 0, w, 1.5); g.fillRect(0, 0, 1.5, h); }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(0.5, 0.5); return t;
}

// รั้วเหล็กโปร่ง: ฐานก่อฉาบ เสา ค.ส.ล. มีหัวเสา ซี่เหล็กตั้ง เสาประตูใหญ่กว่า · ประตูรั้วแสดงแบบเปิดอยู่ ทางเข้าจึงโล่ง
function fence3d(Z, real) {
  const g = new THREE.Group(), F = fenceOf(Z), S = Z.S, wall = M(real ? 0xe6dfd2 : 0xc9ccd0), cap = M(real ? 0xa79f92 : 0x9a9fa5), iron = M(real ? 0x33373a : 0x7c8288, { metalness: 0.35, roughness: 0.5 });
  const box = (mt, w, h, d, x, y, z, turn = 0) => { const o = new THREE.Mesh(GEO.box, mt); o.scale.set(w, h, d); o.position.copy(V(x, y, z)); o.rotation.y = turn; o.castShadow = o.receiveShadow = true; g.add(o); return o; };
  const bars = [], q0 = new THREE.Quaternion(), bar = (x, y, h, b) => bars.push(new THREE.Matrix4().compose(V(x, b + h / 2, y), q0, new THREE.Vector3(0.022, h, 0.022)));
  // แผงซี่เหล็กจาก p ถึง q ระดับ b ถึง t
  const panel = (p, q, b, t, gap = 0.13) => { const L = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.max(1, Math.round(L / gap)), turn = Math.atan2(q[1] - p[1], q[0] - p[0]), c = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]; for (const h of [b + 0.05, t - 0.05]) box(iron, L, 0.045, 0.035, c[0], h, c[1], turn); for (let k = 1; k < n; k++) bar(p[0] + ((q[0] - p[0]) * k) / n, p[1] + ((q[1] - p[1]) * k) / n, t - b - 0.06, b + 0.03); };
  for (const [p, q] of F.runs) { const L = Math.hypot(q[0] - p[0], q[1] - p[1]), turn = Math.atan2(q[1] - p[1], q[0] - p[0]); box(wall, L, 0.38, 0.1, (p[0] + q[0]) / 2, 0.19, (p[1] + q[1]) / 2, turn); panel(p, q, 0.42, 1.5); }
  for (const p of F.posts) { const w = p.gate ? 0.26 : 0.16, h = p.gate ? 1.8 : 1.58; box(wall, w, h, w, p.at[0], h / 2, p.at[1]); box(cap, w + 0.07, 0.05, w + 0.07, p.at[0], h + 0.025, p.at[1]); }
  for (const e of F.gates) {
    const W = e.x1 - e.x0, h = 1.6;
    if (e.car) { // บานเลื่อน: เปิดไปเก็บหลังรั้วฝั่งที่ยาวกว่า รางฝังพื้น
      const right = S.x1 - e.x1 > e.x0 - S.x0, room = right ? S.x1 - e.x1 : e.x0 - S.x0, l = Math.min(W, Math.max(room - 0.2, 0.4)), x0 = right ? e.x1 + 0.1 : e.x0 - 0.1 - l, y = S.y0 + 0.24, n = Math.max(1, Math.ceil(W / l));
      box(iron, W, 0.012, 0.05, (e.x0 + e.x1) / 2, 0.042, y);
      for (let k = 0; k < Math.min(n, 3); k++) { const z = y + k * 0.09, p = [x0, z], q = [x0 + l, z]; panel(p, q, 0.08, h, 0.11); for (const u of [p, q]) box(iron, 0.05, h - 0.06, 0.05, u[0], h / 2 + 0.03, u[1]); box(iron, l, 0.045, 0.035, x0 + l / 2, 0.8, z); }
    } else { const p = [e.x0 + 0.16, S.y0 + 0.1], q = [e.x0 + 0.16, S.y0 + 0.1 + W - 0.32]; panel(p, q, 0.08, h, 0.11); for (const u of [p, q]) box(iron, 0.05, h - 0.06, 0.05, u[0], h / 2 + 0.03, u[1]); box(iron, W - 0.32, 0.045, 0.035, p[0], 0.8, (p[1] + q[1]) / 2, Math.PI / 2); } // บานเปิด: เปิดเข้าในที่ดิน
  }
  if (bars.length) { const o = new THREE.InstancedMesh(GEO.box, iron, bars.length); bars.forEach((x, i) => o.setMatrixAt(i, x)); o.castShadow = true; g.add(o); }
  return g;
}

export function buildGarden(m, sel, real = false) {
  const g = new THREE.Group(), G0 = gardenOf(m), Z = zones(m, G0.style), S = Z.S, sway = [];
  g.add(surfaces(Z, real));
  g.add(fence3d(Z, real));
  for (const p of G0.plants) { const P = PLANTS[p.t]; if (P) { const o = plant(p, P, sel?.kind === 'plant' && sel.id === p.id); o.userData.kind = 'plant'; o.userData.id = p.id; sway.push(o.userData.sway); g.add(o); } }
  // ลม: ทั้งต้นเอนเล็กน้อยตามทิศลม ทรงพุ่มไหวมากกว่าและมีลมกระโชกเป็นระยะ
  let turn = 0;
  g.userData.tick = (t, cam) => {
    // ต้นที่อยู่ไกลใช้ใบน้อยลง (ใบเรียงแบบสุ่ม จึงบางลงเท่ากันทั้งพุ่ม) ภาพจึงลื่นแม้มีไม้พุ่มนับร้อยต้น
    if (cam && turn++ % 12 === 0) for (const s of sway) if (s.foliage) { const d = s.root.position.distanceTo(cam.position), k = d < 7 ? 1 : d > 20 ? s.thin : 1 - ((1 - s.thin) * (d - 7)) / 13; s.foliage.count = Math.ceil(s.full * k); s.foliage.geometry = d > (s.tree ? 12 : 8.5) ? s.farGeo : s.nearGeo; }
    WIND.time.value = t; const w = WIND.wind.value;
    for (const s of sway) {
      const gust = 0.55 + 0.45 * Math.sin(t * 0.45 + s.ph) * Math.sin(t * 1.3 + s.ph * 1.7), osc = Math.sin(t * (1.6 + s.flex) + s.ph);
      const a = w * s.flex * (0.06 * gust + 0.035 * osc), b = s.tree ? w * s.flex * (0.07 * gust + 0.045 * Math.sin(t * 2.3 + s.ph)) : 0;
      s.body.rotation.set(-a * WDIR[1], 0, -a * WDIR[0]); s.crown.rotation.set(-b * WDIR[1], 0, -b * WDIR[0]);
    }
  };
  return g;
}
