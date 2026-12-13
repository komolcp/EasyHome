// ตำแหน่งดวงอาทิตย์ (สูตรของ NOAA) · เวลาไทย UTC+7 · มุมทิศวัดจากทิศเหนือตามเข็มนาฬิกา
const RAD = Math.PI / 180;
export function sunPosition(lat, lon, date, hour, tz = 7) {
  const [Y, M, D] = date.split('-').map(Number);
  const doy = Math.floor((Date.UTC(Y, M - 1, D) - Date.UTC(Y, 0, 1)) / 864e5) + 1;
  const g = ((2 * Math.PI) / 365) * (doy - 1 + (hour - 12) / 24);
  const eq = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
  const dec = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g) + 0.000907 * Math.sin(2 * g) - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g);
  const tst = hour * 60 + eq + 4 * lon - 60 * tz, ha = (tst / 4 - 180) * RAD, la = lat * RAD;
  const sinAlt = Math.sin(la) * Math.sin(dec) + Math.cos(la) * Math.cos(dec) * Math.cos(ha);
  const alt = Math.asin(Math.max(-1, Math.min(1, sinAlt)));
  const az = Math.atan2(Math.sin(ha), Math.cos(ha) * Math.sin(la) - Math.tan(dec) * Math.cos(la)) + Math.PI;
  const h0 = Math.acos(Math.max(-1, Math.min(1, Math.cos(90.833 * RAD) / (Math.cos(la) * Math.cos(dec)) - Math.tan(la) * Math.tan(dec)))) / RAD;
  const noon = (720 - 4 * lon - eq + tz * 60) / 60;
  return { alt: alt / RAD, az: ((az / RAD) % 360 + 360) % 360, rise: noon - h0 / 15, set: noon + h0 / 15, noon };
}
// ทิศในแปลน [x, y, สูง] โดย north = มุมทิศของแกน y+ ของแปลน (0 = ด้านหลังบ้าน/แนว E หันไปทิศเหนือ)
export function sunVector(site, date, hour) {
  const p = sunPosition(site.lat, site.lon, date, hour), a = (p.az - (site.north || 0)) * RAD, h = p.alt * RAD;
  return { ...p, v: [Math.sin(a) * Math.cos(h), Math.cos(a) * Math.cos(h), Math.sin(h)] };
}
export const hhmm = (h) => { const t = Math.round(h * 60); return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`; };
