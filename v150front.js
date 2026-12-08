const previous = require('./v149front');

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

const APP_PATCH = String.raw`
;(() => {
  const q150 = (s) => document.querySelector(s);
  function apply150() {
    const status = q150('#updateStatus');
    if (status && !/Installing update/.test(status.textContent || '')) status.textContent = 'Current: v1.5.0';
  }
  async function check150() {
    try {
      const v = await api('/api/app-version?ts=' + Date.now());
      const reg = await navigator.serviceWorker?.getRegistration();
      if (reg) await reg.update();
      const status = q150('#updateStatus');
      if (status) status.textContent = 'Server: v' + v.version + ' · current: v1.5.0' + (reg?.waiting ? ' · update ready' : v.version !== '1.5.0' ? ' · update available' : ' · up to date');
    } catch (e) { flash(e.message); }
  }
  async function update150() {
    try {
      const reg = await navigator.serviceWorker?.getRegistration();
      if (!reg) return location.reload();
      await reg.update();
      const status = q150('#updateStatus');
      if (reg.waiting) {
        reg.waiting.postMessage({ type: 'SKIP_WAITING' });
        if (status) status.textContent = 'Installing update…';
      } else if (reg.installing) {
        if (status) status.textContent = 'Installing update…';
      } else {
        if (status) status.textContent = 'v1.5.0 is current';
        setTimeout(() => location.reload(), 250);
      }
    } catch (e) { flash(e.message); }
  }
  function bind150() {
    apply150();
    const c = q150('#checkUpdate');
    const u = q150('#updateNow');
    if (c) c.onclick = check150;
    if (u) u.onclick = update150;
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bind150);
  else bind150();
  setTimeout(bind150, 900);
})();`;

async function send(base, req, res, path) {
  const result = await capture(base, req, path);

  if (path === '/' && result.status === 200) {
    let body = result.body;
    body = body.replace(
      'Barcode and nutrition-label scanning remain available. Meal-photo scanning is being redesigned and is not included in this release.',
      'Barcode and nutrition-label scanning remain available. Meal photos are sent for AI analysis, are not stored, and must be reviewed before saving.'
    );
    body = body.replace('</head>', '<style id="kb-v150-meal">#takeMeal{display:block!important}</style></head>');
    return relay(res, result, body, 'text/html; charset=utf-8');
  }

  if (path === '/app.js' && result.status === 200) {
    return relay(res, result, result.body + APP_PATCH, 'application/javascript; charset=utf-8');
  }

  if (path === '/sw.js' && result.status === 200) {
    const body = result.body.replace(/hn-shell-v1\.4\.9/g, 'hn-shell-v1.5.0');
    return relay(res, result, body, 'application/javascript; charset=utf-8');
  }

  return relay(res, result, result.body);
}

module.exports = { send };
