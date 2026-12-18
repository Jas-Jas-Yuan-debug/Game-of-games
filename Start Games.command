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

class GameFiles(SimpleHTTPRequestHandler):
    protocol_version = 'HTTP/1.1'

class GameServer(ThreadingHTTPServer):
    request_queue_size = 128

with GameServer(('127.0.0.1', 8765), GameFiles) as server:
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
PY
