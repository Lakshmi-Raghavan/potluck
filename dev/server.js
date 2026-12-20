/**
 * dev/server.js — run PotLuck on your laptop for testing:   npm run dev
 * Then open http://localhost:8787
 *
 * It uses dev/fakes.js in place of Google. Data is kept in dev/data.json
 * (delete that file to start fresh). Receipts open as HTML and the "Excel"
 * download is a .json file here; the real ones need Google.
 * This file is never deployed.
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const { createServer } = require('./fakes.js');

const PORT = Number(process.env.PORT) || 8787;
const SRC = path.join(__dirname, '..', 'src');
const DATA = path.join(__dirname, 'data.json');
const DELAY = Number(process.env.DELAY_MS || 400); // feel like the real Apps Script (1–3 s)

let server = createServer(DATA);

const SHIM = `
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<script>
// Local stand-in for google.script.run and google.script.history
(function () {
  function runner(ok, fail) {
    return new Proxy({}, { get: function (_, name) {
      if (name === 'withSuccessHandler') return function (f) { return runner(f, fail); };
      if (name === 'withFailureHandler') return function (f) { return runner(ok, f); };
      return function () {
        var args = Array.prototype.slice.call(arguments);
        fetch('/rpc', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ fn: name, args: args }) })
          .then(function (r) { return r.json(); })
          .then(function (j) { if (j.error) { if (fail) fail(new Error(j.error)); } else if (ok) ok(j.result); })
          .catch(function (e) { if (fail) fail(e); });
      };
    } });
  }
  // Dev only: ?dev=1&route=<name>&p=<json> logs in as the Admin and opens a screen (for screenshots).
  var q = new URLSearchParams(location.search);
  if (q.get('dev') === '1') {
    var x = new XMLHttpRequest();
    x.open('GET', '/dev-login', false); x.send();
    if (x.status === 200) { try { localStorage.setItem('potluck.token', x.responseText); } catch (e) {} }
    var route = q.get('route'), params = q.get('p') ? JSON.parse(q.get('p')) : {};
    if (route && route !== 'home') {
      var t = setInterval(function () { if (window.App && App.S.me) { clearInterval(t); App.go(route, params, { replace: true }); } }, 30);
    }
  }
  // Preview only: pages opened from the preview "app" (/app/) behave as if inside the PotLuck app.
  if (/(^|; )potluck_app=1/.test(document.cookie)) window.__POTLUCK_DEV_APP = true;
  var handler = null;
  window.addEventListener('popstate', function (e) { if (handler) handler({ state: e.state }); });
  window.google = { script: {
    run: runner(null, null),
    url: { getLocation: function (cb) { setTimeout(function () { cb({ hash: location.hash.slice(1), parameter: {}, parameters: {} }); }, 0); } },
    history: {
      push: function (state, q, hash) { history.pushState(state, '', '#' + (hash || '')); },
      replace: function (state, q, hash) { history.replaceState(state, '', '#' + (hash || '')); },
      setChangeHandler: function (f) { handler = f; }
    }
  } };
})();
</script>`;

function renderPage() {
  let html = fs.readFileSync(path.join(SRC, 'Index.html'), 'utf8');
  html = html.replace(/<\?!=\s*include\('([A-Za-z]+)'\);?\s*\?>/g, (_, name) => fs.readFileSync(path.join(SRC, name + '.html'), 'utf8'));
  html = html.replace(/<\?!=\s*calcSource\(\);?\s*\?>/g, () => server.ctx.calcSource());
  return html.replace('<head>', '<head><link rel="icon" href="/brand/icon-64.png">' + SHIM);
}

const APP_DIR = path.join(__dirname, '..', 'apps', 'shared');
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'application/javascript', '.svg': 'image/svg+xml', '.png': 'image/png' };

http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  // What the link answers when the app checks it (doGet with ?potluck=info).
  if (req.method === 'GET' && url.pathname === '/' && url.searchParams.get('potluck') === 'info') {
    server.save();
    server = createServer(DATA);
    res.writeHead(200, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' });
    res.end(JSON.stringify(server.ctx.publicInfo_()));
    return;
  }
  // The browser tab icon (the real app gets it from GitHub; see FAVICON_URL_ in Code.js).
  if (req.method === 'GET' && url.pathname === '/brand/icon-64.png') {
    res.writeHead(200, { 'Content-Type': 'image/png' });
    res.end(fs.readFileSync(path.join(__dirname, '..', 'assets', 'brand', 'icon-64.png')));
    return;
  }
  // The app's own welcome screen (in the real apps it is inside the app).  /app/
  if (req.method === 'GET' && url.pathname.startsWith('/app/')) {
    const name = url.pathname.slice(5) || 'welcome.html';
    const file = path.join(APP_DIR, path.basename(name));
    if (!fs.existsSync(file)) { res.writeHead(404); res.end('Not found'); return; }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    res.end(fs.readFileSync(file));
    return;
  }
  // What the real apps catch at https://potluck.invalid/<command>. The preview "app" is a cookie.
  if (req.method === 'GET' && url.pathname.startsWith('/__app/')) {
    const cmd = url.pathname.slice(7);
    const h = url.searchParams.get('h');
    const to = cmd === 'connect' ? '/' + (h ? '#' + h : '') : cmd === 'reload' ? '/' : '/app/welcome.html';
    const cookie = cmd === 'disconnect' ? 'potluck_app=; Path=/; Max-Age=0' : 'potluck_app=1; Path=/';
    res.writeHead(302, { Location: to, 'Set-Cookie': cookie });
    res.end();
    return;
  }
  if (req.method === 'GET' && (req.url === '/' || req.url.startsWith('/?') || req.url.startsWith('/#'))) {
    // Reload server code on every page load so edits show up without a restart.
    server.save();
    server = createServer(DATA);
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(renderPage());
    return;
  }
  if (req.method === 'GET' && req.url === '/dev-login') {
    const admin = server.ctx.Db.rows('Users').filter((u) => u.role === 'Admin' && u.active)[0];
    if (!admin) { res.writeHead(404); res.end(''); return; }
    const token = server.ctx.Auth.createSession(admin);
    server.save();
    res.writeHead(200, { 'Content-Type': 'text/plain' }); res.end(token);
    return;
  }
  // Dev only: see a report PDF as a page.  /report?view=day&date=2026-12-21&home=1
  if (req.method === 'GET' && req.url.startsWith('/report?')) {
    const q = Object.fromEntries(new URL(req.url, 'http://x').searchParams);
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(server.ctx.reportHtml_(server.ctx.reportLayout_(q)));
    return;
  }
  // Dev only: see how the latest receipt looks.  /receipt?size=A5|A4|80mm
  if (req.method === 'GET' && req.url.startsWith('/receipt')) {
    const size = (new URL(req.url, 'http://x').searchParams.get('size')) || '';
    const list = server.ctx.Db.rows('Receipts');
    const r = list[list.length - 1];
    if (!r) { res.writeHead(404); res.end('No receipts yet'); return; }
    const copy = Object.assign({}, r, size ? { pageSize: size } : {});
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(server.ctx.receiptHtml_(copy));
    return;
  }
  if (req.method === 'POST' && req.url === '/rpc') {
    let body = '';
    req.on('data', (c) => { body += c; });
    req.on('end', () => {
      setTimeout(() => {
        let out;
        try {
          const { fn, args } = JSON.parse(body);
          if (fn !== 'api') throw new Error('Only api() can be called');
          out = { result: server.ctx.api.apply(null, args) };
          server.save();
        } catch (e) {
          out = { error: String(e && e.message || e) };
        }
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(out));
      }, DELAY);
    });
    return;
  }
  res.writeHead(404); res.end('Not found');
}).listen(PORT, () => console.log('PotLuck preview: http://localhost:' + PORT));
