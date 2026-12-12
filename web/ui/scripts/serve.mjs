// Tiny static server for a built folder: node scripts/serve.mjs <dir> <port>  (avoids the single-instance vite lock)
import http from "node:http"; import fs from "node:fs"; import path from "node:path";
const [dir, port] = [path.resolve(process.argv[2]), Number(process.argv[3])];
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".ico": "image/x-icon", ".woff2": "font/woff2", ".woff": "font/woff", ".json": "application/json", ".webmanifest": "application/manifest+json" };
http.createServer((req, res) => {
  let p = path.join(dir, decodeURIComponent(new URL(req.url, "http://x").pathname)); if (p.endsWith(path.sep) || !fs.existsSync(p)) p = path.join(dir, "index.html");
  if (!p.startsWith(dir)) { res.writeHead(403).end(); return; }
  res.writeHead(200, { "content-type": types[path.extname(p)] || "application/octet-stream" }); fs.createReadStream(p).pipe(res);
}).listen(port, "127.0.0.1", () => console.log("serving", dir, port));
