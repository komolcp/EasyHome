// ทะเบียนบ้าน: ข้อมูลแบบ ตารางโครงสร้าง และรายการวัสดุของแต่ละหลังอยู่ใน src/houses/
import { modernize } from './tones.js';
import { araya1 } from './houses/araya1.js';
import { thai5 } from './houses/thai5.js';
import { parseHouse } from './importer.js';
import { family5Text } from './houses/family5.js';
import { mongkutText } from './houses/mongkut.js';
import { thai10Text } from './houses/thai10.js';
import { araya3Text } from './houses/araya3.js';
import { modern001Text } from './houses/modern001.js';
import { elderMText } from './houses/elderM.js';
import { elderLText } from './houses/elderL.js';
import { thai1Text } from './houses/thai1.js';
import { thai2Text } from './houses/thai2.js';
import { thai3Text } from './houses/thai3.js';
import { thai4Text } from './houses/thai4.js';
import { thai6Text } from './houses/thai6.js';
import { thai7Text } from './houses/thai7.js';
import { thai8Text } from './houses/thai8.js';
import { thai9Text } from './houses/thai9.js';
import { elderSText } from './houses/elderS.js';
import { araya2Text } from './houses/araya2.js';
import { nordic1Text } from './houses/nordic1.js';
import { family1Text } from './houses/family1.js';
import { family2Text } from './houses/family2.js';
import { family3Text } from './houses/family3.js';
import { family8Text } from './houses/family8.js';
import { family9Text } from './houses/family9.js';
import { family10Text } from './houses/family10.js';
import { family4Text } from './houses/family4.js';
import { family6Text } from './houses/family6.js';
import { family7Text } from './houses/family7.js';
import { happy1Text } from './houses/happy1.js';
import { happy2Text } from './houses/happy2.js';
import { happy3Text } from './houses/happy3.js';
import { happy4Text } from './houses/happy4.js';
import { happy5Text } from './houses/happy5.js';
import { happy6Text } from './houses/happy6.js';
import { happy7Text } from './houses/happy7.js';
import { happy8Text } from './houses/happy8.js';
import { smile001Text } from './houses/smile001.js';
import { smile002Text } from './houses/smile002.js';
import { smile003Text } from './houses/smile003.js';
import { smile004Text } from './houses/smile004.js';
import { smile005Text } from './houses/smile005.js';
import { smile006Text } from './houses/smile006.js';
import { smile007Text } from './houses/smile007.js';
import { smile008Text } from './houses/smile008.js';
import { smile009Text } from './houses/smile009.js';
import { smile010Text } from './houses/smile010.js';
import { smile011Text } from './houses/smile011.js';
import { smile012Text } from './houses/smile012.js';
import { smile013Text } from './houses/smile013.js';
import { smile014Text } from './houses/smile014.js';
import { smile015Text } from './houses/smile015.js';
import { smile016Text } from './houses/smile016.js';
import { smile017Text } from './houses/smile017.js';
import { smile018Text } from './houses/smile018.js';
import { smile019Text } from './houses/smile019.js';
import { smile020Text } from './houses/smile020.js';
import { smile021Text } from './houses/smile021.js';
import { smile022Text } from './houses/smile022.js';
import { smile023Text } from './houses/smile023.js';
import { smile024Text } from './houses/smile024.js';
import { smile025Text } from './houses/smile025.js';
import { smile026Text } from './houses/smile026.js';
import { smile027Text } from './houses/smile027.js';
import { smile028Text } from './houses/smile028.js';
import { smile029Text } from './houses/smile029.js';
import { smile031Text } from './houses/smile031.js';
import { smile032Text } from './houses/smile032.js';
import { smile033Text } from './houses/smile033.js';
import { smile034Text } from './houses/smile034.js';
import { smile035Text } from './houses/smile035.js';
import { smile036Text } from './houses/smile036.js';
import { smile037Text } from './houses/smile037.js';
import { smile038Text } from './houses/smile038.js';
import { smile039Text } from './houses/smile039.js';
import { smile040Text } from './houses/smile040.js';
import { smile041Text } from './houses/smile041.js';
import { smile042Text } from './houses/smile042.js';
import { smile043Text } from './houses/smile043.js';
import { smile044Text } from './houses/smile044.js';
import { smile045Text } from './houses/smile045.js';
import { smile046Text } from './houses/smile046.js';
import { smile047Text } from './houses/smile047.js';
import { smile048Text } from './houses/smile048.js';
import { smile049Text } from './houses/smile049.js';
import { smile050Text } from './houses/smile050.js';
import { smile051Text } from './houses/smile051.js';
import { smile052Text } from './houses/smile052.js';
import { smile053Text } from './houses/smile053.js';
import { smile062Text } from './houses/smile062.js';
import { smile063Text } from './houses/smile063.js';
import { smile064Text } from './houses/smile064.js';
import { smile065Text } from './houses/smile065.js';
import { smile066Text } from './houses/smile066.js';
import { smile067Text } from './houses/smile067.js';
import { smile068Text } from './houses/smile068.js';
import { smile069Text } from './houses/smile069.js';
import { smile070Text } from './houses/smile070.js';
import { smile071Text } from './houses/smile071.js';
import { smile072Text } from './houses/smile072.js';
import { smile073Text } from './houses/smile073.js';
import { smile074Text } from './houses/smile074.js';
import { smile075Text } from './houses/smile075.js';
import { smile076Text } from './houses/smile076.js';
import { smile077Text } from './houses/smile077.js';
import { smile078Text } from './houses/smile078.js';
import { smile079Text } from './houses/smile079.js';
import { smile080Text } from './houses/smile080.js';
import { smile081Text } from './houses/smile081.js';
import { smile082Text } from './houses/smile082.js';
import { smile083Text } from './houses/smile083.js';
import { smile084Text } from './houses/smile084.js';
import { smile085Text } from './houses/smile085.js';
import { smile086Text } from './houses/smile086.js';
import { smile087Text } from './houses/smile087.js';
import { smile088Text } from './houses/smile088.js';
import { smile089Text } from './houses/smile089.js';
import { smile090Text } from './houses/smile090.js';
import { smile091Text } from './houses/smile091.js';
import { smile092Text } from './houses/smile092.js';
import { smile093Text } from './houses/smile093.js';
import { smile094Text } from './houses/smile094.js';
import { smile095Text } from './houses/smile095.js';
import { smile096Text } from './houses/smile096.js';
import { smile097Text } from './houses/smile097.js';
import { smile098Text } from './houses/smile098.js';
import { smile099Text } from './houses/smile099.js';
import { smile100Text } from './houses/smile100.js';
import { qd2Text } from './houses/qd2.js';
import { eq8Text } from './houses/eq8.js';
import { eq5Text } from './houses/eq5.js';
import { eq4Text } from './houses/eq4.js';
import { eq1Text } from './houses/eq1.js';
import { qd1Text } from './houses/qd1.js';
import { care2qText } from './houses/care2q.js';
import { care1qText } from './houses/care1q.js';
import { care2Text } from './houses/care2.js';
import { care1Text } from './houses/care1.js';
import { eco3Text } from './houses/eco3.js';
import { eco2Text } from './houses/eco2.js';
import { relief3bText } from './houses/relief3b.js';
import { relief3Text } from './houses/relief3.js';
import { relief2Text } from './houses/relief2.js';
import { relief1Text } from './houses/relief1.js';
import { reliefCText } from './houses/reliefC.js';
import { reliefBText } from './houses/reliefB.js';
import { reliefAText } from './houses/reliefA.js';
import { namjai3Text } from './houses/namjai3.js';
import { namjai2Text } from './houses/namjai2.js';
import { namjai1Text } from './houses/namjai1.js';
import { diy01Text } from './houses/diy01.js';
import { diy02Text } from './houses/diy02.js';
import { diy03Text } from './houses/diy03.js';
import { diy04Text } from './houses/diy04.js';
import { diy05Text } from './houses/diy05.js';
import { diy06Text } from './houses/diy06.js';
import { diy07Text } from './houses/diy07.js';
import { cleanProducts } from './products.js';
import { cleanBrief } from './design.js';

