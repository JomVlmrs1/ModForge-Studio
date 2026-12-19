import { ai } from 'hatchable';

export const access = 'public';
export const methods = ['POST', 'OPTIONS'];

export default async function (req, res) {
  const origin = req.headers.origin || '';
  const allowed = new Set(['https://jomvlmrs1.github.io', 'https://modstudio-for.hatchable.site']);
  if (origin && !allowed.has(origin)) return res.status(403).json({ error: 'Origin is not allowed.' });
  if (origin) { res.setHeader('Access-Control-Allow-Origin', origin); res.setHeader('Vary', 'Origin'); }
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.status(204).send('');
  const body = req.body || {};
  const name = String(body.name || '').trim().slice(0, 80);
  const modId = String(body.modId || '').trim().toLowerCase();
  const idea = String(body.idea || '').trim().slice(0, 12000);
  const elements = Array.isArray(body.elements) ? body.elements.slice(0, 80) : [];
  const loader = String(body.loader || 'Fabric');
  const minecraftVersion = String(body.version || '1.21.1');
  const packageName = String(body.packageName || 'com.example.mymod').slice(0, 120);
  const javaVersion = String(body.javaVersion || '21');
  if (!name || !/^[a-z][a-z0-9_]{1,47}$/.test(modId)) return res.status(400).json({ error: 'Enter a mod name and a valid lowercase mod ID.' });
  if (!['Fabric', 'Forge', 'NeoForge', 'Quilt'].includes(loader)) return res.status(400).json({ error: 'Choose a supported mod loader.' });
  if (!/^[A-Za-z_$][A-Za-z0-9_$]*(\.[A-Za-z_$][A-Za-z0-9_$]*)+$/.test(packageName)) return res.status(400).json({ error: 'Java package name is invalid.' });
  const brief = JSON.stringify({ name, modId, loader, minecraftVersion, javaVersion, packageName, side: body.side || 'both', idea, elements, recipes: body.recipes || [], sounds: body.sounds || [], models: body.models || [] }).slice(0, 30000);
  try {
    const result = await ai.generateText({
      purpose: 'modforge-java-source-generation', model: 'gpt', maxTokens: 16000,
      system: 'You are a senior Minecraft Java mod engineer. Return valid JSON only with shape {"files":[{"path":"relative/path","content":"complete text"}],"notes":["..."]}. Generate a complete Gradle project for the exact selected Minecraft version and loader, using real compatible APIs. Implement the requested elements, registrations, recipes, loot tables, models and metadata. Never use TODO stubs or invent incompatible APIs. Include settings.gradle, build.gradle, gradle.properties, a Java entrypoint and all needed resources. Keep to at most 60 text files and 12 MB. Do not include binaries, secrets, absolute paths or traversal paths. If an element cannot be implemented reliably for this loader/version, explain it in notes instead of fabricating code.',
      prompt: 'Generate the complete Minecraft Java mod project for these settings and visual elements. Return only the JSON schema requested.\n' + brief
    });
    if (result.finishReason === 'length') return res.status(502).json({ error: 'Source generation was truncated. Reduce the number of elements and retry.' });
    const text = String(result.text || '');
    const start = text.indexOf('{'), end = text.lastIndexOf('}');
    if (start < 0 || end <= start) return res.status(502).json({ error: 'The source generator did not return valid project JSON.' });
    const parsed = JSON.parse(text.slice(start, end + 1));
    if (!Array.isArray(parsed.files) || !parsed.files.length || parsed.files.length > 60 || parsed.files.some(f => !f || typeof f.path !== 'string' || typeof f.content !== 'string')) return res.status(502).json({ error: 'Generated project files failed validation.' });
    for (const f of parsed.files) if (f.path.startsWith('/') || f.path.split('/').some(x => !x || x === '.' || x === '..')) return res.status(502).json({ error: 'Generated project contains an unsafe file path.' });
    return res.json({ result: JSON.stringify(parsed) });
  } catch (error) {
    console.error('Mod source generation failed', String(error && error.message || error).slice(0, 300));
    return res.status(502).json({ error: 'Source generation is unavailable. Check the AI connection in project Setup and retry.' });
  }
}
