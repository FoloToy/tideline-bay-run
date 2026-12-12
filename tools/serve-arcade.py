"""Serve the local games and forward their same-origin API calls to passport-api."""
import argparse
import http.client
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit

root = Path(__file__).resolve().parents[1] / "site/dist"


class ArcadeServer(ThreadingHTTPServer):
    # Chrome can open a burst of connections for the games' many scripts/models.
    request_queue_size = 64


class Arcade(SimpleHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def end_headers(self):
        # Always revalidate local assets after a playtest edit.
        self.send_header("Cache-Control", "no-cache")
        super().end_headers()

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(root), **kwargs)

    def proxy(self):
        path = urlsplit(self.path).path
        if path != "/api/session" and not path.startswith("/api/motion/"):
            self.send_error(404)
            return
        size = int(self.headers.get("Content-Length", "0"))
        if size < 0 or size > 8192:
            self.send_error(413)
            return
        upstream = http.client.HTTPConnection("127.0.0.1", self.server.api_port, timeout=8)
        try:
            headers = {k: v for k, v in self.headers.items() if k.lower() not in ("host", "connection", "transfer-encoding")}
            upstream.request(self.command, self.path, body=self.rfile.read(size), headers=headers)
            response = upstream.getresponse()
            body = response.read()
            self.send_response(response.status)
            for k, v in response.getheaders():
                if k.lower() not in ("connection", "transfer-encoding", "date", "server", "content-length"):
                    self.send_header(k, v)
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
        except OSError:
            self.send_error(502, "Local passport-api unavailable")
        finally:
            upstream.close()

    do_POST = proxy

    def do_GET(self):
        if self.path.startswith("/api/"):
            return self.proxy()
        if self.path.startswith("/motion-games/started/"):
            # Never submit playtest events to the live ranking service.
            self.send_response(204)
            self.end_headers()
            return
        if self.path.startswith("/motion-games/"):
            self.path = self.path[len("/motion-games"):]
        return super().do_GET()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port", type=int, default=8788)
    parser.add_argument("--api-port", type=int, default=8789)
    args = parser.parse_args()
    with ArcadeServer(("127.0.0.1", args.port), Arcade) as server:
        server.api_port = args.api_port
        server.serve_forever()
