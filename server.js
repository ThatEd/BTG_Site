/**
 * BeTheGrid — Simple static file server.
 * Serves the Site/ folder over HTTP so fetch() of JSON data works
 * (file:// protocol blocks XHR/fetch to local files).
 *
 * Usage:  node server.js   → http://localhost:8080
 */
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = __dirname;
const PORT = process.env.PORT || 8080;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.csv': 'text/csv; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.webp': 'image/webp',
  '.otf': 'font/otf',
  '.ttf': 'font/ttf',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.wasm': 'application/wasm',
  '.txt': 'text/plain; charset=utf-8'
};

function contentType(file) {
  return MIME[path.extname(file).toLowerCase()] || 'application/octet-stream';
}

// In-memory messages for the live radio stand-in (see /api/radio-poll below).


const server = http.createServer((req, res) => {
  // Normalize URL, default to index.html
  let urlPath;
  try {
    urlPath = decodeURIComponent(req.url.split('?')[0]);
  } catch (e) {
    res.writeHead(400, { 'Content-Type': 'text/plain' }); res.end('Bad Request'); return;
  }
  if (urlPath === '/' || urlPath === '') urlPath = '/index.html';

  // BTG GT API. JSON file store under local-gt3/, no live DB access.
  if (urlPath === '/api/gt3/state' || urlPath === '/api/gt3/action') {
    require('./server/gt3-local').handle(req, res, urlPath);
    return;
  }

  if (urlPath === '/api/number-sheets') {
    try {
      const sheets = require('./scripts/build-number-manifest').discover(path.join(ROOT, 'driver-numbers'));
      res.writeHead(200, {'Content-Type':'application/json', 'Cache-Control':'no-store'});
      res.end(JSON.stringify({sheets}));
    } catch (e) { res.writeHead(500, {'Content-Type':'application/json'}); res.end(JSON.stringify({error:'number_discovery_failed'})); }
    return;
  }

  // Local preview verifies real sessions and uses the same sender policy as production.
  if(urlPath==='/api/radio-poll'||urlPath.startsWith('/api/radio-rpc/')){
    require('./server/radio-local')(req,res,urlPath);return;
  }

  // API: list series folders under Data/ (auto-discovery)
  if (urlPath === '/api/series') {
    const dataDir = path.join(ROOT, 'Data');
    fs.readdir(dataDir, { withFileTypes: true }, (err, entries) => {
      if (err) { res.writeHead(500, { 'Content-Type': 'application/json' }); res.end('[]'); return; }
      const series = entries
        .filter((e) => e.isDirectory())
        .map((e) => e.name)
        .sort();
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify(series));
    });
    return;
  }

  // API: list all files (recursive) inside a series folder
  // e.g. /api/series-files?series=XGT
  if (urlPath === '/api/series-files') {
    const url = new URL(req.url, 'http://localhost');
    const series = url.searchParams.get('series');
    if (!series || /[\\/]|\.\./.test(series)) {
      res.writeHead(400, { 'Content-Type': 'application/json' }); res.end('{"error":"invalid series"}'); return;
    }
    const dir = path.join(ROOT, 'Data', series);
    const dataRoot = path.resolve(ROOT, 'Data');
    const resolvedDir = path.resolve(dir);
    if (resolvedDir !== dataRoot && !resolvedDir.startsWith(dataRoot + path.sep)) {
      res.writeHead(403); res.end('Forbidden'); return;
    }
    // A series may exist only in the roster (e.g. F2 has no folder yet) — in
    // that case there are simply no files to list.
    if (!fs.existsSync(dir)) {
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end('[]');
      return;
    }
    const out = [];
    (function walk(d) {
      let entries = [];
      try { entries = fs.readdirSync(d, { withFileTypes: true }); } catch (e) { return; }
      entries.forEach((e) => {
        const full = path.join(d, e.name);
        if (e.isDirectory()) walk(full);
        else if (e.isFile()) out.push(path.relative(dir, full).split(path.sep).join('/'));
      });
    })(dir);
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify(out.sort()));
    return;
  }

  // API: list all available logo images under logos/ (auto-populates the admin
  // team-logo picker). Returns relative paths, e.g. ["teams/Haas.png",
  // "mini/Redbull.png", "f1.png"]. Static hosts fall back to logos/logos-manifest.json.
  if (urlPath === '/api/team-logos') {
    const logosDir = path.join(ROOT, 'logos');
    const IMG_EXT = ['.png', '.webp', '.svg', '.jpg', '.jpeg', '.gif'];
    const out = [];
    (function walk(d, rel) {
      if (!fs.existsSync(d)) return;
      let entries = [];
      try { entries = fs.readdirSync(d, { withFileTypes: true }); } catch (e) { return; }
      entries.forEach((e) => {
        const full = path.join(d, e.name);
        const r = rel ? rel + '/' + e.name : e.name;
        if (e.isDirectory()) walk(full, r);
        else if (e.isFile() && IMG_EXT.indexOf(path.extname(e.name).toLowerCase()) !== -1) out.push(r.split(path.sep).join('/'));
      });
    })(logosDir, '');
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify(out.sort()));
    return;
  }

  // Reject backslashes, parent traversal, and null bytes before touching the disk.
  if (/[\\]|\.\.|\0|%00/i.test(urlPath)) {
    res.writeHead(403); res.end('Forbidden'); return;
  }

  let filePath = path.normalize(path.join(ROOT, urlPath));

  // Prevent path traversal outside ROOT (ROOT itself or a child path only).
  if (filePath !== ROOT && !filePath.startsWith(ROOT + path.sep)) {
    res.writeHead(403); res.end('Forbidden'); return;
  }

  fs.stat(filePath, (err, stat) => {
    if (err || !stat.isFile()) {
      // Not found — try index.html fallback for clean paths
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      res.end('404 Not Found: ' + urlPath);
      return;
    }
    fs.readFile(filePath, (err2, data) => {
      if (err2) { res.writeHead(500); res.end('Server error'); return; }
      res.writeHead(200, { 'Content-Type': contentType(filePath) });
      res.end(data);
    });
  });
});

// Graceful handling if the port is already in use (e.g. F5 launched twice,
// or a dev server is already running). Exit 0 so the preLaunchTask passes
// and the browser simply connects to the existing server.
server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.log('Port ' + PORT + ' already in use — using existing server on http://localhost:' + PORT);
    process.exit(0);
  }
  throw err;
});

server.listen(PORT, () => {
  console.log('BeTheGrid server running at http://localhost:' + PORT);
});
