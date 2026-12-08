const { json, ownerOK, readBody } = require('./helpers');

const MAX_BODY = 2200000;
const MAX_IMAGE = 1800000;

function configured() {
  return Boolean(process.env.HN_MEAL_VISION_URL && process.env.HN_MEAL_VISION_SECRET);
}

async function callWorker(imageDataUrl) {
  if (!configured()) {
    const error = new Error('VISION_NOT_CONFIGURED');
    error.code = 'VISION_NOT_CONFIGURED';
    throw error;
  }

  const base = String(process.env.HN_MEAL_VISION_URL).replace(/\/+$/, '');
  const endpoint = new URL(base + '/meal');
  const loopback = ['localhost','127.0.0.1','[::1]'].includes(endpoint.hostname);
  if (endpoint.username||endpoint.password||endpoint.search||endpoint.hash||(endpoint.protocol!=='https:'&&!(loopback&&endpoint.protocol==='http:'))) throw new Error('VISION_URL_INVALID');
  const response = await fetch(endpoint, {
    method: 'POST',
    redirect: 'error',
    signal: AbortSignal.timeout(20000),
    headers: {
      authorization: 'Bearer ' + process.env.HN_MEAL_VISION_SECRET,
      'content-type': 'application/json'
    },
    body: JSON.stringify({ image_data_url: imageDataUrl })
  });

  const raw = await response.text();
  let body = null;
  try { body = JSON.parse(raw); } catch {}

  if (!response.ok || !body?.ok) {
    const error = new Error(body?.error || 'VISION_PROVIDER_FAILED');
    error.code = body?.error || 'VISION_PROVIDER_FAILED';
    error.status = response.status;
    error.providerCode = /^\d{3,6}$/.test(String(body?.provider_code || '')) ? String(body.provider_code) : null;
    error.errorClass = ['Error','TypeError','AiError','AIError','InferenceUpstreamError','RuntimeError'].includes(body?.error_class) ? body.error_class : null;
    throw error;
  }

  return body;
}

async function meal(req, res) {
  if (!await ownerOK(req)) return json(res, 401, { ok: false, error: 'UNAUTHORIZED' });

  let body;
  try {
    body = await readBody(req, MAX_BODY);
  } catch (error) {
    return json(res, error?.message === 'BODY_TOO_LARGE' ? 413 : 400, {
      ok: false,
      error: error?.message === 'BODY_TOO_LARGE' ? 'IMAGE_TOO_LARGE' : 'BAD_BODY'
    });
  }

  const image = String(body.image_data_url || '');
  if (!/^data:image\/(?:jpeg|jpg|png|webp);base64,/i.test(image) || image.length > MAX_IMAGE) {
    return json(res, 400, { ok: false, error: 'INVALID_IMAGE' });
  }

  try {
    const result = await callWorker(image);
    return json(res, 200, {
      ...result,
      evidence_status: 'ESTIMATED',
      image_stored: false,
      provider: 'cloudflare-workers-ai'
    });
  } catch (error) {
    const status = error?.status === 429 ? 429 : error?.code === 'VISION_NOT_CONFIGURED' ? 503 : 502;
    return json(res, status, {
      ok: false,
      error: error?.code || 'VISION_PROVIDER_FAILED',
      provider_status: error?.status || null,
      provider_code: error?.providerCode || null,
      error_class: error?.errorClass || null
    });
  }
}

async function handle(req, res, url) {
  if (url.pathname === '/api/vision/meal' && req.method === 'POST') {
    await meal(req, res);
    return true;
  }
  return false;
}

module.exports = { handle, meal };

