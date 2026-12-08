const previous = require('./v150front');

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
  const q151 = (s) => document.querySelector(s);
  function openMeal151() {
    const add = q151('.nav button[data-tab="add"]');
    if (add) add.click();
    setTimeout(() => q151('#takeMeal')?.click(), 80);
  }
  function bindMeal151() {
    const meal = q151('#dashMeal');
    if (meal && !meal.dataset.bound151) {
      meal.dataset.bound151 = '1';
      meal.onclick = openMeal151;
    }
  }
  function apply151() {
    bindMeal151();
    const status = q151('#updateStatus');
    if (status && !/Installing update/.test(status.textContent || '')) status.textContent = 'Current: v1.5.1';
  }
  async function check151() {
    try {
      const v = await api('/api/app-version?ts=' + Date.now());
      const reg = await navigator.serviceWorker?.getRegistration();
      if (reg) await reg.update();
      const status = q151('#updateStatus');
      if (status) status.textContent = 'Server: v' + v.version + ' · current: v1.5.1' + (reg?.waiting ? ' · update ready' : v.version !== '1.5.1' ? ' · update available' : ' · up to date');
    } catch (e) { flash(e.message); }
  }
  async function update151() {
    try {
      const reg = await navigator.serviceWorker?.getRegistration();
      if (!reg) return location.reload();
      await reg.update();
      const status = q151('#updateStatus');
      if (reg.waiting) {
        reg.waiting.postMessage({ type: 'SKIP_WAITING' });
        if (status) status.textContent = 'Installing update…';
      } else if (reg.installing) {
        if (status) status.textContent = 'Installing update…';
      } else {
        if (status) status.textContent = 'v1.5.1 is current';
        setTimeout(() => location.reload(), 250);
      }
    } catch (e) { flash(e.message); }
  }
  function bind151() {
    apply151();
    const c = q151('#checkUpdate');
    const u = q151('#updateNow');
    if (c) c.onclick = check151;
    if (u) u.onclick = update151;
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bind151);
  else bind151();
  setTimeout(bind151, 1300);
  setTimeout(bind151, 2200);
})();`;

async function send(base, req, res, path) {
  const result = await capture(base, req, path);

  if (path === '/' && result.status === 200) {
    let body = result.body;
    body = body.replace(
      '<meta name="apple-mobile-web-app-title="Personal Health">',
      '<meta name="apple-mobile-web-app-title" content="Personal Health">'
    );
    body = body.replace(
      '<button id="dashLabel" class="btn alt">Scan nutrition label</button></div>',
      '<button id="dashLabel" class="btn alt">Scan nutrition label</button><button id="dashMeal" class="btn alt">Scan meal / plate</button></div>'
    );
    body = body.replace(
      '</head>',
      '<style id="kb-v151-dashboard">#today .kb-quick{grid-template-columns:repeat(3,minmax(0,1fr))}#today .kb-quick .btn{white-space:normal;line-height:1.15;min-height:52px}@media(max-width:360px){#today .kb-quick{gap:6px}#today .kb-quick .btn{font-size:11px;padding:8px 4px}}</style></head>'
    );
    return relay(res, result, body, 'text/html; charset=utf-8');
  }

  if (path === '/app.js' && result.status === 200) {
    return relay(res, result, result.body + APP_PATCH, 'application/javascript; charset=utf-8');
  }

  if (path === '/sw.js' && result.status === 200) {
    const body = result.body.replace(/hn-shell-v1\.5\.0/g, 'hn-shell-v1.5.1');
    return relay(res, result, body, 'application/javascript; charset=utf-8');
  }

  return relay(res, result, result.body);
}

module.exports = { send };
