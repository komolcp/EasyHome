"""สร้างภาพแบบเดิม (underlay) จาก PDF เพื่อวางซ้อนใต้แปลน 2 มิติในโปรแกรม

ใช้:  python tools/make_underlay.py <บ้าน> <ไฟล์แบบ.pdf>
      บ้าน = araya1 หรือ thai5 (แผ่น A-05 หน้า 12 มาตราส่วน 1:100 ทั้งสองหลัง)
พิมพ์ค่า underlay สำหรับใส่ใน src/houses/<บ้าน>.js
ต้องติดตั้ง PyMuPDF:  pip install pymupdf
"""
import json
import sys

import pymupdf

PT_PER_M = 72 / 25.4 * 10      # มาตราส่วน 1:100 -> 1 เมตร = 10 มม. บนกระดาษ = 28.3465 pt
DPI = 200
# x0, y0 = ตำแหน่งจุดกำเนิด (กริดแรกของแกน x และ y) บนหน้า PDF (pt), clip = ส่วนที่ตัดมา
HOUSES = {
    "araya1": {"page": 12, "x0": 374.1, "y0": 626.0, "clip": (300, 180, 700, 680), "out": "assets/a05_underlay.png"},
    "thai5": {"page": 12, "x0": 449.0, "y0": 620.3, "clip": (370, 200, 860, 700), "out": "assets/thai5_a05_underlay.png"},
}


def main():
    house, pdf = sys.argv[1], sys.argv[2]
    c = HOUSES[house]
    page = pymupdf.open(pdf)[c["page"] - 1]
    x0, y0, x1, y1 = c["clip"]
    page.get_pixmap(dpi=DPI, clip=pymupdf.Rect(x0, y0, x1, y1), colorspace=pymupdf.csGRAY).save(c["out"])
    print(json.dumps({
        "src": c["out"],
        "x": round((x0 - c["x0"]) / PT_PER_M, 3),   # ขอบซ้ายของภาพ (เมตร จากจุดกำเนิด)
        "y": round((c["y0"] - y0) / PT_PER_M, 3),   # ขอบบนของภาพ
        "w": round((x1 - x0) / PT_PER_M, 3),
        "h": round((y1 - y0) / PT_PER_M, 3),
    }, ensure_ascii=False))


if __name__ == "__main__":
    main()