import { rx, ry } from './model.js';
export const HOUSES = { araya1, thai5 };
// ตารางของบ้านที่โมเดลนี้มาจาก (ไฟล์รุ่นเก่าที่ไม่มี houseId คือบ้านอารยสถาปัตย์ 1)
// หน้าตัดเสาที่ผู้ใช้แก้รายต้นอยู่ในแบบ (structure.colTypes, cpOwn) รวมเข้ากับตารางตรงนี้ที่เดียว ทุกส่วนของโปรแกรมจึงเห็นค่าเดียวกัน
const merged = new WeakMap();
export function cat(m) {
  const H = HOUSES[m?.houseId] || araya1, s = m?.structure; if (!s?.colTypes && !s?.cpOwn) return H;
  const old = merged.get(s); if (old && old.H === H && old.ct === s.colTypes && old.cp === s.cpOwn) return old.C;
  const C = { ...H, COLUMNS: { ...H.COLUMNS, ...(s.colTypes || {}) } };
  if (s.cpOwn) { // เสาไม้/เหล็กจากโครงหลังคา: น้ำหนักคิดตามพื้นที่หน้าตัด (ไม้) หรือเส้นรอบรูป (เหล็กกลวง)
    const own = (t, S0) => `${t}·${Math.round(S0.b * 1000)}x${Math.round(S0.h * 1000)}`, size = (o, S0) => ({ b: o.b ?? S0.b, h: o.h ?? S0.h });
    C.STEEL = { ...H.STEEL };
    for (const o of s.cpOwn) for (const [k, S0] of Object.entries(H.STEEL)) { if (S0.draw !== 'post') continue; const z = size(o, S0), n = own(k, z); if (z.b !== S0.b || z.h !== S0.h) C.STEEL[n] = { ...S0, ...z, name: `${/ไม้/.test(S0.name || '') ? 'ไม้' : 'เหล็ก'} ${z.b.toFixed(2)}×${z.h.toFixed(2)} ม. (แก้จาก ${k})`, kg: S0.kg * (/ไม้/.test(S0.name || '') ? (z.b * z.h) / (S0.b * S0.h) : (z.b + z.h) / (S0.b + S0.h)) }; }
    C.roofSteel = (mm) => H.roofSteel(mm).map((t) => {
      const S0 = H.STEEL[t.type]; if (S0?.draw !== 'post') return t; const lo = Math.min(t.a[2], t.b[2]), o = s.cpOwn.find((q) => Math.hypot(rx(mm, q.at[0]) - t.a[0], ry(mm, q.at[1]) - t.a[1]) < 0.05 && Math.abs(q.lo - lo) < 0.1); if (!o) return t;
      const z = size(o, S0), up = t.b[2] >= t.a[2], r = { ...t, type: z.b === S0.b && z.h === S0.h ? t.type : own(t.type, z) }; if (o.top > lo + 0.1) r[up ? 'b' : 'a'] = [...t[up ? 'b' : 'a'].slice(0, 2), o.top]; return r;
    });
  }
  merged.set(s, { H, ct: s.colTypes, cp: s.cpOwn, C }); return C;
}
// บ้านที่นำเข้าจากข้อความ: เก็บข้อความไว้ในเบราว์เซอร์ แล้วสร้างตารางใหม่ทุกครั้งที่เปิด
export const isCustomId = (id) => /^u[a-z0-9]{4,20}$/.test(id || '');
// บ้านตัวอย่างที่เก็บเป็นข้อความย่อ: อ่านหลังโหลดโมดูลครบ (เรียกจาก app.js)
export function registerBuiltins() {
  if (HOUSES.family5) return;
  const d = parseHouse(family5Text, 'family5').def; HOUSES.family5 = { ...d, name: d.name, label: 'บ้านครอบครัวไทยร่วมสมัย 5 (2 ชั้น 4 ห้องนอน)' };
  const k = parseHouse(mongkutText, 'mongkut').def; HOUSES.mongkut = { ...k, name: k.name, label: 'บ้านมงกุฎเพชร (2 ชั้น 3 ห้องนอน พร้อมศาลา)' };
  const t = parseHouse(thai10Text, 'thai10').def; HOUSES.thai10 = { ...t, name: t.name, label: 'บ้านไทยพอเพียง 10 (2 ชั้น 3 ห้องนอน หลังคาจั่ว)' };
  const a3 = parseHouse(araya3Text, 'araya3').def; HOUSES.araya3 = { ...a3, name: a3.name, label: 'บ้านอารยสถาปัตย์ 3 (2 ชั้น 3 ห้องนอน หลังคาปั้นหยา)' };
  const m1 = parseHouse(modern001Text, 'modern001').def; HOUSES.modern001 = { ...m1, name: m1.name, generated: true, label: 'Modern001 บ้านโมเดิร์น (2 ชั้น 3 ห้องนอน หลังคาเพิง)' };
  const em = parseHouse(elderMText, 'elderM').def; HOUSES.elderM = { ...em, name: em.name, label: 'บ้านผู้สูงวัย ขนาดกลาง (ชั้นเดียว 1 ห้องนอน ทางลาด)' };
  const el = parseHouse(elderLText, 'elderL').def; HOUSES.elderL = { ...el, name: el.name, label: 'บ้านผู้สูงวัย ขนาดใหญ่ (ชั้นเดียว 1 ห้องนอน 1 ห้องอเนกประสงค์ ทางลาด)' };
  for (const [id, text, label] of [
    ['thai1', thai1Text, 'บ้านไทยพอเพียง 1 (ยกพื้นสูง 1 ห้องนอน ชานระเบียง)'],
    ['thai2', thai2Text, 'บ้านไทยพอเพียง 2 (ยกพื้นสูง 1 ห้องนอน ส่วนพักผ่อน ชานระเบียง)'],
    ['thai3', thai3Text, 'บ้านไทยพอเพียง 3 (ยกพื้นสูง 2 เรือน 1 ห้องนอน 2 ห้องน้ำ ชานกลาง)'],
    ['thai4', thai4Text, 'บ้านไทยพอเพียง 4 (ยกพื้นสูง 2 เรือน 2 ห้องนอน 2 ห้องน้ำ ชานกลาง)'],
    ['thai6', thai6Text, 'บ้านไทยพอเพียง 6 (2 ชั้น 1 ห้องนอน ใต้ถุนโล่ง ระเบียง)'],
    ['thai7', thai7Text, 'บ้านไทยพอเพียง 7 (2 ชั้น 2 ห้องนอน ใต้ถุนโล่ง ระเบียงกลาง)'],
    ['thai8', thai8Text, 'บ้านไทยพอเพียง 8 (2 ชั้น 2 ห้องนอน 2 ห้องน้ำ ครัวชั้นล่าง)'],
    ['thai9', thai9Text, 'บ้านไทยพอเพียง 9 (2 ชั้น 3 ห้องนอน 2 ห้องน้ำ ครัวชั้นล่าง)'],
    ['elderS', elderSText, 'บ้านผู้สูงวัย ขนาดเล็ก (ชั้นเดียว 1 ห้องนอน ทางลาด)'],
    ['araya2', araya2Text, 'บ้านอารยสถาปัตย์ 2 (ชั้นเดียว 2 ห้องนอน ทางลาด โรงจอดรถ)'],
    ['nordic1', nordic1Text, 'บ้านมูจิ นอร์ดิก (ชั้นเดียว 3 ห้องนอน มุกกระจก โรงจอดรถ)'],
    ['family1', family1Text, 'บ้านครอบครัวไทยร่วมสมัย 1 (ชั้นเดียว 2 ห้องนอน ที่จอดรถ)'],
    ['family2', family2Text, 'บ้านครอบครัวไทยร่วมสมัย 2 (ชั้นเดียว 3 ห้องนอน 2 ห้องน้ำ ที่จอดรถ)'],
    ['family3', family3Text, 'บ้านครอบครัวไทยร่วมสมัย 3 (2 ชั้น 3 ห้องนอน 2 ห้องน้ำ ที่จอดรถ)'],
    ['family4', family4Text, 'บ้านครอบครัวไทยร่วมสมัย 4 (2 ชั้น 3 ห้องนอน 3 ห้องน้ำ ที่จอดรถ)'],
    ['family6', family6Text, 'บ้านครอบครัวไทยร่วมสมัย 6 (ชั้นเดียว 2 ห้องนอน หลังคาปั้นหยา ที่จอดรถ)'],
    ['family7', family7Text, 'บ้านครอบครัวไทยร่วมสมัย 7 (ชั้นเดียว 3 ห้องนอน 2 ห้องน้ำ หลังคาปั้นหยา ที่จอดรถ)'],
    ['family8', family8Text, 'บ้านครอบครัวไทยร่วมสมัย 8 (2 ชั้น 3 ห้องนอน 2 ห้องน้ำ หลังคาปั้นหยา ที่จอดรถ)'],
    ['family9', family9Text, 'บ้านครอบครัวไทยร่วมสมัย 9 (2 ชั้น 3 ห้องนอน 3 ห้องน้ำ หลังคาปั้นหยา ที่จอดรถ)'],
    ['family10', family10Text, 'บ้านครอบครัวไทยร่วมสมัย 10 (2 ชั้น 4 ห้องนอน 3 ห้องน้ำ หลังคาปั้นหยา ที่จอดรถ)'],
    ['happy1', happy1Text, 'บ้านครอบครัวไทยเป็นสุข 1 (ชั้นเดียว 2 ห้องนอน หลังคาปั้นหยา ที่จอดรถ)'],
    ['happy2', happy2Text, 'บ้านครอบครัวไทยเป็นสุข 2 (ชั้นเดียว 3 ห้องนอน 2 ห้องน้ำ ที่จอดรถ)'],
    ['happy3', happy3Text, 'บ้านครอบครัวไทยเป็นสุข 3 (2 ชั้น 3 ห้องนอน 2 ห้องน้ำ ที่จอดรถ)'],
    ['happy4', happy4Text, 'บ้านครอบครัวไทยเป็นสุข 4 (2 ชั้น 3 ห้องนอน 4 ห้องน้ำ ที่จอดรถ 2 คัน)'],
    ['happy5', happy5Text, 'บ้านครอบครัวไทยเป็นสุข 5 (2 ชั้น 3 ห้องนอน 3 ห้องน้ำ มุขหน้าต่าง ที่จอดรถ)'],
    ['happy6', happy6Text, 'บ้านครอบครัวไทยเป็นสุข 6 (2 ชั้น 3 ห้องนอน 3 ห้องน้ำ เฉลียงข้าง ที่จอดรถ)'],
    ['happy7', happy7Text, 'บ้านครอบครัวไทยเป็นสุข 7 (2 ชั้น 3 ห้องนอน 5 ห้องน้ำ ห้องทำงาน ที่จอดรถ 2 คัน)'],
    ['happy8', happy8Text, 'บ้านครอบครัวไทยเป็นสุข 8 (2 ชั้น 3 ห้องนอน 5 ห้องน้ำ ห้องพระ ดาดฟ้าเหนือที่จอดรถ)'],
    ['smile001', smile001Text, 'บ้านงามพิศ (2 ชั้น 3 ห้องนอน 2 ห้องน้ำ ที่จอดรถ)'],
    ['smile002', smile002Text, 'บ้านชิดชม (2 ชั้น 3 ห้องนอน 4 ห้องน้ำ ห้องแม่บ้าน ที่จอดรถ)'],
    ['smile003', smile003Text, 'บ้านแสงดาว (2 ชั้น 3 ห้องนอน 2 ห้องน้ำ ที่จอดรถ)'],
    ['smile004', smile004Text, 'บ้านสกาวรัตน์ (2 ชั้น 3 ห้องนอน 3 ห้องน้ำ ห้องคนใช้ ที่จอดรถ 2 คัน)'],
    ['smile005', smile005Text, 'บ้านสราญรมย์ 2 (2 ชั้น 4 ห้องนอน 3 ห้องน้ำ)'],
    ['smile006', smile006Text, 'บ้านภัทรวรรณ (2 ชั้น 3 ห้องนอน 4 ห้องน้ำ ห้องคนใช้ ที่จอดรถ 2 คัน)'],
    ['smile007', smile007Text, 'บ้านนวสถาน 2 (2 ชั้น 3 ห้องนอน 4 ห้องน้ำ ห้องคนใช้ ที่จอดรถ)'],
    ['smile008', smile008Text, 'บ้านสราญจิต 2 (2 ชั้น 3 ห้องนอน 4 ห้องน้ำ ห้องคนใช้ โรงจอดรถแยก 2 คัน)'],
    ['smile009', smile009Text, 'บ้านงามพิศ 2 (2 ชั้น 3 ห้องนอน 4 ห้องน้ำ ห้องคนใช้ ที่จอดรถ)'],
    ['smile010', smile010Text, 'บ้านอัครสถาน (2 ชั้น 3 ห้องนอน 4 ห้องน้ำ ห้องคนใช้ ที่จอดรถ)'],
    ['smile011', smile011Text, 'บ้านภูมิฐาน 2 (2 ชั้น 4 ห้องนอน 3 ห้องน้ำ ห้องออกกำลังกาย ที่จอดรถ)'],
    ['smile012', smile012Text, 'บ้านรมย์ชลี (2 ชั้น 3 ห้องนอน 3 ห้องน้ำ มุขระเบียง)'],
    ['smile013', smile013Text, 'บ้านรมย์รุจี (2 ชั้น 3 ห้องนอน 3 ห้องน้ำ มุขระเบียง)'],
    ['smile014', smile014Text, 'บ้านพญาสัตบรรณ (2 ชั้น 3 ห้องนอน 4 ห้องน้ำ ห้องคนใช้ โถงสูง ที่จอดรถ 2 คัน)'],
    ['smile015', smile015Text, 'บ้านภูมิฐาน 5 (2 ชั้น 4 ห้องนอน 4 ห้องน้ำ ห้องคนใช้ โถงสูง ที่จอดรถ 2 คัน)'],
    ['smile016', smile016Text, 'บ้านชวนชม (2 ชั้น 3 ห้องนอน 4 ห้องน้ำ ห้องคนใช้ โถงสูง ที่จอดรถ 2 คัน)'],
    ['smile017', smile017Text, 'บ้านพรอำไพ (2 ชั้น 3 ห้องนอน 3 ห้องน้ำ ห้องคนใช้)'],
    ['smile018', smile018Text, 'บ้านคฑาเงิน (2 ชั้น 3 ห้องนอน 3 ห้องน้ำ ที่จอดรถ 2 คัน)'],
    ['smile019', smile019Text, 'บ้านคฑาทอง (2 ชั้น 3 ห้องนอน 3 ห้องน้ำ ที่จอดรถ)'],
    ['smile020', smile020Text, 'บ้านคฑาเพชร (2 ชั้น 3 ห้องนอน 2 ห้องน้ำ ที่จอดรถ)'],
    ['smile021', smile021Text, 'บ้านเฟืองฟ้า (2 ชั้น 3 ห้องนอน 3 ห้องน้ำ ที่จอดรถ)'],
    ['smile022', smile022Text, 'บ้านกรรณิการ์ (2 ชั้น 3 ห้องนอน 3 ห้องน้ำ ที่จอดรถ)'],
    ['smile023', smile023Text, 'บ้านกฤษณา (2 ชั้น 3 ห้องนอน 3 ห้องน้ำ ที่จอดรถ)'],
    ['smile024', smile024Text, 'บ้านสุพรรณิการ์ (2 ชั้น 3 ห้องนอน 3 ห้องน้ำ ที่จอดรถ)'],
    ['smile025', smile025Text, 'บ้านแก้วมุกดา (2 ชั้น 3 ห้องนอน 2 ห้องน้ำ ที่จอดรถ)'],
    ['smile026', smile026Text, 'บ้านทองอุไร (2 ชั้น 3 ห้องนอน 3 ห้องน้ำ ที่จอดรถ)'],
    ['smile027', smile027Text, 'บ้านสร้อยฟ้า (2 ชั้น 3 ห้องนอน 4 ห้องน้ำ ห้องคนรับใช้ โรงจอดรถ)'],
    ['smile028', smile028Text, 'บ้านแคทลียา (2 ชั้น 3 ห้องนอน 3 ห้องน้ำ ที่จอดรถ 2 คัน)'],
    ['smile029', smile029Text, 'บ้านแก้วเจ้าจอม (2 ชั้น 3 ห้องนอน 3 ห้องน้ำ ที่จอดรถ)'],
    ['smile031', smile031Text, 'บ้านสร้อยแสงจันทร์ (2 ชั้น 3 ห้องนอน 3 ห้องน้ำ ที่จอดรถ)'],
    ['smile032', smile032Text, 'บ้านพุดพิชญา (2 ชั้น 3 ห้องนอน 2 ห้องน้ำ ที่จอดรถ)'],
    ['smile033', smile033Text, 'บ้านมณีรัตนา (2 ชั้น 3 ห้องนอน 3 ห้องน้ำ ที่จอดรถ)'],
    ['smile034', smile034Text, 'บ้านกาญจนิกา (2 ชั้น 3 ห้องนอน 2 ห้องน้ำ ที่จอดรถ)'],
    ['smile035', smile035Text, 'บ้านอรุณเบิกฟ้า (2 ชั้น 3 ห้องนอน 2 ห้องน้ำ ห้องพักผ่อนเล่นระดับ)'],
    ['smile036', smile036Text, 'บ้านชมพูนุช (2 ชั้น 3 ห้องนอน 4 ห้องน้ำ ห้องพระเล่นระดับ ที่จอดรถ)'],
    ['smile037', smile037Text, 'บ้านจามจุรี (2 ชั้น 3 ห้องนอน 3 ห้องน้ำ ที่จอดรถ)'],
    ['smile038', smile038Text, 'บ้านพลอยไข่มุก (2 ชั้น 3 ห้องนอน 2 ห้องน้ำ ที่จอดรถ)'],
    ['smile039', smile039Text, 'บ้านยลดา (2 ชั้น 3 ห้องนอน 3 ห้องน้ำ ที่จอดรถ)'],
    ['smile040', smile040Text, 'บ้านลีลาวดี (2 ชั้น 3 ห้องนอน 3 ห้องน้ำ ที่จอดรถ)'],
    ['smile041', smile041Text, 'บ้านสนฉัตร (2 ชั้น 3 ห้องนอน 3 ห้องน้ำ ที่จอดรถ)'],
    ['smile042', smile042Text, 'บ้านออมทอง (2 ชั้น 3 ห้องนอน 5 ห้องน้ำ ห้องแม่บ้าน ที่จอดรถ)'],
    ['smile043', smile043Text, 'บ้านชมพูพันธุ์ทิพย์ (2 ชั้น 3 ห้องนอน 5 ห้องน้ำ ห้องแม่บ้าน ที่จอดรถ)'],
    ['smile044', smile044Text, 'บ้านราชาวดี (2 ชั้น 3 ห้องนอน 3 ห้องน้ำ ที่จอดรถ)'],
    ['smile045', smile045Text, 'บ้านการเวก (2 ชั้น 3 ห้องนอน 4 ห้องน้ำ ห้องแม่บ้าน ศาลา ที่จอดรถ)'],
    ['smile046', smile046Text, 'บ้านออมเงิน (2 ชั้น 3 ห้องนอน 3 ห้องน้ำ ที่จอดรถ)'],
    ['smile047', smile047Text, 'บ้านออมเพชร (2 ชั้น 3 ห้องนอน 2 ห้องน้ำ ที่จอดรถ)'],
    ['smile048', smile048Text, 'บ้านพูลทอง (2 ชั้น 3 ห้องนอน 3 ห้องน้ำ ที่จอดรถ)'],
    ['smile049', smile049Text, 'บ้านสะบันงา (2 ชั้น 3 ห้องนอน 4 ห้องน้ำ ห้องแม่บ้าน ที่จอดรถ)'],
    ['smile050', smile050Text, 'บ้านบุหรง (2 ชั้น 3 ห้องนอน 4 ห้องน้ำ ห้องแม่บ้าน ที่จอดรถ)'],
    ['smile051', smile051Text, 'บ้านช้อนทอง (2 ชั้น 3 ห้องนอน 3 ห้องน้ำ ที่จอดรถ)'],
    ['smile052', smile052Text, 'บ้านพรประภา (2 ชั้น 3 ห้องนอน 5 ห้องน้ำ ห้องคนใช้ ที่จอดรถ)'],
    ['smile053', smile053Text, 'บ้านร่วมสมัย (2 ชั้น 3 ห้องนอน 3 ห้องน้ำ ที่จอดรถ 2 คัน)'],
    ['smile062', smile062Text, 'บ้านไทยอนุรักษ์ไทย ภาคเหนือ (2 ชั้น 3 ห้องนอน 3 ห้องน้ำ ใต้ถุนจอดรถ)'],
    ['smile063', smile063Text, 'บ้านไทยอนุรักษ์ไทย ภาคกลาง (2 ชั้น 2 ห้องนอน 2 ห้องน้ำ ใต้ถุนจอดรถ)'],
    ['smile064', smile064Text, 'บ้านไทยอนุรักษ์ไทย ภาคอีสาน (2 ชั้น 2 ห้องนอน 2 ห้องน้ำ ใต้ถุนเอนกประสงค์)'],
    ['smile065', smile065Text, 'บ้านไทยอนุรักษ์ไทย ภาคใต้ (2 ชั้น 2 ห้องนอน 1 ห้องน้ำ จอดรถ 2 คัน)'],
    ['smile066', smile066Text, 'บ้านพักอาศัยแบบประหยัด 1 (ชั้นเดียว 1 ห้องนอน 1 ห้องน้ำ)'],
    ['smile067', smile067Text, 'ตึกแถวอนุรักษ์ ภาคกลาง (2 ชั้นมีชั้นลอย 4 คูหา)'],
    ['smile068', smile068Text, 'ตึกแถวอนุรักษ์ ภาคใต้ (2 ชั้นมีชั้นลอย 4 คูหา)'],
    ['smile069', smile069Text, 'ตึกแถวอนุรักษ์ ภาคเหนือ (2 ชั้นมีชั้นลอย 4 คูหา)'],
    ['smile070', smile070Text, 'ตึกแถวอนุรักษ์ ภาคอีสาน (2 ชั้นมีชั้นลอย 4 คูหา)'],
    ['smile071', smile071Text, 'บ้านพวงแก้ว (ชั้นเดียว 2 ห้องนอน 2 ห้องน้ำ)'],
    ['smile072', smile072Text, 'บ้านแววมยุรา (ชั้นเดียว 2 ห้องนอน 1 ห้องน้ำ)'],
    ['smile073', smile073Text, 'บ้านการะเกด (ชั้นเดียว 2 ห้องนอน 1 ห้องน้ำ ที่จอดรถ)'],
    ['smile074', smile074Text, 'บ้านรสสุคนธ์ (ชั้นเดียว 2 ห้องนอน 1 ห้องน้ำ)'],
    ['smile075', smile075Text, 'บ้านนนทรี (ชั้นเดียว 2 ห้องนอน 1 ห้องน้ำ)'],
    ['smile076', smile076Text, 'บ้านราชพฤกษ์ (ชั้นเดียว 3 ห้องนอน 2 ห้องน้ำ)'],
    ['smile077', smile077Text, 'บ้านพุดซ้อน (ชั้นเดียว 3 ห้องนอน 2 ห้องน้ำ ที่จอดรถ)'],
    ['smile078', smile078Text, 'บ้านอรพินท์ (ชั้นเดียวยกพื้น 1 ห้องนอน 1 ห้องน้ำ)'],
    ['smile079', smile079Text, 'บ้านลินจง (2 ชั้น 3 ห้องนอน 2 ห้องน้ำ ที่จอดรถ)'],
    ['smile080', smile080Text, 'บ้านพุดตาน (2 ชั้น 2 ห้องนอน 2 ห้องน้ำ)'],
    ['smile081', smile081Text, 'บ้านตันหยง (2 ชั้น 2 ห้องนอน 2 ห้องน้ำ ที่จอดรถ)'],
    ['smile082', smile082Text, 'บ้านชงโค (2 ชั้น 2 ห้องนอน 2 ห้องน้ำ)'],
    ['smile083', smile083Text, 'บ้านโกสุม (2 ชั้น 3 ห้องนอน 2 ห้องน้ำ ที่จอดรถ)'],
    ['smile084', smile084Text, 'บ้านมณฑา (2 ชั้น 3 ห้องนอน 2 ห้องน้ำ ที่จอดรถ)'],
    ['smile085', smile085Text, 'บ้านเพชรมณี (บ้านประหยัดพลังงาน ชั้นเดียว 1 ห้องนอน 1 ห้องน้ำ มีสวนในบ้าน)'],
    ['smile086', smile086Text, 'บ้านเพชรไพลิน (บ้านประหยัดพลังงาน 2 ชั้น 2 ห้องนอน 2 ห้องน้ำ)'],
    ['smile087', smile087Text, 'บ้านเพชรชมพู (บ้านประหยัดพลังงาน 2 ชั้น 3 ห้องนอน 2 ห้องน้ำ)'],
    ['smile088', smile088Text, 'บ้านเพชรรัตน์ (บ้านประหยัดพลังงาน ชั้นเดียว 32 ตร.ม. 1 ห้องนอน 1 ห้องน้ำ)'],
    ['smile089', smile089Text, 'บ้านเพชรพวงทอง (บ้านประหยัดพลังงาน 2 ชั้น 100 ตร.ม. 3 ห้องนอน 2 ห้องน้ำ)'],
    ['smile090', smile090Text, 'บ้านจันทร์ผา (บ้านชั้นเดียว 8x8 ม. 3 ห้องนอน 2 ห้องน้ำ หลังคาปั้นหยา)'],
    ['smile091', smile091Text, 'บ้านถุงเงินถุงทอง (บ้านชั้นเดียว 30.75 ตร.ม. 1 ห้องนอน 1 ห้องน้ำ หลังคาเพิงหมาแหงน)'],
    ['smile092', smile092Text, 'บ้านทรงบาดาล (บ้านชั้นเดียว 6x10 ม. 2 ห้องนอน 1 ห้องน้ำ ที่จอดรถ 1 คัน)'],
    ['smile093', smile093Text, 'บ้านทองหลาง (บ้าน 2 ชั้น 3 ห้องนอน 2 ห้องน้ำ ที่จอดรถ 1 คัน)'],
    ['smile094', smile094Text, 'บ้านธรรมรักษา (บ้าน 2 ชั้น 3 ห้องนอน 3 ห้องน้ำ ที่จอดรถ 1 คัน)'],
    ['smile095', smile095Text, 'บ้านเงินไหลมา (บ้าน 2 ชั้น 4 ห้องนอน 3 ห้องน้ำ ห้องทำงาน ห้องพระ ที่จอดรถ 1 คัน)'],
    ['smile096', smile096Text, 'บ้านพู่ระพง (บ้าน 2 ชั้น 3 ห้องนอน 2 ห้องน้ำ ที่จอดรถ 1 คัน หลังคาปั้นหยา)'],
    ['smile097', smile097Text, 'บ้านอินทนิล (บ้าน 2 ชั้น 3 ห้องนอน 2 ห้องน้ำ ที่จอดรถ 1 คัน หลังคาจั่ว)'],
    ['smile098', smile098Text, 'บ้านกัลปพฤกษ์ (บ้าน 3 ชั้น 5 ห้องนอน 3 ห้องน้ำ ห้องพระ ระเบียงดาดฟ้า ที่จอดรถ หลังคาปั้นหยา)'],
    ['smile099', smile099Text, 'บ้านทองกวาว (บ้าน 3 ชั้น 4 ห้องนอน 3 ห้องน้ำ ห้องพระ ห้องนั่งเล่น ระเบียง 6 จุด ที่จอดรถ หลังคาปั้นหยา)'],
    ['smile100', smile100Text, 'บ้านบานบุรี (บ้านแถวหน้าแคบ 3 ชั้น 3 ห้องนอน 3 ห้องน้ำ ห้องนั่งเล่น ระเบียง 2 จุด แผงระแนงไม้บังแดด หลังคาเพิงหมาแหงน)'],
    ['qd2', qd2Text, 'บ้านต้านภัยพิบัติแผ่นดินไหว 2 (2 ชั้น 3 ห้องนอน 2 ห้องน้ำ ระเบียง ที่จอดรถ พื้นที่ 158 ตร.ม.)'],
    ['eq8', eq8Text, 'บ้านครอบครัวไทยร่วมสมัย 8 (ต้านทานแผ่นดินไหว)'],
    ['eq5', eq5Text, 'บ้านครอบครัวไทยร่วมสมัย 5 (ต้านทานแผ่นดินไหว)'],
    ['eq4', eq4Text, 'บ้านครอบครัวไทยร่วมสมัย 4 (ต้านทานแผ่นดินไหว)'],
    ['eq1', eq1Text, 'บ้านครอบครัวไทยร่วมสมัย 1 (ต้านทานแผ่นดินไหว)'],
    ['qd1', qd1Text, 'บ้านต้านภัยพิบัติแผ่นดินไหว 1 (ชั้นเดียว 3 ห้องนอน 2 ห้องน้ำ เฉลียง ที่จอดรถ พื้นที่ 120 ตร.ม.)'],
    ['care2q', care2qText, 'บ้านห่วงใยไทยประชาสุขใจ 2 (ต้านทานแผ่นดินไหว)'],
    ['care1q', care1qText, 'บ้านห่วงใยไทยประชาสุขใจ 1 (ต้านทานแผ่นดินไหว)'],
    ['care2', care2Text, 'บ้านห่วงใยไทยประชาสุขใจ 2 (บ้านชั้นเดียวสำหรับผู้ใช้รถเข็นและผู้สูงอายุ 2 ห้องนอน 2 ห้องน้ำ ทางลาด 2 ทาง โรงจอดรถ หลังคาปั้นหยา)'],
    ['care1', care1Text, 'บ้านห่วงใยไทยประชาสุขใจ 1 (บ้านชั้นเดียวสำหรับผู้ใช้รถเข็นและผู้สูงอายุ 2 ห้องนอน 1 ห้องน้ำ ทางลาด 2 ทาง ลานจอดรถ หลังคาปั้นหยา)'],
    ['eco3', eco3Text, 'บ้านพักอาศัยแบบประหยัด 3 (บ้าน 2 ชั้น 2 ห้องนอน 1 ห้องน้ำ ห้องรับแขก ครัว ห้องเก็บของ หลังคาจั่ว)'],
    ['eco2', eco2Text, 'บ้านพักอาศัยแบบประหยัด 2 (บ้านยกพื้นสูง 1.50 ม. 1 ห้องนอน 1 ห้องน้ำ ห้องรับแขก ครัว ลานซักล้าง หลังคาจั่วมีกันสาดข้าง)'],
    ['relief3b', relief3bText, 'บ้านไทยช่วยไทย บ้านผู้ประสบภัย 3 อาคารสุขา (อาคารสุขารวม ส้วม 6 ห้อง อาบน้ำ 6 ห้อง ใช้คู่กับอาคารที่พัก 10 ห้อง)'],
    ['relief3', relief3Text, 'บ้านไทยช่วยไทย บ้านผู้ประสบภัย 3 (อาคารที่พักรวมยกพื้นโครงเหล็ก 10 ห้องนอน)'],
    ['relief2', relief2Text, 'บ้านไทยช่วยไทย บ้านผู้ประสบภัย 2 (บ้านใต้ถุนสูง เสาคาน ค.ส.ล. ห้องครัวและห้องน้ำชั้นล่าง 1 ห้องนอนและพื้นที่เอนกประสงค์ชั้นบน)'],
    ['relief1', relief1Text, 'บ้านไทยช่วยไทย บ้านผู้ประสบภัย 1 (บ้านไม้ยกพื้น 1 ห้องนอน 1 ห้องน้ำ ชานเอนกประสงค์ หลังคาจั่วต่อเพิง)'],
    ['reliefC', reliefCText, 'บ้านผู้ประสบภัย type C (บ้านไม้ยกพื้นใต้ถุนโล่ง 2 ห้องนอน 1 ห้องน้ำ ชานเอนกประสงค์ หลังคาจั่วต่อเพิง)'],
    ['reliefB', reliefBText, 'บ้านผู้ประสบภัย type B (บ้านไม้ชั้นเดียวพื้นติดดิน 2 ห้องนอน 1 ห้องน้ำ หลังคาจั่ว)'],
    ['reliefA', reliefAText, 'บ้านผู้ประสบภัย type A (บ้านไม้ยกพื้นใต้ถุนโล่ง 2 ห้องนอน 1 ห้องน้ำ เสาสำเร็จรูป หลังคาจั่ว)'],
    ['namjai3', namjai3Text, 'บ้านรวมน้ำใจไทย สำหรับผู้ประสบภัย 3 (บ้านไม้ยกพื้นชั้นเดียว 1 ห้องนอน 1 ห้องน้ำ โถงโล่ง หลังคาปั้นหยามีจั่วเล็ก)'],
    ['namjai2', namjai2Text, 'บ้านรวมน้ำใจไทย สำหรับผู้ประสบภัย 2 (บ้านไม้ยกพื้นชั้นเดียว ห้องอเนกประสงค์ 1 ห้อง ห้องน้ำแยกภายนอก หลังคาจั่ว)'],
    ['namjai1', namjai1Text, 'บ้านรวมน้ำใจไทย สำหรับผู้ประสบภัย 1 (บ้านไม้ยกพื้นชั้นเดียว 1 ห้องนอน ห้องน้ำแยกภายนอก หลังคาปั้นหยา)'],
  ]) { const h = parseHouse(text, id).def; HOUSES[id] = { ...h, name: h.name, label }; }
  // กลุ่ม ออกแบบเอง: แบบที่ออกแบบเองด้วย skill house-plan-3d
  for (const [id, text, label] of [
    ['diy01', diy01Text, 'บ้านนอร์ดิก S13 (ชั้นเดียว 3 ห้องนอน 2 ห้องน้ำ ที่จอดรถ 2 คัน)'],
    ['diy02', diy02Text, 'บ้านคอทเทจ C01 (ชั้นเดียว 4 ห้องนอน 3 ห้องน้ำ)'],
    ['diy03', diy03Text, 'บ้านมินิมอล N30 (ชั้นเดียว 3 ห้องนอน 2 ห้องน้ำ ที่จอดรถ)'],
    ['diy04', diy04Text, 'บ้าน Muji นอร์ดิกพาสเทล S07 (ชั้นเดียว 3 ห้องนอน 2 ห้องน้ำ ที่จอดรถ)'],
    ['diy05', diy05Text, 'บ้าน Muji นอร์ดิกบ้านสวน S03 (ชั้นเดียว 3 ห้องนอน 2 ห้องน้ำ ที่จอดรถ 2 คัน)'],
    ['diy06', diy06Text, 'บ้านจั่วโมเดิร์น ส้ม–ขาว SM (ชั้นเดียว 3 ห้องนอน 2 ห้องน้ำ ที่จอดรถ)'],
    ['diy07', diy07Text, 'บ้านโมเดิร์นทรอปิคอล TR1 (ชั้นเดียว 2 ห้องนอน 2 ห้องน้ำ)'],
  ]) { const h = parseHouse(text, id).def; HOUSES[id] = { ...h, name: h.name, label, group: 'diy' }; }
}
export function registerCustom(id, text) {
  if (!isCustomId(id)) throw new Error('รหัสบ้านนำเข้าไม่ถูกต้อง');
  const r = parseHouse(text, id);
  if (!r.def) throw new Error(r.fatal);
  HOUSES[id] = r.def;
  return r;
}
export const defaultHouse = (id = 'araya1') => modernize((HOUSES[id] || araya1).create(), HOUSES[id] ? id : 'araya1', Object.keys(HOUSES), isCustomId(id));

