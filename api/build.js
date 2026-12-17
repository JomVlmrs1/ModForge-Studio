import { config } from 'hatchable';

export const access = 'public';
export const methods = ['GET', 'POST', 'OPTIONS'];

const ALLOWED_ORIGINS = new Set(['https://jomvlmrs1.github.io']);
const WORKER = 'https://modforge-studio-production.up.railway.app';

async function workerRequest(path, options = {}) {
  const token = await config.get('MODFORGE_BUILD_TOKEN');
  if (!token) throw new Error('The secure build service is not configured yet. Complete MODFORGE_BUILD_TOKEN in Hatchable Setup.');
  return fetch(WORKER + path, {
    ...options,
    timeout_ms: 50000,
    headers: { ...(options.headers || {}), 'x-modforge-token': token }
  });
}

export default async function (req, res) {
  const origin = req.headers.origin;
  if (origin && ALLOWED_ORIGINS.has(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  }
  if (req.method === 'OPTIONS') return res.status(204).send('');
  try {
    if (req.method === 'POST') {
      const body = req.body || {};
      if (!Array.isArray(body.files) || !body.files.length || body.files.length > 80) {
        return res.status(400).json({ error: 'The project must contain 1–80 source files.' });
      }
      const response = await workerRequest('/build', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      });
      const payload = await response.json().catch(() => ({}));
      return res.status(response.status).json(payload);
    }

    if (req.query.health === '1') {
      const response = await workerRequest('/health');
      const data = await response.json().catch(() => ({}));
      return res.status(response.status).json(data);
    }

    const id = String(req.query.jobId || '');
    if (!/^[0-9a-f-]{36}$/i.test(id)) return res.status(400).json({ error: 'A valid build job ID is required.' });

    if (req.query.download === '1') {
      const response = await workerRequest('/build/' + id + '/download');
      if (!response.ok) {
        const payload = await response.json().catch(() => ({}));
        return res.status(response.status).json(payload);
      }
      res.setHeader('Content-Type', 'application/java-archive');
      res.setHeader('Content-Disposition', response.headers.get('Content-Disposition') || 'attachment; filename="modforge.jar"');
      res.setHeader('Cache-Control', 'no-store');
      const bytes = Buffer.from(await response.arrayBuffer());
      return res.status(200).send(bytes);
    }

    const response = await workerRequest('/build/' + id);
    const payload = await response.json().catch(() => ({}));
    return res.status(response.status).json(payload);
  } catch (error) {
    console.error('ModForge build proxy error', String(error && error.message || error));
    return res.status(503).json({ error: 'The secure build service is unavailable or its secret has not been configured in Hatchable Setup.' });
  }
}
