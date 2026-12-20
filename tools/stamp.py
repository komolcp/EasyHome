"""ใส่เลขรุ่นให้ทุกไฟล์ใน index.html เพื่อไม่ให้เบราว์เซอร์ใช้ไฟล์เก่าปนกับไฟล์ใหม่

ใช้ก่อน commit ทุกครั้งที่แก้ src/ หรือ style.css:  python tools/stamp.py
ตรวจอย่างเดียว (คืนรหัส 1 ถ้ายังไม่ได้ใส่):        python tools/stamp.py --check
"""
import hashlib
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CDN = "https://cdn.jsdelivr.net/npm/three@0.170.0/"


def digest(path):  # ไม่ขึ้นกับรูปแบบขึ้นบรรทัดใหม่ของ Windows
    return hashlib.sha256(path.read_bytes().replace(b"\r\n", b"\n")).hexdigest()[:10]


PAGES = {"index.html": "src/app.js", "bim.html": "src/bim/app.js"}  # หน้าเว็บ: ไฟล์เริ่มของหน้านั้น


def stamped(html, page="index.html"):
    files = sorted((ROOT / "src").rglob("*.js"))
    tags = {f.relative_to(ROOT).as_posix(): digest(f) for f in files}
    css = digest(ROOT / "style.css")
    build = hashlib.sha256(json.dumps([tags, css]).encode()).hexdigest()[:10]
    imports = {"three": CDN + "build/three.module.js", "three/addons/": CDN + "examples/jsm/"}
    imports.update({f"./{name}": f"./{name}?v={tag}" for name, tag in tags.items() if name not in PAGES.values()})
    body = json.dumps({"imports": imports}, indent=2).replace("\n", "\n    ")
    for pattern, new in [
        (r'<script type="importmap">.*?</script>', f'<script type="importmap">\n    {body}\n  </script>'),
        (r'href="style\.css[^"]*"', f'href="style.css?v={css}"'),
        (f'src="{re.escape(PAGES[page])}[^"]*"', f'src="{PAGES[page]}?v={tags[PAGES[page]]}"'),
        (r'<meta name="build" content="[^"]*">', f'<meta name="build" content="{build}">'),
    ]:
        html, n = re.subn(pattern, lambda _: new, html, flags=re.S)
        if n != 1:
            raise SystemExit(f"{page}: พบ {pattern} {n} แห่ง ต้องมี 1")
    return html, build


def main():
    stale = []
    for page in PAGES:
        path = ROOT / page
        old = path.read_text(encoding="utf-8")
        new, build = stamped(old, page)
        if new != old:
            stale.append(page)
            if "--check" not in sys.argv:
                path.write_text(new, encoding="utf-8", newline="\n")
    if "--check" in sys.argv:
        print("ok" if not stale else "ต้องรัน python tools/stamp.py ก่อน commit (" + ", ".join(stale) + ")")
        raise SystemExit(bool(stale))
    print(f"รุ่น {build}")


if __name__ == "__main__":
    main()
