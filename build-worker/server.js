'use strict';
const express = require('express');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');

const app = express();
const PORT = Number(process.env.PORT || 8080);
const MAX_FILES = 80;
const MAX_FILE_BYTES = 2 * 1024 * 1024;
const MAX_TOTAL_BYTES = 14 * 1024 * 1024;
const BUILD_TIMEOUT_MS = 240000;
const ALLOWED_ORIGINS = new Set([
  'https://modforge-studio-ss8e.hatchable.site',
  'https://jomvlmrs1.github.io'
]);
let activeBuilds = 0;

app.disable('x-powered-by');
app.use((req, res, next) => {
  const origin = req.headers.origin;
  if (origin && ALLOWED_ORIGINS.has(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
});
app.use(express.json({ limit: '18mb', strict: true }));

app.get('/health', (_req, res) => res.json({ ok: true, service: 'modforge-java-build-worker', activeBuilds }));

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
    child.on('error', error => { clearTimeout(timer); reject(new Error('Could not start Gradle: ' + error.message)); });
    child.on('close', code => {
      clearTimeout(timer);
      if (code === 0) resolve(output);
      else reject(new Error('Gradle build failed (exit ' + code + ').\n' + output.slice(-16000)));
    });
  });
}

app.post('/build', async (req, res) => {
  if (activeBuilds >= 2) return res.status(429).json({ error: 'The build queue is full. Wait for another build to finish and retry.' });
  const body = req.body || {};
  const files = Array.isArray(body.files) ? body.files : [];
  const assets = Array.isArray(body.assets) ? body.assets : [];
  if (!files.length || files.length > MAX_FILES) return res.status(400).json({ error: 'The project must contain between 1 and 80 source files.' });
  if (!['Fabric','Forge','NeoForge','Quilt'].includes(String(body.loader))) return res.status(400).json({ error: 'Unsupported Minecraft mod loader.' });
  if (!/^[a-z][a-z0-9_]{1,47}$/.test(String(body.modId || ''))) return res.status(400).json({ error: 'Invalid mod ID.' });
  let total = 0;
  for (const f of files) {
    if (!f || typeof f.content !== 'string' || !safePath(f.path)) return res.status(400).json({ error: 'A source file has an invalid path or content.' });
    total += Buffer.byteLength(f.content);
  }
  for (const a of assets) {
    if (!a || typeof a.path !== 'string' || typeof a.base64 !== 'string' || !safePath(a.path)) return res.status(400).json({ error: 'An asset has an invalid path or content.' });
    total += Math.floor(a.base64.length * 0.75);
  }
  if (total > MAX_TOTAL_BYTES) return res.status(413).json({ error: 'The project exceeds the 14 MB build upload limit.' });
  const hasBuildFile = files.some(f => /^(build\.gradle|build\.gradle\.kts)$/.test(f.path));
  const hasSettings = files.some(f => /^(settings\.gradle|settings\.gradle\.kts)$/.test(f.path));
  if (!hasBuildFile || !hasSettings) return res.status(400).json({ error: 'Generated source is missing build.gradle and settings.gradle. Regenerate the Java project before building.' });

  activeBuilds++;
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'modforge-build-'));
  try {
    for (const file of files) writeProjectFile(root, file.path, file.content);
    for (const asset of assets) {
      const rel = safePath(asset.path);
      const bytes = Buffer.from(asset.base64.replace(/^data:[^,]*,/, ''), 'base64');
      if (bytes.length > MAX_FILE_BYTES) throw new Error('An asset exceeds the 2 MB limit.');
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
      .sort((a,b) => a.name.length - b.name.length) : [];
    if (!candidates.length) throw new Error('Gradle completed but did not produce an installable JAR in build/libs.\n' + log.slice(-10000));
    const jar = candidates[0];
    res.setHeader('Content-Type', 'application/java-archive');
    res.setHeader('Content-Disposition', 'attachment; filename="' + path.basename(jar.name).replace(/["\\\r\n]/g, '_') + '"');
    res.setHeader('X-ModForge-Build', 'success');
    res.setHeader('X-ModForge-Loader', String(body.loader));
    res.setHeader('X-ModForge-Minecraft-Version', String(body.minecraftVersion || ''));
    res.setHeader('X-ModForge-Build-Log', Buffer.from(log.slice(-5000)).toString('base64'));
    await new Promise((resolve, reject) => res.sendFile(jar.full, error => error ? reject(error) : resolve()));
    return;
  } catch (error) {
    const message = String(error && error.message || error);
    return res.status(422).json({ error: message.slice(0, 18000) });
  } finally {
    activeBuilds--;
    fs.rmSync(root, { recursive: true, force: true });
  }
});

app.listen(PORT, '0.0.0.0', () => console.log('ModForge Java build worker listening on ' + PORT));
