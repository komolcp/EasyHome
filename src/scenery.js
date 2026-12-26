// ฉากธรรมชาติของโหมดสมจริง: ท้องฟ้ามีเมฆ ภูเขาซ้อนชั้นในหมอก ทุ่งนา ถนนหน้าบ้าน แนวต้นไม้
// และของแต่งสวนที่เห็นเฉพาะในภาพ: หญ้า บ่อบัว หินก้อน เฟิร์น เสาไฟทางเดิน (ไม่อยู่ในแบบและไม่คิดราคา)
import { pt, rectOf, inPoly } from './model.js';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { V } from './scene3d.js';
import { WIND } from './garden3d.js';
import { gardenOf, zones, PLANTS } from './garden.js';

// เครื่องจอสัมผัสหรือจอเล็ก: ลดจำนวนหญ้าและต้นไม้
export const LITE = matchMedia('(pointer: coarse)').matches || Math.min(screen.width, screen.height) < 700;
const rnd = (seed) => { let s = 0; for (const ch of String(seed)) s = (s * 31 + ch.charCodeAt(0)) >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); };
const NOISE = `
  float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
  float fbm(vec2 p) { float v = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { v += a * noise(p); p = p * 2.03 + 17.1; a *= 0.5; } return v; }`;

// ---------- ต้นไม้ฉากหลัง ----------
// ใบวาดเป็นช่อ เส้นตั้งฉากของแสงชี้ออกจากกลางพุ่ม พุ่มจึงดูนุ่มและมีมิติ
let leafMap;
function leaves() {
  if (leafMap) return leafMap;
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), r = rnd('bgleaf');
  g.fillStyle = '#d5d5d5'; g.beginPath(); g.arc(64, 64, 9, 0, 7); g.fill(); for (let i = 0; i < 70; i++) { const a = r() * 6.3, d = Math.sqrt(r()) * 46, x = 64 + Math.cos(a) * d, y = 64 + Math.sin(a) * d, v = 190 + r() * 65; g.save(); g.translate(x, y); g.rotate(r() * 6.3); g.fillStyle = `rgb(${v},${v},${v})`; g.beginPath(); g.ellipse(0, 0, 4.5, 11, 0, 0, 7); g.fill(); g.restore(); }
  leafMap = new THREE.CanvasTexture(c); leafMap.colorSpace = THREE.SRGBColorSpace; return leafMap;
}
function crown(r, form) {
  const quads = [], n = LITE ? 260 : 900, blobs = [];
  const k = form === 'tall' ? 7 : 9;
  for (let i = 0; i < k; i++) { const a = r() * 6.3, t = i / (k - 1), rr = form === 'tall' ? 0.16 : 0.3 * (1 - Math.abs(t - 0.35)); blobs.push([new THREE.Vector3(Math.cos(a) * rr, (form === 'tall' ? 0.3 : 0.45) + t * (form === 'tall' ? 0.6 : 0.42), Math.sin(a) * rr), form === 'tall' ? 0.17 * (1.15 - t * 0.6) : 0.2 + r() * 0.07]); }
  for (let i = 0; i < n; i++) {
    const [c, R] = blobs[i % k], u = r() * 6.3, v = Math.acos(2 * r() - 1), d = new THREE.Vector3(Math.sin(v) * Math.cos(u), Math.cos(v), Math.sin(v) * Math.sin(u));
    const q = new THREE.PlaneGeometry(1, 1), deep = i % 4 === 0, s = (LITE ? 0.13 : 0.085) + r() * 0.06; q.scale(s, s, s); q.rotateX(r() * 6.3); q.rotateY(r() * 6.3); const p = c.clone().addScaledVector(d, R * (deep ? 0.25 + 0.4 * r() : 0.62 + 0.5 * r())); q.translate(p.x, p.y, p.z);
    const N = q.attributes.normal, out = d.clone().multiplyScalar(0.8).add(p.clone().sub(new THREE.Vector3(0, 0.6, 0))).add(new THREE.Vector3(0, 0.25, 0)).normalize(); for (let j = 0; j < 4; j++) N.setXYZ(j, out.x, out.y, out.z);
    const l = 0.5 + 0.55 * THREE.MathUtils.clamp((p.y - 0.25) / 0.7, 0, 1) + (r() - 0.5) * 0.2 - (deep ? 0.32 : 0); q.setAttribute('color', new THREE.Float32BufferAttribute(Array(4).fill([l, l, l * 0.9]).flat(), 3)); quads.push(q);
  }
  return mergeGeometries(quads.map((q) => (q.index ? q.toNonIndexed() : q)));
}
const smooth = (m) => { m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);'); }; m.customProgramCacheKey = () => 'softleaf'; return m; };

