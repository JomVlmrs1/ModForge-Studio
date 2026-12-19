import { config } from 'hatchable';

export const access = 'public';
export const methods = ['GET', 'POST', 'OPTIONS'];
const WORKER = 'https://modforge-studio-production.up.railway.app';
const ALLOWED = new Set(['https://jomvlmrs1.github.io', 'https://modstudio-for.hatchable.site']);

export default async function (req, res) {
  const origin = req.headers.origin || '';
  if (origin && !ALLOWED.has(origin)) return res.status(403).json({ error: 'Origin is not allowed.' });
  if (origin) { res.setHeader('Access-Control-Allow-Origin', origin); res.setHeader('Vary', 'Origin'); }
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'OPTIONS') return res.status(204).send('');

  let token;
  try { token = await config.get('MODFORGE_BUILD_TOKEN'); }
  catch (error) { return res.status(503).json({ error: 'Build service setup is incomplete. Configure MODFORGE_BUILD_TOKEN in this project Setup page.' }); }
  if (!token) return res.status(503).json({ error: 'Build service setup is incomplete. Configure MODFORGE_BUILD_TOKEN in this project Setup page.' });
  const headers = { 'Content-Type': 'application/json', 'x-modforge-token': String(token) };
  try {
    if (req.method === 'POST') {
      const body = req.body || {};
      if (!Array.isArray(body.files) || !body.files.length) return res.status(400).json({ error: 'Generate the Java project before building.' });
      const upstream = await fetch(WORKER + '/build', { method: 'POST', headers, body: JSON.stringify(body), timeout_ms: 20000 });
      const data = await upstream.json().catch(() => ({}));
      return res.status(upstream.status).json(data);
    }
    const jobId = String(req.query.jobId || '').trim();
    if (!/^[0-9a-f-]{30,40}$/i.test(jobId)) return res.status(400).json({ error: 'A valid build job ID is required.' });
    if (req.query.download === '1') {
      const upstream = await fetch(WORKER + '/build/' + encodeURIComponent(jobId) + '/download', { headers: { 'x-modforge-token': String(token) }, timeout_ms: 30000 });
      if (!upstream.ok) {
        const data = await upstream.json().catch(() => ({}));
        return res.status(upstream.status).json(data);
      }
      const bytes = new Uint8Array(await upstream.arrayBuffer());
      res.setHeader('Content-Type', 'application/java-archive');
      res.setHeader('Content-Disposition', upstream.headers.get('content-disposition') || 'attachment; filename="mod.jar"');
      return res.send(bytes);
    }
    const upstream = await fetch(WORKER + '/build/' + encodeURIComponent(jobId), { headers: { 'x-modforge-token': String(token) }, timeout_ms: 15000 });
    const data = await upstream.json().catch(() => ({}));
    return res.status(upstream.status).json(data);
  } catch (error) {
    console.error('Build worker proxy failed', String(error && error.message || error).slice(0, 300));
    return res.status(502).json({ error: 'The Java build worker is temporarily unavailable. Please retry shortly.' });
  }
}
