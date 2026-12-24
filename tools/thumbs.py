"""สร้างภาพตัวอย่างของบ้านทุกแบบในคลัง ลง assets/thumbs/<รหัส>.jpg

ใช้:  python tools/thumbs.py [พอร์ต]   แล้วเปิด http://localhost:<พอร์ต>/ ในเบราว์เซอร์
      จากนั้นเรียกใน DevTools:  await homeProject.makeThumbs()        (เฉพาะแบบที่ยังไม่มีภาพ)
                                await homeProject.makeThumbs(true)    (ทำใหม่ทุกแบบ)
รับไฟล์จากเครื่องนี้เท่านั้น และเขียนได้เฉพาะ assets/thumbs
"""
import functools
import http.server
import pathlib
import re
import sys

from serve import NoCacheHandler

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / "assets" / "thumbs"


class Handler(NoCacheHandler):
    def do_POST(self):
        name = re.fullmatch(r"/thumbs/([A-Za-z0-9]{1,24})\.jpg", self.path)
        size = int(self.headers.get("Content-Length") or 0)
        host = (self.headers.get("Origin") or "").split("//")[-1]
        if not name or not 0 < size < 400_000 or host != self.headers.get("Host"):
            return self.send_error(400)
        data = self.rfile.read(size)
        if data[:3] != b"\xff\xd8\xff":
            return self.send_error(400)
        OUT.mkdir(parents=True, exist_ok=True)
        (OUT / f"{name[1]}.jpg").write_bytes(data)
        self.send_response(204)
        self.end_headers()


if __name__ == "__main__":
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8797
    with http.server.ThreadingHTTPServer(("127.0.0.1", port), functools.partial(Handler, directory=str(ROOT))) as httpd:
        print(f"เปิดที่ http://localhost:{port}/  (กด Ctrl+C เพื่อหยุด)", flush=True)
        httpd.serve_forever()
