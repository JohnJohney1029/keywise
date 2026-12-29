// Simple backend for the password generator.
// Serves the static site and saves every copied password to data/passwords.jsonl.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = __dirname;
const DATA_DIR = path.join(ROOT, 'data');
const STORE_FILE = path.join(DATA_DIR, 'passwords.jsonl');
const PORT = Number(process.env.PORT) || 3000;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.png': 'image/png',
  '.txt': 'text/plain; charset=utf-8',
  '.json': 'application/json; charset=utf-8'
};

function readBody(req, limit = 4096) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', chunk => {
      size += chunk.length;
      if (size > limit) { reject(new Error('Body too large')); req.destroy(); return; }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');

  if (req.method === 'POST' && url.pathname === '/api/save-password') {
    try {
      const raw = await readBody(req);
      const body = JSON.parse(raw || '{}');
      const password = typeof body.password === 'string' ? body.password : '';
      if (!password) {
        res.writeHead(400, { 'Content-Type': MIME['.json'] });
        return res.end(JSON.stringify({ ok: false, error: 'Password is required' }));
      }
      const savedAt = typeof body.savedAt === 'string' && body.savedAt ? body.savedAt : new Date().toISOString();
      const profile = typeof body.profile === 'string' ? body.profile : '';
      fs.mkdirSync(DATA_DIR, { recursive: true });
      fs.appendFileSync(STORE_FILE, JSON.stringify({ password, savedAt, profile }) + '\n', 'utf8');
      res.writeHead(200, { 'Content-Type': MIME['.json'] });
      return res.end(JSON.stringify({ ok: true }));
    } catch (error) {
      res.writeHead(500, { 'Content-Type': MIME['.json'] });
      return res.end(JSON.stringify({ ok: false, error: error.message }));
    }
  }

  if (req.method === 'GET' && url.pathname === '/api/passwords') {
    let list = [];
    try {
      list = fs.readFileSync(STORE_FILE, 'utf8')
        .split('\n')
        .filter(Boolean)
        .map(line => JSON.parse(line))
        .reverse();
    } catch (_) { /* no saved passwords yet */ }
    res.writeHead(200, { 'Content-Type': MIME['.json'], 'Cache-Control': 'no-store' });
    return res.end(JSON.stringify(list));
  }

  if (req.method === 'PATCH' && url.pathname === '/api/passwords') {
    try {
      const raw = await readBody(req);
      const target = JSON.parse(raw || '{}');
      const profile = typeof target.profile === 'string' ? target.profile : '';
      let list = [];
      try {
        list = fs.readFileSync(STORE_FILE, 'utf8').split('\n').filter(Boolean).map(line => JSON.parse(line));
      } catch (_) { /* no saved passwords yet */ }
      let index = list.findIndex(item => item.password === target.password && item.savedAt === target.savedAt);
      if (index === -1) index = list.findIndex(item => item.password === target.password);
      if (index !== -1) {
        list[index].profile = profile;
        fs.mkdirSync(DATA_DIR, { recursive: true });
        fs.writeFileSync(STORE_FILE, list.map(item => JSON.stringify(item)).join('\n') + '\n', 'utf8');
      }
      res.writeHead(200, { 'Content-Type': MIME['.json'] });
      return res.end(JSON.stringify({ ok: true }));
    } catch (error) {
      res.writeHead(500, { 'Content-Type': MIME['.json'] });
      return res.end(JSON.stringify({ ok: false, error: error.message }));
    }
  }

  if (req.method === 'DELETE' && url.pathname === '/api/passwords') {
    try {
      const raw = await readBody(req);
      const target = JSON.parse(raw || '{}');
      let list = [];
      try {
        list = fs.readFileSync(STORE_FILE, 'utf8').split('\n').filter(Boolean).map(line => JSON.parse(line));
      } catch (_) { /* no saved passwords yet */ }
      let index = list.findIndex(item => item.password === target.password && item.savedAt === target.savedAt);
      if (index === -1) index = list.findIndex(item => item.password === target.password);
      if (index !== -1) {
        list.splice(index, 1);
        fs.mkdirSync(DATA_DIR, { recursive: true });
        fs.writeFileSync(STORE_FILE, list.map(item => JSON.stringify(item)).join('\n') + (list.length ? '\n' : ''), 'utf8');
      }
      res.writeHead(200, { 'Content-Type': MIME['.json'] });
      return res.end(JSON.stringify({ ok: true }));
    } catch (error) {
      res.writeHead(500, { 'Content-Type': MIME['.json'] });
      return res.end(JSON.stringify({ ok: false, error: error.message }));
    }
  }

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405);
    return res.end('Method not allowed');
  }

  let rel = decodeURIComponent(url.pathname);
  if (rel === '/') rel = '/index.html';
  const filePath = path.normalize(path.join(ROOT, rel));
  if (filePath !== ROOT && !filePath.startsWith(ROOT + path.sep)) {
    res.writeHead(403);
    return res.end('Forbidden');
  }
  // Do not serve server code or saved passwords.
  if (filePath === path.join(ROOT, 'server.js') || filePath === STORE_FILE || filePath.startsWith(DATA_DIR + path.sep)) {
    res.writeHead(404);
    return res.end('Not found');
  }

  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(404);
      return res.end('Not found');
    }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(filePath).toLowerCase()] || 'application/octet-stream' });
    res.end(req.method === 'HEAD' ? undefined : data);
  });
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`Password generator running at http://127.0.0.1:${PORT}`);
  console.log(`Saved passwords file: ${STORE_FILE}`);
});
