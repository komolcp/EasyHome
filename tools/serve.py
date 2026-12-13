"""เซิร์ฟเวอร์สำหรับเปิดโปรแกรมในเครื่อง (ไม่แคชไฟล์ เพื่อให้เห็นการแก้โค้ดทันที)

ใช้:  python tools/serve.py [พอร์ต]
"""
import functools
import http.server
import os
import sys


class NoCacheHandler(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, ".js": "text/javascript"}

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()


def main():
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8765
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    handler = functools.partial(NoCacheHandler, directory=root)
    with http.server.ThreadingHTTPServer(("127.0.0.1", port), handler) as httpd:
        print(f"เปิดที่ http://localhost:{port}/  (กด Ctrl+C เพื่อหยุด)", flush=True)
        httpd.serve_forever()


if __name__ == "__main__":
    main()
