// ทะเบียนบ้าน: ข้อมูลแบบ ตารางโครงสร้าง และรายการวัสดุของแต่ละหลังอยู่ใน src/houses/
import { araya1 } from './houses/araya1.js';
import { thai5 } from './houses/thai5.js';

export const HOUSES = { araya1, thai5 };
// ตารางของบ้านที่โมเดลนี้มาจาก (ไฟล์รุ่นเก่าที่ไม่มี houseId คือบ้านอารยสถาปัตย์ 1)
export const cat = (m) => HOUSES[m?.houseId] || araya1;
export const defaultHouse = (id = 'araya1') => (HOUSES[id] || araya1).create();

// ตรวจไฟล์ที่เปิดเข้ามา และเติมส่วนที่ขาด
export function normalize(m) {
  if (!m || !m.grids || !Array.isArray(m.walls)) throw new Error('ไม่ใช่ไฟล์แบบบ้านของโปรแกรมนี้');
  if (m.houseId && !HOUSES[m.houseId]) throw new Error(`ไม่รู้จักแบบบ้าน "${m.houseId}" (ไฟล์มาจากโปรแกรมรุ่นใหม่กว่า?)`);
  m.houseId ??= 'araya1';
  for (const k of ['openings', 'rooms', 'slabs', 'ramps', 'stairs', 'columns', 'porchFrames', 'railings', 'roofs']) m[k] = m[k] || [];
  m.floorLevel ??= 0.4;
  m.defaultWallTop ??= 3.5;
  // ไฟล์รุ่นแรกไม่มีโครงสร้างและงานระบบ: เติมของแบบต้นฉบับ (ผูกกับกริดชื่อเดียวกัน)
  const d = defaultHouse(m.houseId);
  for (const k of ['structure', 'elec', 'sanitary', 'hvac', 'site', 'project']) if (!m[k]) m[k] = d[k];
  m.format = 'home_project/2';
  return m;
}
