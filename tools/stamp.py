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


def stamped(html):
    files = sorted((ROOT / "src").rglob("*.js"))
    tags = {f.relative_to(ROOT).as_posix(): digest(f) for f in files}
    css = digest(ROOT / "style.css")
    build = hashlib.sha256(json.dumps([tags, css]).encode()).hexdigest()[:10]
    imports = {"three": CDN + "build/three.module.js", "three/addons/": CDN + "examples/jsm/"}
    imports.update({f"./{name}": f"./{name}?v={tag}" for name, tag in tags.items() if name != "src/app.js"})
    body = json.dumps({"imports": imports}, indent=2).replace("\n", "\n    ")
    for pattern, new in [
        (r'<script type="importmap">.*?</script>', f'<script type="importmap">\n    {body}\n  </script>'),
        (r'href="style\.css[^"]*"', f'href="style.css?v={css}"'),
        (r'src="src/app\.js[^"]*"', f'src="src/app.js?v={tags["src/app.js"]}"'),
        (r'<meta name="build" content="[^"]*">', f'<meta name="build" content="{build}">'),
    ]:
        html, n = re.subn(pattern, lambda _: new, html, flags=re.S)
        if n != 1:
            raise SystemExit(f"index.html: พบ {pattern} {n} แห่ง ต้องมี 1")
    return html, build


def main():
    path = ROOT / "index.html"
    old = path.read_text(encoding="utf-8")
    new, build = stamped(old)
    if "--check" in sys.argv:
        print("ok" if new == old else "ต้องรัน python tools/stamp.py ก่อน commit")
        raise SystemExit(new != old)
    path.write_text(new, encoding="utf-8", newline="\n")
    print(f"รุ่น {build}")


if __name__ == "__main__":
    main()
