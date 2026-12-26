// รูปด้าน/รูปตัดเป็นเส้นเวกเตอร์จริงแบบ CAD: หาเส้นขอบจากโมเดล 3 มิติ แล้วตัดส่วนที่ถูกบังออกด้วยภาพความลึก
// ผลเป็นเมตรในระบบของรูป [u, h, u, h] ใช้ได้ทั้งชุดแบบ A3 (SVG) และ DXF
import * as THREE from 'three';

const FAR = 200, NEAR = 0.1, EYE = 80;
const CLS = { wall: 1, glass: 2, roof: 3, siding: 4 };

const depthMat = (cls) => new THREE.ShaderMaterial({
  uniforms: { cls: { value: cls / 8 } }, side: THREE.DoubleSide, clipping: true, blending: THREE.NoBlending,
  vertexShader: '#include <clipping_planes_pars_vertex>\nvoid main(){ vec4 mvPosition = modelViewMatrix * vec4(position,1.0); gl_Position = projectionMatrix * mvPosition;\n#include <clipping_planes_vertex>\n}',
  fragmentShader: '#include <clipping_planes_pars_fragment>\nuniform float cls; void main(){\n#include <clipping_planes_fragment>\nfloat z = gl_FragCoord.z * 255.0; float a = floor(z); z = fract(z) * 255.0; float b = floor(z); gl_FragColor = vec4(a / 255.0, b / 255.0, fract(z), cls); }',
});

