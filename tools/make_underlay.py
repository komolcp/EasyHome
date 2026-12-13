"""สร้างภาพแบบเดิม (underlay) จาก PDF เพื่อวางซ้อนใต้แปลน 2 มิติในโปรแกรม

ใช้:  python tools/make_underlay.py <ไฟล์แบบ.pdf> [หน้า] [ไฟล์ผลลัพธ์.png]

ค่าตั้งต้นเป็นของ Bann_Araya01.pdf หน้า 12 (แผ่น A-05 แปลนพื้นชั้นล่าง, 1:100)
ต้องติดตั้ง PyMuPDF:  pip install pymupdf
"""
import json
import sys

import pymupdf

PT_PER_M = 72 / 25.4 * 10      # มาตราส่วน 1:100 -> 1 เมตร = 10 มม. บนกระดาษ = 28.3465 pt
GRID1_X_PT = 374.1             # ตำแหน่งเส้นกริด 1 บนหน้า PDF (pt)
GRIDA_Y_PT = 626.0             # ตำแหน่งเส้นกริด A บนหน้า PDF (pt)
CLIP = (300, 180, 700, 680)    # ส่วนของหน้าที่ตัดมา (pt)
DPI = 200


def main():
    pdf = sys.argv[1] if len(sys.argv) > 1 else "Bann_Araya01.pdf"
    page_no = int(sys.argv[2]) if len(sys.argv) > 2 else 12
    out = sys.argv[3] if len(sys.argv) > 3 else "assets/a05_underlay.png"

    page = pymupdf.open(pdf)[page_no - 1]
    x0, y0, x1, y1 = CLIP
    page.get_pixmap(dpi=DPI, clip=pymupdf.Rect(x0, y0, x1, y1)).save(out)

    calib = {
        "src": out.replace("\\", "/"),
        "x": round((x0 - GRID1_X_PT) / PT_PER_M, 3),   # ขอบซ้ายของภาพ (เมตร, กริด 1 = 0)
        "y": round((GRIDA_Y_PT - y0) / PT_PER_M, 3),   # ขอบบนของภาพ (เมตร, กริด A = 0)
        "w": round((x1 - x0) / PT_PER_M, 3),
        "h": round((y1 - y0) / PT_PER_M, 3),
    }
    print(json.dumps(calib, ensure_ascii=False))


if __name__ == "__main__":
    main()
