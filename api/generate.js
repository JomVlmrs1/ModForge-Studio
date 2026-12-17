import { ai } from 'hatchable';

export const access = 'public';
export const methods = ['POST'];

const allowedLoaders = ['Fabric', 'Forge', 'NeoForge', 'Quilt'];
const allowedSides = ['client', 'server', 'both'];
const allowedFeatures = ['items','blocks','food','tools','armor','recipes','ores','mobs','biomes','commands','keybinds','gui'];

export default async function (req, res) {
  const body = req.body || {};
  const name = String(body.name || '').trim().slice(0, 60);
  const modId = String(body.modId || '').trim();
  const pkg = String(body.packageName || '').trim();
  const version = String(body.version || '').trim().slice(0, 24);
  const loader = String(body.loader || 'Fabric');
  const side = String(body.side || 'both');
  const javaVersion = String(body.javaVersion || '21');
  const idea = String(body.idea || '').trim().slice(0, 5000);
  const features = Array.isArray(body.features) ? body.features.filter(x => allowedFeatures.includes(x)).slice(0, 12) : [];
  if (!name || !/^[a-z][a-z0-9_]{1,47}$/.test(modId) || !/^[a-zA-Z_$][a-zA-Z0-9_$]*(\.[a-zA-Z_$][a-zA-Z0-9_$]*)+$/.test(pkg) || !version || !allowedLoaders.includes(loader) || !allowedSides.includes(side) || !['8','17','21','25'].includes(javaVersion) || !idea || !features.length) {
    return res.status(400).json({ error: 'Check the mod name, lowercase mod ID, Java package, version, loader, side, idea and at least one feature.' });
  }
  const prompt = 'Create a practical Minecraft Java mod source project. Return ONLY valid JSON with this exact shape: {"projectName":"...","loader":"...","minecraftVersion":"...","notes":["..."],"files":[{"path":"relative/path","content":"complete file text"}]}. No markdown fences. Include all essential Gradle wrapper-independent build files, settings, properties, loader metadata, Java entrypoints, and resource JSON/data files needed for a coherent starter project. Do not claim to compile or test it. Use only real, version-appropriate APIs; if an API or exact dependency version is uncertain, clearly mark it in notes and isolate it in the smallest possible file. Avoid invented APIs. Include package declarations and imports. Use UTF-8 text files only. No binary assets; add clearly named placeholder texture references and document how to add PNGs. Avoid absolute paths, traversal, hidden files, secrets, generated binaries, and files outside a normal mod project. Keep the output focused and complete, not an essay. User configuration: Mod name: ' + name + '; mod ID: ' + modId + '; Java package: ' + pkg + '; Minecraft version: ' + version + '; loader: ' + loader + '; target side: ' + side + '; Java: ' + javaVersion + '; requested features: ' + features.join(', ') + '; detailed idea: ' + idea + '. For loader selection, use official loader conventions. The project is specifically for Minecraft Java Edition. Keep client-only code out of dedicated-server initialization and server-only code out of client initialization. Add a README with setup/build instructions and compatibility caveats. Use a conservative, minimal implementation for each requested feature.';
  try {
    const result = await ai.generateText({ purpose: 'minecraft-mod-project-generation', model: 'gpt', maxTokens: 12000, prompt, system: 'You are a careful senior Minecraft Java mod developer. Prioritize correct loader-specific project structure and version-aware APIs. Never claim code was compiled or tested. Return only the requested JSON.' , signal: AbortSignal.timeout(60000) });
    if (result.finishReason === 'length') return res.status(502).json({ error: 'The generated project was too large and the response was truncated. Reduce the number of requested features or simplify the idea, then try again.' });
    res.json({ result: result.text, usage: result.usage || null });
  } catch (err) {
    const message = String(err && err.message || err);
    const expiredKey = message.includes('expired_secret_key') || message.toLowerCase().includes('api key has expired');
    return res.status(502).json({ error: expiredKey ? 'Your connected AI provider key has expired. Open this Hatchable project’s Setup page, replace or reconnect the OpenAI API key, then try generating again.' : (message.includes('setup') || message.includes('412') ? 'AI setup is required. Open the Hatchable project Setup page and connect a supported AI provider, then retry.' : 'Generation failed: ' + message.slice(0, 350)) });
  }
}