// from = ทิศที่ผู้มองยืน ('-y' = ด้านหน้า) · b = กรอบภาพ {u0,u1,h0,h1} · cut = ระยะแนวตัด
export function vectorView(v3, from, b, cut) {
  const sgn = from[0] === '-' ? -1 : 1, ax = from[1], s = from === '+y' || from === '-x' ? -1 : 1, M = v3.mats, R = v3.renderer;
  const wide = b.u1 - b.u0, high = b.h1 - b.h0, ppm = Math.min(170, 4000 / wide, 4000 / high), W = Math.round(wide * ppm), H = Math.round(high * ppm), left = Math.min(s * b.u0, s * b.u1);
  // ---- ภาพความลึกและชนิดผิว ----
  const mats = Object.fromEntries(Object.entries(CLS).map(([k, c]) => [k, depthMat(c)])), scene = new THREE.Scene(), src = [];
  v3.arch.updateMatrixWorld(true);
  v3.arch.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh) return;
    const cls = o.material === M.glass ? 'glass' : o.userData.roof || o.material === M.roof || o.material === M.roofTile || o.material === v3.casterMat ? 'roof' : o.material === M.siding || o.material.userData?.siding ? 'siding' : 'wall';
    const mesh = new THREE.Mesh(o.geometry, mats[cls]); mesh.matrixAutoUpdate = false; mesh.matrix.copy(o.matrixWorld); mesh.frustumCulled = false; scene.add(mesh); src.push(o);
  });
  const cam = new THREE.OrthographicCamera(-wide / 2, wide / 2, high / 2, -high / 2, NEAR, FAR), cu = (b.u0 + b.u1) / 2, ch = (b.h0 + b.h1) / 2, at = (d) => (ax === 'y' ? new THREE.Vector3(cu, ch, -d) : new THREE.Vector3(d, ch, -cu));
  cam.position.copy(at(sgn * EYE)); cam.lookAt(at(sgn * EYE - sgn)); cam.updateMatrixWorld();
  const rt = new THREE.WebGLRenderTarget(W, H, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false }), px = new Uint8Array(W * H * 4);
  const keep = { planes: R.clippingPlanes, color: R.getClearColor(new THREE.Color()), alpha: R.getClearAlpha(), target: R.getRenderTarget() };
  R.clippingPlanes = cut === undefined ? [] : [ax === 'y' ? new THREE.Plane(new THREE.Vector3(0, 0, sgn), sgn * cut) : new THREE.Plane(new THREE.Vector3(-sgn, 0, 0), sgn * cut)];
  R.setRenderTarget(rt); R.setClearColor(0xffffff, 0); R.clear(); R.render(scene, cam); R.readRenderTargetPixels(rt, 0, 0, W, H, px);
  R.setRenderTarget(keep.target); R.setClearColor(keep.color, keep.alpha); R.clippingPlanes = keep.planes;
  rt.dispose(); Object.values(mats).forEach((m) => m.dispose());
  // ระยะจากผู้มองเป็นเมตร (นอกโมเดล = ไกลสุด)
  const D = new Float32Array(W * H), C = new Uint8Array(W * H);
  for (let i = 0, j = 0; i < D.length; i++, j += 4) { C[i] = Math.round((px[j + 3] / 255) * 8); D[i] = C[i] ? NEAR + (FAR - NEAR) * ((px[j] + (px[j + 1] + px[j + 2] / 255) / 255) / 255) : FAR; }
  const depth = (x, y) => (x < 0 || y < 0 || x >= W || y >= H ? FAR : D[(y | 0) * W + (x | 0)]), klass = (x, y) => (x < 0 || y < 0 || x >= W || y >= H ? 0 : C[(y | 0) * W + (x | 0)]);

  // ---- เส้นขอบ: แยกน้ำหนักเป็นเส้นรอบนอก เส้นต่างระนาบ และเส้นรายละเอียด ----
  const out = { outline: [], edge: [], fine: [], hatch: [] }, near = cut === undefined ? 0 : EYE - sgn * cut + 0.002, v = new THREE.Vector3();
  const world = (a, i, mw) => { v.fromBufferAttribute(a, i).applyMatrix4(mw); return ax === 'y' ? [s * v.x, v.y, EYE + sgn * v.z] : [s * -v.z, v.y, EYE - sgn * v.x]; };
  const line = (p, q) => {
    if (Math.max(p[2], q[2]) < near) return;
    if (p[2] < near || q[2] < near) { const t = (near - p[2]) / (q[2] - p[2]), c = [0, 1, 2].map((k) => p[k] + (q[k] - p[k]) * t); if (p[2] < near) p = c; else q = c; }
    const L = Math.hypot(q[0] - p[0], q[1] - p[1]); if (L < 0.012) return;
    const n = Math.max(2, Math.ceil(L * ppm)), nx = -(q[1] - p[1]) / L, ny = (q[0] - p[0]) / L, kind = new Uint8Array(n + 1);
    for (let i = 0; i <= n; i++) {
      const t = Math.min(1 - 0.5 / n, Math.max(0.5 / n, i / n)), x = (p[0] + (q[0] - p[0]) * t - left) * ppm, y = (p[1] + (q[1] - p[1]) * t - b.h0) * ppm, d = p[2] + (q[2] - p[2]) * t;
      let far = 0; for (let a = -1; a <= 1; a++) for (let c = -1; c <= 1; c++) far = Math.max(far, depth(x + a, y + c));
      if (d > far + 0.012) continue;
      const l1 = depth(x + nx * 2.2, y + ny * 2.2), l2 = depth(x + nx * 4.4, y + ny * 4.4), r1 = depth(x - nx * 2.2, y - ny * 2.2), r2 = depth(x - nx * 4.4, y - ny * 4.4);
      // รอยต่อของชิ้นที่อยู่ระนาบเดียวกันไม่ใช่เส้นจริง
      if (Math.abs(2 * l1 - l2 - (2 * r1 - r2)) < 0.006 && Math.abs(l1 - l2 - (r2 - r1)) < 0.006 && klass(x + nx * 2.2, y + ny * 2.2) === klass(x - nx * 2.2, y - ny * 2.2)) continue;
      kind[i] = l1 >= FAR - 1 || r1 >= FAR - 1 ? 3 : Math.abs(l1 - r1) > 0.45 ? 2 : 1;
    }
    for (let i = 0; i <= n; i++) if (!kind[i]) { let j = i; while (j <= n && !kind[j]) j++; if (i && j <= n && j - i <= 2) for (let k = i; k < j; k++) kind[k] = kind[i - 1]; i = j - 1; } // จุดขาดสั้นมากจากการปัดพิกเซล
    for (let i = 0; i <= n;) {
      if (!kind[i]) { i++; continue; }
      let j = i, c = [0, 0, 0, 0]; while (j <= n && kind[j]) c[kind[j++]]++;
      const t0 = i ? (i - 0.5) / n : 0, t1 = j > n ? 1 : (j - 0.5) / n;
      if ((t1 - t0) * L > Math.min(0.03, L * 0.6)) out[c[3] * 2 > j - i ? 'outline' : c[2] + c[3] > (j - i) / 2 ? 'edge' : 'fine'].push([p[0] + (q[0] - p[0]) * t0, p[1] + (q[1] - p[1]) * t0, p[0] + (q[0] - p[0]) * t1, p[1] + (q[1] - p[1]) * t1]);
      i = j;
    }
  };
  for (const o of src) {
    const e = new THREE.EdgesGeometry(o.geometry, 25), a = e.attributes.position;
    for (let i = 0; i < a.count; i += 2) line(world(a, i, o.matrixWorld), world(a, i + 1, o.matrixWorld));
    e.dispose();
  }
  // ---- ลายวัสดุ: ลอนหลังคาแนวดิ่ง ไม้ฝาแนวนอน (เฉพาะรูปด้าน) ----
  if (cut === undefined) {
    const scan = (len, c, get, put) => { let a = -1; for (let i = 0; i <= len; i++) { const ok = i < len && get(i, 1) === c && (a < 0 || Math.abs(get(i, 0) - get(i - 1, 0)) < 0.06); if (ok && a < 0) a = i; else if (!ok && a >= 0) { if (i - a > 0.3 * ppm) put(a, i); a = -1; } } };
    for (let u = Math.ceil(left / 0.25) * 0.25; u < left + wide; u += 0.25) { const x = Math.round((u - left) * ppm); if (x > 0 && x < W) scan(H, CLS.roof, (i, k) => (k ? klass : depth)(x, i), (a, c) => out.hatch.push([u, b.h0 + a / ppm, u, b.h0 + c / ppm])); }
    for (let h = Math.ceil(b.h0 / 0.15) * 0.15; h < b.h1; h += 0.15) { const y = Math.round((h - b.h0) * ppm); if (y > 0 && y < H) scan(W, CLS.siding, (i, k) => (k ? klass : depth)(i, y), (a, c) => out.hatch.push([left + a / ppm, h, left + c / ppm, h])); }
  }
  // เส้นซ้ำและเส้นต่อเนื่องแนวเดียวกันรวมเป็นเส้นเดียว เส้นหนักมาก่อน
  const used = new Map(), res = {};
  for (const k of ['outline', 'edge', 'fine', 'hatch']) {
    const axis = new Map(), rest = []; res[k] = rest;
    for (const l of out[k]) {
      const vert = Math.abs(l[0] - l[2]) < 0.002, hor = Math.abs(l[1] - l[3]) < 0.002;
      if (!vert && !hor) { const [p, q] = [[l[0], l[1]], [l[2], l[3]]].sort((a, c) => a[0] - c[0] || a[1] - c[1]), key = [...p, ...q].map((z) => Math.round(z * 100)).join(); if (!used.has(key)) { used.set(key, 1); rest.push([...p, ...q]); } continue; }
      const key = (vert ? 'v' : 'h') + Math.round((vert ? l[0] : l[1]) * 200); if (!axis.has(key)) axis.set(key, { vert, at: vert ? l[0] : l[1], r: [] });
      axis.get(key).r.push(vert ? [Math.min(l[1], l[3]), Math.max(l[1], l[3])] : [Math.min(l[0], l[2]), Math.max(l[0], l[2])]);
    }
    for (const [key, a] of axis) {
      a.r.sort((p, q) => p[0] - q[0]); const m = []; for (const r of a.r) { const z = m.at(-1); if (z && r[0] <= z[1] + 0.012) z[1] = Math.max(z[1], r[1]); else m.push([...r]); }
      let done = used.get(key) || []; const add = [];
      for (const r of m) { let parts = [r]; for (const d of done) parts = parts.flatMap(([p, q]) => (d[1] <= p || d[0] >= q ? [[p, q]] : [[p, d[0]], [d[1], q]].filter((z) => z[1] - z[0] > 0.012))); add.push(...parts); }
      used.set(key, [...done, ...add]);
      for (const [p, q] of add) rest.push(a.vert ? [a.at, p, a.at, q] : [p, a.at, q, a.at]);
    }
  }
  return res;
}

// รายการเส้นสำหรับแบบ: น้ำหนักเส้นตามชนิด (หน่วย 1 = 0.26 มม. บนกระดาษ)
export function vectorPrims(V, back = false) {
  const seg = (k, w, c) => (V[k]?.length ? [{ k: 'seg', L: back || k === 'hatch' ? 'A-ELEV-THIN' : 'A-ELEV', segs: V[k], w, c }] : []);
  return back ? [...seg('fine', 0.45, '#8a8a8a'), ...seg('edge', 0.55, '#777'), ...seg('outline', 0.7, '#666')] : [...seg('hatch', 0.32, '#9a9a9a'), ...seg('fine', 0.6, '#222'), ...seg('edge', 1.1, '#111'), ...seg('outline', 1.9, '#000')];
}
