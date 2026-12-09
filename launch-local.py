#!/usr/bin/env python3
"""Launch both Kayock Starship modes on this machine only."""
import functools
import http.server
import pathlib
import threading
import sys
import webbrowser

site = pathlib.Path(__file__).resolve().parent
handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=site)
address = "127.0.0.1"
port = 8747
url = f"http://{address}:{port}/"
try:
    server = http.server.ThreadingHTTPServer((address, port), handler)
except OSError as failure:
    raise SystemExit(f"Cannot open {url} ({failure}). Close the other preview or use its existing page.")
print(f"Kayock Starship is at {url}\nKeep this window open while playing. Ctrl+C stops the local server.", flush=True)
if "--no-browser" not in sys.argv:
    threading.Thread(target=webbrowser.open, args=(url + "part-iv/?mission=rescue",), daemon=True).start()
try:
    server.serve_forever()
except KeyboardInterrupt:
    pass
finally:
    server.server_close()
