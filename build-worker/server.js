'use strict';
const express = require('express');
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { spawn } = require('child_process');

const app = express();
const PORT = Number(process.env.PORT || 8080);
const MAX_FILES = 80;
const MAX_FILE_BYTES = 2 * 1024 * 1024;
const MAX_TOTAL_BYTES = 14 * 1024 * 1024;
const BUILD_TIMEOUT_MS = 240000;
const JOB_TTL_MS = 15 * 60 * 1000;
const ALLOWED_ORIGINS = new Set([
  'https://modforge-studio-ss8e.hatchable.site',
  'https://jomvlmrs1.github.io'
]);
const jobs = new Map();
let activeBuilds = 0;

app.disable('x-powered-by');
app.use((req, res, next) => {
  const origin = req.headers.origin;
  if (origin && ALLOWED_ORIGINS.has(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, x-modforge-token');
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
});
app.use(express.json({ limit: '18mb', strict: true }));

app.get('/health', (_req, res) => res.json({
  ok: true,
  service: 'modforge-java-build-worker',
  activeBuilds,
  authenticationConfigured: Boolean(process.env.MODFORGE_BUILD_TOKEN)
}));

function authenticate(req, res, next) {
  const expected = String(process.env.MODFORGE_BUILD_TOKEN || '');
  if (!expected) return res.status(503).json({ error: 'The build worker secret is not configured. Set MODFORGE_BUILD_TOKEN in Railway.' });
  const supplied = String(req.headers['x-modforge-token'] || '');
  const a = Buffer.from(expected);
  const b = Buffer.from(supplied);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return res.status(401).json({ error: 'Build worker authentication failed.' });
  }
  next();
}

function safePath(input) {
  const value = String(input || '').replace(/\\/g, '/');
  if (!value || value.startsWith('/') || value.includes('\0')) return null;
  const parts = value.split('/');
  if (parts.some(part => !part || part === '.' || part === '..')) return null;
  if (parts[0] === '.git' || parts[0] === '.gradle') return null;
  return parts.join(path.sep);
}

function writeProjectFile(root, filePath, content) {
  const rel = safePath(filePath);
  if (!rel || typeof content !== 'string') throw new Error('Unsafe or invalid project file path: ' + String(filePath).slice(0, 120));
  const data = Buffer.from(content, 'utf8');
  if (data.length > MAX_FILE_BYTES) throw new Error('A project file exceeds the 2 MB limit.');
  const target = path.join(root, rel);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, data, { flag: 'wx' });
}

function runGradle(cwd) {
  return new Promise((resolve, reject) => {
    const child = spawn('gradle', ['build', '--no-daemon', '--stacktrace', '--max-workers=2'], {
      cwd,
      env: {
        PATH: process.env.PATH || '/usr/bin:/bin',
        JAVA_HOME: process.env.JAVA_HOME || '',
        HOME: '/tmp',
        GRADLE_USER_HOME: '/tmp/gradle-cache',
        LANG: 'C.UTF-8'
      },
      stdio: ['ignore', 'pipe', 'pipe']
    });
    let output = '';
    const collect = chunk => {
      output += chunk.toString();
      if (output.length > 100000) output = output.slice(-100000);
    };
    child.stdout.on('data', collect);
    child.stderr.on('data', collect);
    const timer = setTimeout(() => {
      child.kill('SIGKILL');
      reject(new Error('Gradle build exceeded the 4-minute time limit.\n' + output.slice(-12000)));
    }, BUILD_TIMEOUT_MS);
    child.on('error', error => {
      clearTimeout(timer);
      reject(new Error('Could not start Gradle: ' + error.message));
    });
    child.on('close', code => {
      clearTimeout(timer);
      if (code === 0) resolve(output);
      else reject(new Error('Gradle build failed (exit ' + code + ').\n' + output.slice(-16000)));
    });
  });
}

function scheduleCleanup(id) {
  const timer = setTimeout(() => cleanupJob(id), JOB_TTL_MS);
  if (typeof timer.unref === 'function') timer.unref();
}

function cleanupJob(id) {
  const job = jobs.get(id);
  if (!job) return;
  if (job.root) fs.rmSync(job.root, { recursive: true, force: true });
  jobs.delete(id);
}