// ---------- หินก้อน ----------
function rockGeo(seed) {
  const r = rnd(seed), g = new THREE.IcosahedronGeometry(1, 3), p = g.attributes.position, v = new THREE.Vector3(), dirs = Array.from({ length: 7 }, () => [new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).normalize(), 0.72 + r() * 0.2]);
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); for (const [d, k] of dirs) { const t = v.dot(d); if (t > k) v.addScaledVector(d, (k - t) * 0.85); } v.multiplyScalar(1 + 0.05 * Math.sin(v.x * 7 + v.y * 5) * Math.cos(v.z * 6)); p.setXYZ(i, v.x, v.y * 0.68, v.z); }
  g.computeVertexNormals(); return g;
}

export class Scenery {
  constructor(scene, renderer) {
    this.scene = scene; this.renderer = renderer; this.root = new THREE.Group(); this.root.visible = false; scene.add(this.root);
    this.fog = new THREE.Fog(0xdfe6e4, 70, 620);
    this.U = { sun: { value: new THREE.Vector3(0, 1, 0) }, day: { value: 1 }, warm: { value: 0 }, haze: { value: new THREE.Color() }, disc: { value: 1 }, time: WIND.time };
    // ท้องฟ้า
    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, uniforms: this.U,
      vertexShader: 'varying vec3 vD; void main() { vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `varying vec3 vD; uniform vec3 sun, haze; uniform float day, warm, disc, time; ${NOISE}
        void main() {
          vec3 d = normalize(vD); float h = max(d.y, 0.0), s = max(dot(d, sun), 0.0);
          vec3 zen = mix(vec3(0.075, 0.24, 0.60), vec3(0.14, 0.27, 0.52), warm), low = haze;
          vec3 c = mix(low, zen, pow(smoothstep(0.0, 0.62, h), 0.38));
          c += vec3(1.0, 0.72, 0.42) * (0.20 * pow(s, 6.0) + 0.35 * pow(s, 60.0)) * (0.5 + warm);
          if (d.y > 0.015) {
            vec2 p = d.xz / (d.y + 0.16) * 0.9 + time * 0.0016;
            float n = fbm(p * vec2(0.9, 1.7)), hi = fbm(p * vec2(0.7, 4.0) + 9.0);
            float k = smoothstep(0.54, 0.82, n) * 0.9 + smoothstep(0.5, 0.9, hi) * 0.3;
            vec3 cl = mix(vec3(1.10, 1.10, 1.12), vec3(1.0, 0.86, 0.72), warm) * (0.80 + 0.28 * fbm(p * 2.6 + 3.0)) + vec3(1.0, 0.8, 0.55) * pow(s, 8.0) * 0.4;
            c = mix(c, cl, clamp(k, 0.0, 0.92) * smoothstep(0.015, 0.16, d.y));
          }
          vec3 ng = mix(vec3(0.030, 0.045, 0.085), vec3(0.006, 0.011, 0.032), smoothstep(0.0, 0.6, h));
          vec2 q = vec2(atan(d.z, d.x) * 150.0, d.y * 170.0); ng += step(0.985, hash(floor(q))) * smoothstep(0.22, 0.0, length(fract(q) - 0.5)) * 0.8 * smoothstep(0.03, 0.3, h);
          c = mix(ng, c, day);
          c += disc * day * vec3(1.0, 0.9, 0.7) * smoothstep(0.9994, 0.9997, dot(d, sun)) * 6.0;
          gl_FragColor = vec4(c, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }` });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(1300, 32, 24), this.skyMat); this.sky.renderOrder = 10; /* วาดหลังสุดเฉพาะส่วนที่ไม่ถูกบัง */ this.sky.frustumCulled = false; this.root.add(this.sky);
    // ภูเขาสี่ชั้น ยิ่งไกลยิ่งกลืนกับหมอก
    const hills = new THREE.Group();
    [[1050, 230, 0.64, 1], [820, 150, 0.45, 2], [600, 84, 0.27, 3], [430, 36, 0.13, 4]].forEach(([R, H, mist, seed]) => {
      const n = 360, pos = [], hv = [], idx = [], f = (a) => { let v = 0; for (let k = 1; k < 9; k++) v += Math.sin(a * (k * 2 + 1) + seed * 7.3 * k) / (k * 0.9 + 0.6); return 0.55 + v * 0.2 + 0.03 * Math.sin(a * 61 + seed) + 0.018 * Math.sin(a * 137 + seed * 3); };
      for (let i = 0; i <= n; i++) { const a = (i / n) * Math.PI * 2, top = Math.max(0.12, f(a)) * H; for (const [t, y] of [[0, -6], [0.5, top * 0.55], [1, top]]) { const rr = R + t * H * 0.8; pos.push(Math.cos(a) * rr, y, Math.sin(a) * rr); hv.push(Math.max(0, y) / H); } }
      for (let i = 0; i < n; i++) for (let j = 0; j < 2; j++) { const a = i * 3 + j, b = a + 3; idx.push(a, a + 1, b, b, a + 1, b + 1); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('hv', new THREE.Float32BufferAttribute(hv, 1)); g.setIndex(idx);
      const m = new THREE.ShaderMaterial({
        side: THREE.DoubleSide, uniforms: { ...this.U, mist: { value: mist } },
        vertexShader: 'attribute float hv; varying float vH; varying vec3 vP; void main() { vH = hv; vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: `varying float vH; varying vec3 vP; uniform vec3 sun, haze; uniform float day, warm, mist, time; ${NOISE}
          void main() {
            float a = atan(vP.z, vP.x); vec2 p = vec2(a * 90.0, vP.y * 0.12);
            float t = fbm(p * 1.6), r = fbm(p * 0.35 + 4.0);
            vec3 g = mix(vec3(0.045, 0.105, 0.050), vec3(0.16, 0.25, 0.085), t * 0.9 + (r - 0.4) * 0.8);
            float lit = 0.55 + 0.6 * max(0.0, dot(normalize(vec3(-cos(a) + (r - 0.5) * 1.6, 0.7, -sin(a) + (t - 0.5))), sun)); g *= lit * mix(vec3(1.0), vec3(1.18, 1.0, 0.78), warm);
            float band = fbm(vec2(a * 9.0 + time * 0.004, vP.y * 0.05)), low = smoothstep(0.34, 0.0, vH - (band - 0.5) * 0.35);
            vec3 c = mix(g, haze, clamp(mist + low * (1.0 - mist) * 0.9, 0.0, 1.0));
            c = mix(c * vec3(0.035, 0.05, 0.085), c, day);
            gl_FragColor = vec4(c, 1.0);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }` });
      const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 9; hills.add(o);
    });
    this.root.add(hills); this.hills = hills;
    // ทุ่งนารอบที่ดิน: แปลงข้าวสีต่างกัน คันนา และจุดหญ้า
    const field = this.field = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, envMapIntensity: 0.4 });
    field.onBeforeCompile = (s) => {
      s.vertexShader = 'varying vec3 vW; varying vec2 vL;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvL = position.xz; vW = (modelMatrix * vec4(position, 1.0)).xyz;');
      s.fragmentShader = `varying vec3 vW; varying vec2 vL; ${NOISE}\n` + s.fragmentShader.replace('#include <map_fragment>', `
        vec2 w = vW.xz; float dist = length(vL); vec2 b = mat2(0.96, 0.28, -0.28, 0.96) * w; b.x += 5.0 * sin(b.y * 0.021); b.y += 4.0 * sin(b.x * 0.027); vec2 q = b / vec2(34.0, 23.0), id = floor(q), e = min(fract(q), 1.0 - fract(q)) * vec2(34.0, 23.0);
        float far1 = smoothstep(26.0, 46.0, dist), hh = hash(id), rows = 0.5 + 0.5 * sin(b.y * 9.0);
        float n1 = fbm(w * 0.35), n2 = noise(w * 9.0), n3 = noise(w * 31.0), near1 = 1.0 - smoothstep(20.0, 90.0, dist);
        vec3 grass = mix(vec3(0.055, 0.115, 0.016), vec3(0.135, 0.205, 0.032), n1) * (0.6 + 0.8 * mix(0.5, n2 * 0.5 + n3 * 0.5, near1));
        vec3 rice = mix(vec3(0.10, 0.205, 0.028), vec3(0.24, 0.29, 0.055), hh); if (hh > 0.86) rice = vec3(0.30, 0.235, 0.085); rice *= 0.86 + 0.2 * fbm(w * 0.12) + 0.12 * rows * near1;
        float bund = smoothstep(1.1, 0.5, min(e.x, e.y)); rice = mix(rice, vec3(0.07, 0.125, 0.025), bund);
        diffuseColor.rgb = mix(grass, rice, far1);`);
    };
    field.customProgramCacheKey = () => 'field';
    this.ground = new THREE.Mesh(new THREE.CircleGeometry(1100, 48).rotateX(-Math.PI / 2), field); this.ground.position.y = -0.03; this.ground.receiveShadow = true; this.root.add(this.ground);
    this.site = new THREE.Group(); this.root.add(this.site);
    this.pine = [];
  }
  dispose(g) { g.traverse((o) => { if (o.isInstancedMesh) o.dispose(); if (o.geometry && !o.geometry.userData.keep) o.geometry.dispose(); }); g.clear(); }

  // แสงและสีหมอกตามตำแหน่งดวงอาทิตย์ · คืนภาพสะท้อนรอบตัวสำหรับวัสดุ
  light(dir, up, k) {
    const U = this.U, warm = THREE.MathUtils.clamp(1.2 - k * 1.5, 0, 1), day = up ? THREE.MathUtils.clamp(0.25 + k * 6, 0, 1) : 0;
    U.sun.value.copy(dir).normalize(); U.day.value = day; U.warm.value = warm;
    U.haze.value.setRGB(0.60 + 0.28 * warm, 0.72 + 0.02 * warm, 0.83 - 0.24 * warm);
    const n = new THREE.Color(0.02, 0.032, 0.06); this.fog.color.copy(U.haze.value).multiplyScalar(0.94).lerp(n, 1 - day);
    const key = `${Math.round(k * 14)}|${Math.round(Math.atan2(dir.z, dir.x) * 4)}|${up}`;
    if (key !== this.envKey) {
      this.envKey = key; const pm = new THREE.PMREMGenerator(this.renderer), s = new THREE.Scene(), a = new THREE.Mesh(new THREE.SphereGeometry(40, 24, 16), this.skyMat), b = new THREE.Mesh(new THREE.CircleGeometry(39, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.215, 0.215, 0.165).multiplyScalar(0.08 + 0.92 * day) }));
      b.position.y = -0.8; s.add(a, b); U.disc.value = 0; const old = this.envRT; this.envRT = pm.fromScene(s, 0.02, 0.1, 100); U.disc.value = 1; old?.dispose(); pm.dispose(); a.geometry.dispose(); b.geometry.dispose(); b.material.dispose();
    }
    return this.envRT.texture;
  }

  // ถนน แนวต้นไม้ และของแต่งสวน สร้างใหม่เมื่อที่ดินหรือสวนเปลี่ยน
  build(m, lamps) {
    const S = m.site; if (!S) return;
    const G = gardenOf(m), Z = zones(m, G.style), key = JSON.stringify([S, Z.area, G.plants]); this.lampOn(lamps);
    if (key === this.key) return; this.key = key; this.dispose(this.site);
    const g = this.site, r = rnd('scene' + Math.round(S.x1 * 10)), cx = (S.x0 + S.x1) / 2, cy = (S.y0 + S.y1) / 2, std = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.95, envMapIntensity: 0.7, ...o });
    this.sky.position.set(cx, 0, -cy); this.hills.position.set(cx, 0, -cy); this.ground.position.set(cx, -0.03, -cy);
    const T = (this.T ||= { road: std(0xb7b1a5, { map: roadTex(), roughness: 0.8 }), verge: std(0xa49c86), leaf: smooth(std(0xffffff, { map: leaves(), alphaTest: 0.4, side: THREE.DoubleSide, vertexColors: true, roughness: 0.9 })), trunk: std(0x6b5a48), blade: grassMat(), rock: [std(0x9b968c, { map: stoneTex(), roughness: 0.92 }), std(0x857f76, { map: stoneTex(), roughness: 0.92 })], water: std(0x24382f, { roughness: 0.06, metalness: 0.15, envMapIntensity: 1.5, normalMap: rippleTex(), normalScale: new THREE.Vector2(0.12, 0.12) }), pad: std(0x3f7a38, { roughness: 0.5, side: THREE.DoubleSide }), lotus: std(0xf3a9c4, { roughness: 0.6, side: THREE.DoubleSide }), post: std(0x2b2d2f, { roughness: 0.5, metalness: 0.4 }), lamp: std(0xfff1d6, { emissive: 0xffc873, emissiveIntensity: 0.2 }), fern: smooth(std(0xffffff, { map: fernTex(), alphaTest: 0.4, side: THREE.DoubleSide })), rockG: [0, 1, 2].map((i) => { const q = rockGeo('rk' + i); q.userData.keep = true; return q; }) });
    this.lampOn(lamps);
    // ถนนคอนกรีตหน้าที่ดิน
    const ry = S.y0 - 1.2, plane = (x0, x1, y0, y1, h, mat) => { const q = new THREE.PlaneGeometry(x1 - x0, y1 - y0).rotateX(-Math.PI / 2), uv = q.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (x1 - x0), uv.getY(i) * (y1 - y0)); const o = new THREE.Mesh(q, mat); o.position.copy(V((x0 + x1) / 2, h, (y0 + y1) / 2)); o.receiveShadow = true; g.add(o); return o; };
    plane(cx - 260, cx + 260, ry - 5.4, ry, 0.012, T.road);
    for (const l of Z.lanes) plane(l.x0, l.x1, ry - 0.02, S.y0 + 0.02, 0.02, T.road);
    // แนวต้นไม้ด้านข้างและด้านหลัง เว้นถนนและด้านหน้าให้เห็นบ้าน
    const spots = [], half = Math.hypot(S.x1 - S.x0, S.y1 - S.y0) / 2, want = LITE ? 40 : 105;
    for (let i = 0; i < 900 && spots.length < want; i++) {
      const a = r() * Math.PI * 2, d = half + 15 + Math.pow(r(), 0.9) * 150, x = cx + Math.cos(a) * d, y = cy + Math.sin(a) * d, h = 4.5 + r() * 5 + Math.min(3, d * 0.03);
      if (y > ry - 9 && y < ry + 3) continue; if (y < ry && (Math.abs(x - cx) < 45 || y > ry - 14)) continue; if (x > S.x0 - 3.2 && x < S.x1 + 3.2 && y > S.y0 - 3 && y < S.y1 + 3.2) continue; if (spots.some((q) => Math.hypot(q[0] - x, q[1] - y) < 3.4)) continue;
      spots.push([x, y, h]);
    }
    const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), C = new THREE.Color();
    ['round', 'tall', 'round2'].forEach((form, k) => {
      const list = spots.filter((_, i) => i % 3 === k); if (!list.length) return;
      const lg = crown(rnd('cr' + form), form === 'tall' ? 'tall' : 'round'), tg = new THREE.CylinderGeometry(0.012, 0.022, 0.6, 6).translate(0, 0.28, 0);
      const L = new THREE.InstancedMesh(lg, T.leaf, list.length), W = new THREE.InstancedMesh(tg, T.trunk, list.length);
      list.forEach(([x, y, h], i) => { const w = h * (form === 'tall' ? 0.8 : 0.95 + r() * 0.25); M4.compose(V(x, -0.05, y), Q.setFromAxisAngle(UP, r() * 6.3), new THREE.Vector3(w, h, w)); L.setMatrixAt(i, M4); W.setMatrixAt(i, M4); C.setHSL(0.215 + r() * 0.065, 0.55 + r() * 0.18, 0.15 + r() * 0.075); L.setColorAt(i, C); });
      L.castShadow = true; L.frustumCulled = W.frustumCulled = false; g.add(L, W);
    });
    this.yard = new THREE.Group(); g.add(this.yard); this.garden(this.yard, m, G, Z, T, r); // ของในที่ดินแยกกลุ่ม ซ่อนได้ตอนแสดงขั้นตอนก่อสร้าง
  }
  lampOn(on) { if (this.T) this.T.lamp.emissiveIntensity = on ? 3 : 0.15; }

  garden(g, m, G, Z, T, r) {
    const S = Z.S, UP = new THREE.Vector3(0, 1, 0), M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), C = new THREE.Color(), one = new THREE.Vector3(1, 1, 1);
    const soft = (k) => k === 'lawn' || k === 'gravel', clear = (x, y, d) => { for (let a = 0; a < 6.28; a += 0.52) if (!soft(Z.kind(x + Math.cos(a) * d, y + Math.sin(a) * d))) return false; return soft(Z.kind(x, y)); };
    const trunks = G.plants.map((p) => [p.at[0], p.at[1], PLANTS[p.t]?.kind === 'tree' || PLANTS[p.t]?.kind === 'palm' ? 0.45 : 0.55]), freeOf = (x, y, d) => trunks.every((t) => Math.hypot(t[0] - x, t[1] - y) > d + t[2]);
    const mesh = (geo, mat, x, h, y, sh = true) => { const o = new THREE.Mesh(geo, mat); o.position.copy(V(x, h, y)); o.castShadow = sh; o.receiveShadow = true; g.add(o); return o; };
    const rocks = []; const rock = (x, y, s) => rocks.push([x, y, s]);
    // บ่อบัว: เลือกที่ว่างค่อนมาทางหน้าบ้าน ไม่อยู่ใต้ถุนหรือใต้ชายคา
    let pond = null; const open = (x, y, R) => !m.roofs.some((q) => { const b = rectOf(m, q); return x > b.x0 - R && x < b.x1 + R && y > b.y0 - R && y < b.y1 + R; }) && !m.rooms.some((q) => (q.f || 1) > 1 && inPoly(x, y, q.poly.map((p) => pt(m, p)), R));
    for (const R of [2.1, 1.7, 1.35, 1.05]) { let best = -1e9; for (let y = S.y0 + R + 0.7; y < S.y1 - R; y += 0.5) for (let x = S.x0 + R + 0.7; x < S.x1 - R; x += 0.5) if (clear(x, y, R + 0.35) && open(x, y, R * 0.8) && freeOf(x, y, R * 0.9)) { const v = -y - Math.abs(x - (S.x0 + S.x1) / 2) * 0.15; if (v > best) { best = v; pond = [x, y, R]; } } if (pond) break; }
    if (pond) {
      const [px, py, R] = pond, f = (a) => R * (0.86 + 0.1 * Math.sin(a * 2 + 1) + 0.05 * Math.sin(a * 3 + 2)), P = Array.from({ length: 40 }, (_, i) => { const a = (i / 40) * Math.PI * 2; return new THREE.Vector2(Math.cos(a) * f(a), Math.sin(a) * f(a)); });
      const rim = new THREE.Shape(P.map((q) => q.clone().multiplyScalar(1.09))); mesh(new THREE.ShapeGeometry(rim).rotateX(-Math.PI / 2), T.verge, px, 0.02, py, false); this.water = mesh(new THREE.ShapeGeometry(new THREE.Shape(P)).rotateX(-Math.PI / 2), T.water, px, 0.035, py, false);
      const n = Math.round(R * 15); for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 + r() * 0.12, k = f(a) * (1.04 + r() * 0.08); rock(px + Math.cos(a) * k, py + Math.sin(a) * k, 0.12 + Math.pow(r(), 3) * 0.3); }
      const pads = Math.round(R * R * 7), pg = new THREE.CircleGeometry(1, 14, 0.25, 5.8).rotateX(-Math.PI / 2), I = new THREE.InstancedMesh(pg, T.pad, pads);
      for (let i = 0; i < pads; i++) { const a = r() * 6.3, k = f(a) * Math.sqrt(r()) * 0.86, s = 0.09 + r() * 0.13; M4.compose(V(px + Math.cos(a) * k, 0.042 + i * 0.0004, py + Math.sin(a) * k), Q.setFromAxisAngle(UP, r() * 6.3), one.clone().multiplyScalar(s)); I.setMatrixAt(i, M4); I.setColorAt(i, C.setHSL(0.27 + r() * 0.05, 0.5, 0.6 + r() * 0.3)); } I.receiveShadow = true; g.add(I);
      const petals = []; for (const [n2, tilt, s] of [[8, 0.5, 1], [6, 0.95, 0.8]]) for (let i = 0; i < n2; i++) { const q = new THREE.SphereGeometry(0.5, 6, 5).scale(0.34, 1, 0.08).translate(0, 0.5, 0).scale(s, s, s).rotateX(Math.PI / 2 - tilt).rotateY((i / n2) * 6.283); petals.push(q); } const lg = mergeGeometries(petals);
      for (let i = 0; i < Math.round(R * 3); i++) { const a = r() * 6.3, k = f(a) * Math.sqrt(r()) * 0.75, o = mesh(i ? lg.clone() : lg, T.lotus, px + Math.cos(a) * k, 0.07, py + Math.sin(a) * k); o.scale.setScalar(0.11 + r() * 0.04); }
      trunks.push([px, py, R]);
    }
    // หินกับเฟิร์นริมทางเดินรอบบ้านและมุมที่ดิน
    const ferns = [], B = Z.c.box, near = [];
    for (let j = 0; j < Z.ny; j++) for (let i = 0; i < Z.nx; i++) { if (!soft(Z.cell[j * Z.nx + i])) continue; const [x, y] = Z.at(i, j), w = [[0.3, 0], [-0.3, 0], [0, 0.3], [0, -0.3]].some(([a, b]) => Z.kind(x + a, y + b) === 'walk'); if (w && y < (B.y0 + B.y1) / 2 + 1) near.push([x, y]); }
    for (const [x, y] of near) { const q = r(); if (!freeOf(x, y, -0.15)) continue; if (q < 0.34) ferns.push([x, y, 0.3 + r() * 0.28, 0]); else if (q < 0.42) ferns.push([x, y, 0.32 + r() * 0.16, 1]); else if (q < 0.5) rock(x, y, 0.13 + r() * 0.2); }
    if (pond) for (let i = 0; i < 16; i++) { const a = r() * 6.3, k = pond[2] * (1.12 + r() * 0.2), x = pond[0] + Math.cos(a) * k, y = pond[1] + Math.sin(a) * k; if (soft(Z.kind(x, y))) ferns.push([x, y, 0.3 + r() * 0.35, r() < 0.2 ? 1 : 0]); }
    for (const p of G.plants) if (PLANTS[p.t]?.kind === 'tree') for (let i = 0; i < 4; i++) { const a = r() * 6.3, x = p.at[0] + Math.cos(a) * 0.5, y = p.at[1] + Math.sin(a) * 0.5; if (soft(Z.kind(x, y))) (i ? ferns.push([x, y, 0.28 + r() * 0.2, 0]) : rock(x, y, 0.16 + r() * 0.2)); }
    T.rockG.forEach((geo, k) => { const L = rocks.filter((_, i) => i % 3 === k); if (!L.length) return; const I = new THREE.InstancedMesh(geo, T.rock[k % 2], L.length); L.forEach(([x, y, s], i) => { M4.compose(V(x, s * 0.22, y), Q.setFromAxisAngle(UP, r() * 6.3), new THREE.Vector3(s * (0.9 + r() * 0.5), s * (0.8 + r() * 0.4), s)); I.setMatrixAt(i, M4); I.setColorAt(i, C.setHSL(0.09, 0.05 + r() * 0.06, 0.78 + r() * 0.2)); }); I.castShadow = I.receiveShadow = true; g.add(I); });
    if (ferns.length) { // กอเฟิร์นและหมากแดง: ใบโค้งออกรอบกอ
      const blades = [], n = 11; for (let i = 0; i < n; i++) { const q = new THREE.PlaneGeometry(0.36, 1.1, 1, 5), p = q.attributes.position; for (let j = 0; j < p.count; j++) { const t = p.getY(j) / 1.1 + 0.5; p.setXYZ(j, p.getX(j), t * 1.0 - t * t * 0.42, t * t * 0.55 + t * 0.2); } q.computeVertexNormals(); const N = q.attributes.normal; for (let j = 0; j < N.count; j++) N.setXYZ(j, 0, 0.85, 0.5); q.scale(0.8 + 0.4 * ((i * 7) % 5) / 5, 0.8 + 0.35 * ((i * 3) % 4) / 4, 1); q.rotateY((i / n) * 6.283 + (i % 2) * 0.3); blades.push(q); }
      const I = new THREE.InstancedMesh(mergeGeometries(blades), T.fern, ferns.length); ferns.forEach(([x, y, s, red], i) => { M4.compose(V(x, 0.01, y), Q.setFromAxisAngle(UP, r() * 6.3), one.clone().multiplyScalar(s)); I.setMatrixAt(i, M4); red ? C.setHSL(0.96, 0.5, 0.32) : C.setHSL(0.205 + r() * 0.06, 0.6, 0.2 + r() * 0.1); I.setColorAt(i, C); }); I.castShadow = I.receiveShadow = true; g.add(I);
    }
    // เสาไฟเตี้ยข้างทางเข้า
    for (const l of Z.lanes) for (let y = S.y0 + 1; y < l.y1 - 0.9; y += 2.6) for (const x of [l.x0 - 0.22, l.x1 + 0.22]) if (soft(Z.kind(x, y)) && freeOf(x, y, -0.3)) { mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.42, 12), T.post, x, 0.21, y); mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.1, 12), T.lamp, x, 0.47, y, false); mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.03, 12), T.post, x, 0.535, y); }
    // หญ้าเป็นกอเล็กในสนาม
    const lawn = []; for (let j = 0; j < Z.ny; j++) for (let i = 0; i < Z.nx; i++) if (Z.cell[j * Z.nx + i] === 'lawn') lawn.push(Z.at(i, j));
    if (lawn.length) {
      const per = Math.min(LITE ? 1.6 : 7, (LITE ? 5000 : 26000) / lawn.length), N = Math.round(lawn.length * per), I = new THREE.InstancedMesh(tuft(), T.blade, N); let k = 0;
      for (let i = 0; i < N; i++) { const [a, b] = lawn[Math.floor((i / N) * lawn.length)], x = a + (r() - 0.5) * 0.26, y = b + (r() - 0.5) * 0.26; if (pond && Math.hypot(x - pond[0], y - pond[1]) < pond[2] * 1.06) continue; const s = 0.7 + r() * 0.7; M4.compose(V(x, 0.008, y), Q.setFromAxisAngle(UP, r() * 6.3), new THREE.Vector3(s, s * (0.7 + r() * 0.6), s)); I.setMatrixAt(k, M4); C.setHSL(0.215 + r() * 0.05, 0.62 + r() * 0.15, 0.19 + r() * 0.1); I.setColorAt(k++, C); }
      I.count = k; I.receiveShadow = true; g.add(I);
    }
  }
  tick(t) { const n = this.T?.water.normalMap; if (n) n.offset.set(t * 0.012, t * 0.008); }
}
// ใบหญ้า 5 ใบต่อกอ สูงราว 6 ซม.
function tuft() {
  const pos = [], nor = [], col = []; for (let i = 0; i < 5; i++) { const a = i * 1.257 + 0.3, x = Math.cos(a) * 0.022, z = Math.sin(a) * 0.022, dx = -Math.sin(a) * 0.006, dz = Math.cos(a) * 0.006, h = 0.05 + (i % 3) * 0.014, k = 2.1 + (i % 2) * 0.6; pos.push(x - dx, 0, z - dz, x + dx, 0, z + dz, x * k, h, z * k); for (let j = 0; j < 3; j++) { nor.push(0, 1, 0); const l = j < 2 ? 0.55 : 1.15; col.push(l, l, l); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); return g;
}
const grassMat = () => smooth(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, vertexColors: true, roughness: 0.85, envMapIntensity: 0.6 }));
function canvas(w, h, draw, srgb = true, rep = 1) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep, rep); t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; }
const roadTex = () => canvas(512, 512, (g, w, h) => { const r = rnd('road'); g.fillStyle = '#e2e0da'; g.fillRect(0, 0, w, h); for (let i = 0; i < 40; i++) { const x = r() * w, y = r() * h, R = 30 + r() * 90, q = g.createRadialGradient(x, y, 0, x, y, R); q.addColorStop(0, r() < 0.6 ? 'rgba(120,112,100,.13)' : 'rgba(255,255,250,.13)'); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(0, 0, w, h); } for (let i = 0; i < 9000; i++) { const v = 170 + r() * 80; g.fillStyle = `rgba(${v},${v},${v * 0.97},.5)`; g.fillRect(r() * w, r() * h, 1.4, 1.4); } g.fillStyle = 'rgba(70,64,56,.55)'; g.fillRect(0, 0, 3, h); }, true, 0.2);
const stoneTex = () => canvas(256, 256, (g, w, h) => { const r = rnd('stone'); g.fillStyle = '#d8d5ce'; g.fillRect(0, 0, w, h); for (let i = 0; i < 60; i++) { const x = r() * w, y = r() * h, R = 12 + r() * 40, q = g.createRadialGradient(x, y, 0, x, y, R); q.addColorStop(0, r() < 0.5 ? 'rgba(90,86,78,.3)' : 'rgba(255,252,244,.35)'); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(0, 0, w, h); } for (let i = 0; i < 5000; i++) { const v = 120 + r() * 135; g.fillStyle = `rgba(${v},${v},${v},.4)`; g.fillRect(r() * w, r() * h, 1.5, 1.5); } });
const fernTex = () => canvas(64, 256, (g, w, h) => { g.strokeStyle = '#e8e8e0'; g.lineWidth = 3; g.beginPath(); g.moveTo(32, h); g.lineTo(32, 4); g.stroke(); for (let y = h - 14; y > 6; y -= 8) { const t = (h - y) / h, s = Math.sin(Math.min(1, t * 1.25) * Math.PI * 0.86 + 0.25); for (const k of [-1, 1]) { g.save(); g.translate(32, y); g.rotate(k * 1.05); const v = 205 + ((y * 7) % 45); g.fillStyle = `rgb(${v},${v},${v})`; g.beginPath(); g.ellipse(0, -15 * s, 4.6, 16 * s, 0, 0, 7); g.fill(); g.restore(); } } });
const rippleTex = () => { const t = canvas(128, 128, (g, w, h) => { const d = g.createImageData(w, h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const X = (x / w) * 6.2832, Y = (y / h) * 6.2832, a = Math.cos(X * 3 + Math.sin(Y * 2)) + Math.cos(X * 5 - Y * 4) * 0.6, b = Math.cos(Y * 4 + Math.sin(X * 3)) + Math.cos(X * 2 + Y * 6) * 0.6, i = (y * w + x) * 4; d.data[i] = 128 + a * 50; d.data[i + 1] = 128 + b * 50; d.data[i + 2] = 230; d.data[i + 3] = 255; } g.putImageData(d, 0, 0); }, false); t.repeat.set(0.7, 0.7); return t; };
