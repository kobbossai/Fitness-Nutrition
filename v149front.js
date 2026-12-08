const previous = require('./v148fix');

function capture(base, req, path) {
  return new Promise(async (resolve) => {
    const headers = {};
    const chunks = [];
    let done = false;
    let response;

    const finish = () => {
      if (done) return;
      done = true;
      resolve({
        status: response.statusCode || 200,
        headers,
        body: Buffer.concat(chunks).toString('utf8')
      });
    };

    response = {
      statusCode: 200,
      headersSent: false,
      setHeader(key, value) {
        headers[String(key).toLowerCase()] = value;
      },
      getHeader(key) {
        return headers[String(key).toLowerCase()];
      },
      removeHeader(key) {
        delete headers[String(key).toLowerCase()];
      },
      writeHead(statusCode, extraHeaders) {
        this.statusCode = statusCode;
        if (extraHeaders) {
          for (const [key, value] of Object.entries(extraHeaders)) {
            this.setHeader(key, value);
          }
        }
        this.headersSent = true;
      },
      write(chunk) {
        if (chunk != null) {
          chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
        }
        return true;
      },
      end(chunk = '') {
        if (chunk != null) {
          chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
        }
        this.headersSent = true;
        finish();
      }
    };

    try {
      await previous.send(base, req, response, path);
      if (!done) finish();
    } catch (error) {
      resolve({ status: 500, headers: {}, body: 'Internal error' });
    }
  });
}

function relay(res, result, body, type) {
  res.statusCode = result.status;
  for (const [key, value] of Object.entries(result.headers || {})) {
    if (key === 'content-length' || key === 'content-encoding') continue;
    try {
      res.setHeader(key, value);
    } catch {}
  }
  if (type) res.setHeader('content-type', type);
  res.end(body);
}

const PATCH = String.raw`
;(() => {
  const q149 = (selector) => document.querySelector(selector);

  function style149() {
    if (q149('#kb-v149-style')) return;
    const style = document.createElement('style');
    style.id = 'kb-v149-style';
    style.textContent = '#settings .kb-meta149{padding:8px 12px!important;margin-top:8px!important}' +
      '#settings .kb-meta149>summary{padding:0!important;min-height:34px!important;font-size:13px!important;line-height:34px!important}' +
      '#settings .kb-meta149 .accordion-body{padding:7px 0 0!important}' +
      '#settings .kb-meta149 p,#settings .kb-meta149 .sub{margin:3px 0!important;font-size:12px!important;line-height:1.35!important}' +
      '#settings .kb-meta149 h2{font-size:13px!important;margin:0 0 5px!important}';
    document.head.appendChild(style);
  }

  function moveMeta149() {
    const root = q149('#settings');
    const anchor = q149('#sGoal') || q149('#sTz');
    if (!root || !anchor) return false;
    const card = anchor.closest('details.card,.card');
    if (!card || !root.contains(card)) return false;
    card.classList.add('kb-meta149');
    if (card.tagName === 'DETAILS') card.open = false;
    root.appendChild(card);
    return true;
  }

  async function checkUpdate149() {
    try {
      const version = await api('/api/app-version?ts=' + Date.now());
      const registration = await navigator.serviceWorker?.getRegistration();
      if (registration) await registration.update();
      const status = q149('#updateStatus');
      if (status) {
        status.textContent = 'Server: v' + version.version + ' · current: v1.4.9' +
          (registration?.waiting ? ' · update ready' : version.version !== '1.4.9' ? ' · update available' : ' · up to date');
      }
    } catch (error) {
      flash(error.message);
    }
  }

  async function updateNow149() {
    try {
      const registration = await navigator.serviceWorker?.getRegistration();
      if (!registration) return location.reload();
      await registration.update();
      const status = q149('#updateStatus');
      if (registration.waiting) {
        registration.waiting.postMessage({ type: 'SKIP_WAITING' });
        if (status) status.textContent = 'Installing update…';
        return;
      }
      if (registration.installing) {
        if (status) status.textContent = 'Installing update…';
        return;
      }
      if (status) status.textContent = 'v1.4.9 is current';
      setTimeout(() => location.reload(), 250);
    } catch (error) {
      flash(error.message);
    }
  }

  const priorSettings149 = loadSettings;
  loadSettings = async () => {
    await priorSettings149();
    style149();
    moveMeta149();
  };

  function boot149() {
    style149();
    moveMeta149();
    const status = q149('#updateStatus');
    if (status) status.textContent = 'Current: v1.4.9';
    const check = q149('#checkUpdate');
    const update = q149('#updateNow');
    if (check) check.onclick = checkUpdate149;
    if (update) update.onclick = updateNow149;
    setTimeout(moveMeta149, 500);
  }

  window.moveSettingsMeta149 = moveMeta149;
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot149);
  } else {
    boot149();
  }
  setTimeout(boot149, 700);
})();`;

async function send(base, req, res, path) {
  const result = await capture(base, req, path);

  if (path === '/sw.js' && result.status === 200) {
    const body = result.body.replace(/hn-shell-v1\.4\.8/g, 'hn-shell-v1.4.9');
    return relay(res, result, body, 'application/javascript; charset=utf-8');
  }

  if (path === '/app.js' && result.status === 200) {
    return relay(res, result, result.body + PATCH, 'application/javascript; charset=utf-8');
  }

  return relay(res, result, result.body);
}

module.exports = { send };
