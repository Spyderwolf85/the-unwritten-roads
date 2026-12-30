#!/usr/bin/env python3
"""Serve the demo to this computer and to phones on the same Wi-Fi. Ctrl+C stops it."""
import functools
import http.server
import socket
from pathlib import Path

PORT = 8080


class Handler(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map,
                      ".js": "text/javascript", ".glb": "model/gltf-binary"}

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()


address = "localhost"
try:
    with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as probe:
        probe.connect(("192.0.2.1", 80))  # picks the Wi-Fi interface; sends nothing
        address = probe.getsockname()[0]
except OSError:
    pass
handler = functools.partial(Handler, directory=str(Path(__file__).resolve().parent))
print(f"On this computer:  http://localhost:{PORT}")
print(f"On your iPhone:    http://{address}:{PORT}   (same Wi-Fi)")
http.server.ThreadingHTTPServer(("0.0.0.0", PORT), handler).serve_forever()
