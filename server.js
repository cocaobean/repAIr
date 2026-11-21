const http = require('http');
const fs = require('fs');
const path = require('path');
const diagnose = require('./api/diagnose.js');

const root = __dirname;
const storePath = path.join(root, 'shared-items.json');
const contentTypes = { '.html':'text/html; charset=utf-8', '.css':'text/css; charset=utf-8', '.js':'text/javascript; charset=utf-8', '.json':'application/json; charset=utf-8', '.svg':'image/svg+xml', '.png':'image/png', '.jpg':'image/jpeg', '.jpeg':'image/jpeg' };

function readItems() {
  try { return JSON.parse(fs.readFileSync(storePath, 'utf8')); } catch { return []; }
}

function writeItems(items) {
  fs.writeFileSync(storePath, JSON.stringify(items, null, 2));
}

let sharedItems = readItems();

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, { 'Content-Type':'application/json; charset=utf-8', 'Cache-Control':'no-store' });
  res.end(body);
}

function serveStatic(req, res, requestUrl) {
  const requested = requestUrl.pathname === '/' ? 'index.html' : decodeURIComponent(requestUrl.pathname).replace(/^\/+/, '');
  const filePath = path.resolve(root, requested);
  if (!filePath.startsWith(root + path.sep) || requested.split(/[\\/]/).some(part => part.startsWith('.')) || /^(api|lib|tests)[\\/]/.test(requested)) return sendJson(res, 403, { error:'Forbidden' });
  fs.readFile(filePath, (error, data) => {
    if (error) { res.writeHead(404, { 'Content-Type':'text/plain; charset=utf-8' }); res.end('Not found'); return; }
    res.writeHead(200, { 'Content-Type':contentTypes[path.extname(filePath)] || 'application/octet-stream' });
    res.end(data);
  });
}

const server = http.createServer((req, res) => {
  const requestUrl = new URL(req.url, 'http://127.0.0.1');
  if (requestUrl.pathname === '/api/diagnose') return diagnose(req,res);
  if (requestUrl.pathname === '/api/items' && req.method === 'GET') return sendJson(res, 200, sharedItems);
  if (requestUrl.pathname === '/api/items' && req.method === 'POST') {
    let body = '';
    req.on('data', chunk => { body += chunk; if (body.length > 100000) req.destroy(); });
    req.on('end', () => {
      try {
        const input = JSON.parse(body);
        const item = String(input.item || '').trim();
        if (!item) return sendJson(res, 400, { error:'Item name is required' });
        const record = { id:Date.now(), category:String(input.category || 'Other'), item, model:String(input.model || ''), note:String(input.note || '').trim() };
        sharedItems.push(record);
        try { writeItems(sharedItems); } catch { /* The running server still shares the in-memory store. */ }
        sendJson(res, 201, record);
      } catch { sendJson(res, 400, { error:'Invalid item data' }); }
    });
    return;
  }
  serveStatic(req, res, requestUrl);
});

server.listen(4173, '127.0.0.1', () => console.log('repAIr shared server running at http://127.0.0.1:4173'));