async function runBuildJob(job, body) {
  job.status = 'running';
  job.updatedAt = new Date().toISOString();
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'modforge-build-'));
  job.root = root;
  try {
    for (const file of body.files) writeProjectFile(root, file.path, file.content);
    for (const asset of body.assets) {
      const rel = safePath(asset.path);
      const bytes = Buffer.from(String(asset.base64).replace(/^data:[^,]*,/, ''), 'base64');
      if (!rel || bytes.length > MAX_FILE_BYTES) throw new Error('An asset has an invalid path or exceeds the 2 MB limit.');
      const target = path.join(root, rel);
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, bytes, { flag: 'wx' });
    }

    const log = await runGradle(root);
    const libs = path.join(root, 'build', 'libs');
    const candidates = fs.existsSync(libs) ? fs.readdirSync(libs)
      .filter(name => name.endsWith('.jar') && !/(sources|javadoc|dev)\.jar$/i.test(name))
      .map(name => ({ name, full: path.join(libs, name), size: fs.statSync(path.join(libs, name)).size }))
      .filter(file => file.size > 0)
      .sort((a, b) => a.name.length - b.name.length) : [];
    if (!candidates.length) throw new Error('Gradle completed but did not produce an installable JAR in build/libs.\n' + log.slice(-10000));

    job.jarPath = candidates[0].full;
    job.filename = path.basename(candidates[0].name).replace(/["\\\r\n]/g, '_');
    job.logs = log.slice(-5000);
    job.status = 'succeeded';
    job.updatedAt = new Date().toISOString();
    job.expiresAt = Date.now() + JOB_TTL_MS;
    scheduleCleanup(job.id);
  } catch (error) {
    job.error = String(error && error.message || error).slice(0, 18000);
    job.status = 'failed';
    job.updatedAt = new Date().toISOString();
    job.expiresAt = Date.now() + JOB_TTL_MS;
    if (job.root) {
      fs.rmSync(job.root, { recursive: true, force: true });
      job.root = null;
    }
    scheduleCleanup(job.id);
  } finally {
    activeBuilds--;
  }
}

app.post('/build', authenticate, (req, res) => {
  if (activeBuilds >= 2) return res.status(429).json({ error: 'The build queue is full. Wait for another build to finish and retry.' });
  const body = req.body || {};
  const files = Array.isArray(body.files) ? body.files : [];
  const assets = Array.isArray(body.assets) ? body.assets : [];
  if (!files.length || files.length > MAX_FILES) return res.status(400).json({ error: 'The project must contain between 1 and 80 source files.' });
  if (!['Fabric', 'Forge', 'NeoForge', 'Quilt'].includes(String(body.loader))) return res.status(400).json({ error: 'Unsupported Minecraft mod loader.' });
  if (!/^[a-z][a-z0-9_]{1,47}$/.test(String(body.modId || ''))) return res.status(400).json({ error: 'Invalid mod ID.' });
  let total = 0;
  for (const file of files) {
    if (!file || typeof file.content !== 'string' || !safePath(file.path)) return res.status(400).json({ error: 'A source file has an invalid path or content.' });
    total += Buffer.byteLength(file.content);
  }
  for (const asset of assets) {
    if (!asset || typeof asset.path !== 'string' || typeof asset.base64 !== 'string' || !safePath(asset.path)) return res.status(400).json({ error: 'An asset has an invalid path or content.' });
    total += Math.floor(asset.base64.length * 0.75);
  }
  if (total > MAX_TOTAL_BYTES) return res.status(413).json({ error: 'The project exceeds the 14 MB build upload limit.' });
  const hasBuildFile = files.some(file => /^(build\.gradle|build\.gradle\.kts)$/.test(file.path));
  const hasSettings = files.some(file => /^(settings\.gradle|settings\.gradle\.kts)$/.test(file.path));
  if (!hasBuildFile || !hasSettings) return res.status(400).json({ error: 'Generated source is missing build.gradle and settings.gradle. Regenerate the Java project before building.' });

  const id = crypto.randomUUID();
  const job = {
    id,
    status: 'queued',
    filename: null,
    error: null,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    root: null,
    jarPath: null
  };
  jobs.set(id, job);
  activeBuilds++;
  res.status(202).json({ jobId: id, status: job.status });
  setImmediate(() => runBuildJob(job, { ...body, files, assets }));
});

app.get('/build/:id/download', authenticate, (req, res) => {
  const job = jobs.get(req.params.id);
  if (!job) return res.status(404).json({ error: 'Build job was not found or has expired.' });
  if (job.status !== 'succeeded' || !job.jarPath || !fs.existsSync(job.jarPath)) {
    return res.status(409).json({ error: 'The JAR is not ready to download yet.' });
  }
  res.setHeader('Content-Type', 'application/java-archive');
  res.setHeader('Content-Disposition', 'attachment; filename="' + job.filename + '"');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-ModForge-Build', 'success');
  res.sendFile(job.jarPath);
});

app.get('/build/:id', authenticate, (req, res) => {
  const job = jobs.get(req.params.id);
  if (!job) return res.status(404).json({ error: 'Build job was not found or has expired.' });
  res.json({
    jobId: job.id,
    status: job.status,
    filename: job.filename,
    error: job.error,
    createdAt: job.createdAt,
    updatedAt: job.updatedAt
  });
});

app.listen(PORT, '0.0.0.0', () => console.log('ModForge Java build worker listening on ' + PORT));
