#!/bin/zsh
cd "${0:A:h}" || exit 1
echo "Game of Games • http://127.0.0.1:8765/"
if curl -fsS --max-time 2 http://127.0.0.1:8765/README.md 2>/dev/null | grep -q '^# Game of Games'; then
  echo 'The game server is already running.'
  exit 0
fi
echo "Keep this window open while playing. Press Control-C to stop."
exec python3 - <<'PY'
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

root = Path.cwd().resolve()

class GameFiles(SimpleHTTPRequestHandler):
    protocol_version = 'HTTP/1.1'

    def send_head(self):
        # Keep repository metadata, training scripts and local files private.
        if self.headers.get('Host') not in {'127.0.0.1:8765', 'localhost:8765'}:
            self.send_error(403)
            return
        path = Path(self.translate_path(self.path))
        if path.is_dir():
            path = path / 'index.html'
        try:
            relative = path.resolve().relative_to(root)
        except (OSError, ValueError, RuntimeError):
            self.send_error(404)
            return
        if (str(relative) not in {'index.html', 'README.md', 'sw.js', 'asset-versions.js'} and
                (relative.parts[:1] != ('games',) or any(part.startswith('.') for part in relative.parts))):
            self.send_error(404)
            return
        if not path.is_file() or path != root / relative:
            self.send_error(404)
            return
        return super().send_head()

    def list_directory(self, path):
        self.send_error(404)
        return None

    def end_headers(self):
        self.send_header('X-Content-Type-Options', 'nosniff')
        self.send_header('X-Frame-Options', 'SAMEORIGIN')
        super().end_headers()

class GameServer(ThreadingHTTPServer):
    request_queue_size = 128

with GameServer(('127.0.0.1', 8765), GameFiles) as server:
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
PY