// ตรวจไฟล์ที่เปิดเข้ามา และเติมส่วนที่ขาด
export function normalize(m) {
  const own = m?.houseText; if (m) delete m.houseText;
  if (!m || !m.grids || !Array.isArray(m.walls)) throw new Error('ไม่ใช่ไฟล์แบบบ้านของโปรแกรมนี้');
  if (own && isCustomId(m.houseId) && !HOUSES[m.houseId]) registerCustom(m.houseId, String(own));
  if (m.houseId && !Object.hasOwn(HOUSES, m.houseId)) throw new Error(`ไม่รู้จักแบบบ้าน "${m.houseId}" (ไฟล์มาจากโปรแกรมรุ่นใหม่กว่า?)`);
  m.houseId ??= 'araya1';
  for (const k of ['openings', 'rooms', 'slabs', 'ramps', 'stairs', 'columns', 'porchFrames', 'railings', 'roofs']) m[k] = m[k] || [];
  m.floorLevel ??= 0.4;
  m.defaultWallTop ??= 3.5;
  // ไฟล์รุ่นแรกไม่มีโครงสร้างและงานระบบ: เติมของแบบต้นฉบับ (ผูกกับกริดชื่อเดียวกัน)
  const d = defaultHouse(m.houseId);
  for (const k of ['structure', 'elec', 'sanitary', 'hvac', 'site', 'project']) if (!m[k]) m[k] = d[k];
  if (!m.look || !Object.keys(m.look).length) m.look = d.look; // งานเดิมที่ไม่เคยเลือกสี: ใช้ชุดสี 3 โทนของแบบ
  if (m.brief) m.brief = cleanBrief(m.brief);
  if (m.products) m.products = cleanProducts(m.products);
  m.format = 'home_project/2';
  return m;
}
