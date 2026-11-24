#!/usr/bin/env node
/* A tiny static server for trying the game and the park in a browser, with NO caching.
 *   node tools/dev_server.js [port]        default 8765, only on 127.0.0.1; serves the repository root
 *
 * Why not `python3 -m http.server`: it sends no cache headers, so a browser keeps a script or the art list it fetched earlier for hours and shows
 * old code or old art after a pull (the park's walk looked "art-less" that way). This one answers `Cache-Control: no-store` on everything, so a
 * normal reload is always enough. Node's own modules only; nothing is installed or written.
 * URLs: http://127.0.0.1:8765/dev-park.html   http://127.0.0.1:8765/dev-park.html?dev   http://127.0.0.1:8765/dev.html   http://127.0.0.1:8765/dev-explore.html
 */
const http = require("http"),
  fs = require("fs"),
  path = require("path");
const ROOT = path.join(__dirname, "..");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json; charset=utf-8", ".png": "image/png", ".jpg": "image/jpeg", ".svg": "image/svg+xml", ".ttf": "font/ttf", ".woff2": "font/woff2", ".mp3": "audio/mpeg", ".ogg": "audio/ogg", ".webmanifest": "application/manifest+json", ".ico": "image/x-icon", ".txt": "text/plain; charset=utf-8" };

function serve(port = 8765) {
  const server = http.createServer((req, res) => {
    let rel;
    try {
      rel = decodeURIComponent(new URL(req.url, "http://x").pathname);
    } catch (e) {
      res.writeHead(400).end();
      return;
    }
    if (rel.endsWith("/")) rel += "index.html";
    const file = path.normalize(path.join(ROOT, rel));
    if (!file.startsWith(ROOT + path.sep) && file !== ROOT) {
      res.writeHead(403).end();
      return;
    }
    fs.readFile(file, (err, data) => {
      if (err) {
        res.writeHead(404, { "Cache-Control": "no-store" }).end("not found");
        return;
      }
      res.writeHead(200, { "Content-Type": TYPES[path.extname(file).toLowerCase()] || "application/octet-stream", "Cache-Control": "no-store" });
      res.end(data);
    });
  });
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, "127.0.0.1", () => resolve(server));
  });
}

module.exports = { serve };

if (require.main === module) {
  const port = +process.argv[2] || 8765;
  serve(port).then(
    () => console.log(`serving ${ROOT} at http://127.0.0.1:${port}/ (Cache-Control: no-store)\n  park:        http://127.0.0.1:${port}/dev-park.html\n  park + dev:  http://127.0.0.1:${port}/dev-park.html?dev\n  PokéSurvivor: http://127.0.0.1:${port}/dev.html`),
    (e) => {
      console.error("cannot listen on port " + port + ": " + e.message);
      process.exit(1);
    },
  );
}
