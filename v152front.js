const previous = require('./v151front');

function capture(base, req, path) {
  return new Promise(async (resolve) => {
    const headers = {};
    const chunks = [];
    let done = false;
    let response;
    const finish = () => {
      if (done) return;
      done = true;
      resolve({ status: response.statusCode || 200, headers, body: Buffer.concat(chunks).toString('utf8') });
    };
    response = {
      statusCode: 200,
      headersSent: false,
      setHeader(key, value) { headers[String(key).toLowerCase()] = value; },
      getHeader(key) { return headers[String(key).toLowerCase()]; },
      removeHeader(key) { delete headers[String(key).toLowerCase()]; },
      writeHead(statusCode, extraHeaders) {
        this.statusCode = statusCode;
        if (extraHeaders) for (const [key, value] of Object.entries(extraHeaders)) this.setHeader(key, value);
        this.headersSent = true;
      },
      write(chunk) {
        if (chunk != null) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
        return true;
      },
      end(chunk = '') {
        if (chunk != null) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
        this.headersSent = true;
        finish();
      }
    };
    try {
      await previous.send(base, req, response, path);
      if (!done) finish();
    } catch {
      resolve({ status: 500, headers: {}, body: 'Internal error' });
    }
  });
}

function relay(res, result, body, type) {
  res.statusCode = result.status;
  for (const [key, value] of Object.entries(result.headers || {})) {
    if (key === 'content-length' || key === 'content-encoding') continue;
    try { res.setHeader(key, value); } catch {}
  }
  if (type) res.setHeader('content-type', type);
  res.end(body);
}

const ADMIN_HTML='';

const APP_PATCH = String.raw`
;(() => {
  const q152 = (s) => document.querySelector(s);
  function placeAdmin152() {
    const settings = q152('#settings');
    const admin = q152('#adminServices');
    if (settings && admin && settings.lastElementChild !== admin) settings.appendChild(admin);
  }
  async function check152() {
    try {
      const v = await api('/api/app-version?ts=' + Date.now());
      const reg = await navigator.serviceWorker?.getRegistration();
      if (reg) await reg.update();
      const status = q152('#updateStatus');
      if (status) status.textContent = 'Server: v' + v.version + ' · current: v1.5.2' + (reg?.waiting ? ' · update ready' : v.version !== '1.5.2' ? ' · update available' : ' · up to date');
    } catch (e) { flash(e.message); }
  }
  async function update152() {
    try {
      const reg = await navigator.serviceWorker?.getRegistration();
      if (!reg) return location.reload();
      await reg.update();
      const status = q152('#updateStatus');
      if (reg.waiting) {
        reg.waiting.postMessage({ type: 'SKIP_WAITING' });
        if (status) status.textContent = 'Installing update…';
      } else if (reg.installing) {
        if (status) status.textContent = 'Installing update…';
      } else {
        if (status) status.textContent = 'v1.5.2 is current';
        setTimeout(() => location.reload(), 250);
      }
    } catch (e) { flash(e.message); }
  }
  function bind152() {
    placeAdmin152();
    const status = q152('#updateStatus');
    if (status && !/Installing update/.test(status.textContent || '')) status.textContent = 'Current: v1.5.2';
    const c = q152('#checkUpdate');
    const u = q152('#updateNow');
    if (c) c.onclick = check152;
    if (u) u.onclick = update152;
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bind152);
  else bind152();
  setTimeout(bind152, 1500);
  setTimeout(bind152, 2700);
})();`;

async function send(base, req, res, path) {
  const result = await capture(base, req, path);

  if (path === '/' && result.status === 200) {
    let body = result.body;
    body = body.replace(
      '</head>',
      '<style id="kb-v152-admin">.kb-admin-grid{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:12px}.kb-admin-link{display:flex;align-items:center;justify-content:center;text-decoration:none;width:100%}@media(max-width:360px){.kb-admin-grid{grid-template-columns:1fr}}</style></head>'
    );
    body = body.replace('</section></main>', (process.env.HN_INSTALL_MODE==='independent-per-user'?'':ADMIN_HTML) + '</section></main>');
    return relay(res, result, body, 'text/html; charset=utf-8');
  }

  if (path === '/app.js' && result.status === 200) {
    return relay(res, result, result.body + APP_PATCH, 'application/javascript; charset=utf-8');
  }

  if (path === '/sw.js' && result.status === 200) {
    const body = result.body.replace(/hn-shell-v1\.5\.1/g, 'hn-shell-v1.5.2');
    return relay(res, result, body, 'application/javascript; charset=utf-8');
  }

  return relay(res, result, result.body);
}

module.exports = { send };
