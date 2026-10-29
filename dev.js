// Local dev server: the static site and the API on one origin, the same layout as the Vercel deploy.
// node dev.js   (PORT=8780, DATABASE_URL=postgres://localhost/mmstudios_dev by default; SITE_ROOT=<a built site> serves tools/build_site.sh output)
const http = require('http'), fs = require('fs'), path = require('path');
if (!process.env.DATABASE_URL) process.env.DATABASE_URL = 'postgres://localhost/mmstudios_dev';
const ROOT = process.env.SITE_ROOT ? path.resolve(process.env.SITE_ROOT) : __dirname, PORT = +process.env.PORT || 8780;
const { handle } = require(path.join(ROOT, 'api/_lib/app.js'));
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.glb': 'model/gltf-binary', '.webmanifest': 'application/manifest+json', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.m4a': 'audio/mp4', '.aac': 'audio/aac', '.wav': 'audio/wav' };
const HIDDEN = /(^|\/)(\.|node_modules|art\/|api\/_lib)|\.md$/; // the same files .vercelignore keeps off the deploy

function serveStatic(req, res) {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (HIDDEN.test(p.slice(1))) { res.statusCode = 404; return res.end('Not found'); }
  if (p === '/smash' || p === '/sixes' || p === '/swing') { res.statusCode = 308; res.setHeader('location', p + '/'); return res.end(); }
  // the site's one rewrite (vercel.json): /sixes/... is the Sixes game in sixes/prototype/, where no file of that path exists
  if (p.startsWith('/sixes/') && !fs.existsSync(path.join(ROOT, p))) p = '/sixes/prototype/' + p.slice('/sixes/'.length);
  // the site build serves golf-v3/ at /swing/ (tools/build_site.sh); in the repo the game is golf-v3/
  if (p.startsWith('/swing/') && !fs.existsSync(path.join(ROOT, p))) p = '/golf-v3/' + p.slice('/swing/'.length);
  let file = path.join(ROOT, p);
  if (!file.startsWith(ROOT)) { res.statusCode = 403; return res.end(); }
  if (fs.existsSync(file) && fs.statSync(file).isDirectory()) {
    if (!p.endsWith('/')) { res.statusCode = 308; res.setHeader('location', p + '/'); return res.end(); }
    file = path.join(file, 'index.html');
  }
  fs.readFile(file, (err, data) => {
    if (err) { res.statusCode = 404; return res.end('Not found'); }
    res.setHeader('content-type', TYPES[path.extname(file)] || 'application/octet-stream'); res.setHeader('cache-control', 'no-store'); res.end(data);
  });
}

function server() {
  return http.createServer((req, res) => {
    // a challenge link (/<game>/c/<id>): the preview page from the API, the same rewrite as vercel.json
    const c = /^\/(smash|sixes|swing)\/c\/([A-Za-z0-9]{8})\/?(\?.*)?$/.exec(req.url);
    if (c) { req.url = `/api/v1/challenges/${c[2]}/page`; return handle(req, res); }
    return req.url.startsWith('/api/v1') ? handle(req, res) : serveStatic(req, res);
  });
}
if (require.main === module) server().listen(PORT, () => console.log(`MM Studios dev: http://localhost:${PORT}/  (database ${process.env.DATABASE_URL})`));
module.exports = { server };
