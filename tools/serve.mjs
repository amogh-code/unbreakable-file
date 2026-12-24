// node tools/serve.mjs [port]: the site on http://localhost:4181
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const root = path.resolve(new URL('..', import.meta.url).pathname), port = +process.argv[2] || 4181;
const type = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json', '.woff2': 'font/woff2', '.mjs': 'text/javascript', '.webp': 'image/webp', '.jpg': 'image/jpeg' };
http.createServer((q, s) => {
  let f = path.join(root, decodeURIComponent(new URL(q.url, 'http://x').pathname)); if (f.endsWith(path.sep) || f === root) f = path.join(root, 'index.html');
  if (!f.startsWith(root) || !fs.existsSync(f)) return s.writeHead(404).end('Not here');
  s.writeHead(200, { 'content-type': type[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(s);
}).listen(port, () => console.log('http://localhost:' + port));
