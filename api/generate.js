import { ai } from 'hatchable';

export const access = 'public';
export const methods = ['POST', 'OPTIONS'];

const ALLOWED_ORIGINS = new Set(['https://jomvlmrs1.github.io']);
const allowedLoaders = ['Fabric', 'Forge', 'NeoForge', 'Quilt'];
const allowedSides = ['client', 'server', 'both'];
const allowedFeatures = ['items','blocks','food','tools','armor','recipes','ores','mobs','entities','biomes','dimensions','worldgen','loot_tables','datagen','creative_tabs','tooltips','fuel','effects','potions','sounds','particles','paintings','block_entities','menus','inventories','networking','keybinds','events','commands','hud','player_data','villagers','trades','tags','structures','fluids','energy','advancements','spawn_rules','attributes','enchantments','projectiles','equipment','server_compatibility'];

export default async function (req, res) {
  const origin = req.headers.origin;
  if (origin && ALLOWED_ORIGINS.has(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  }
  if (req.method === 'OPTIONS') return res.status(204).send('');
  const body = req.body || {};
  const name = String(body.name || '').trim().slice(0, 60);
  const modId = String(body.modId || '').trim();
  const pkg = String(body.packageName || '').trim();
  const version = String(body.version || '').trim().slice(0, 24);
  const loader = String(body.loader || 'Fabric');
  const side = String(body.side || 'both');
  const javaVersion = String(body.javaVersion || '21');
  const idea = String(body.idea || '').trim().slice(0, 5000);
  const features = Array.isArray(body.features) ? [...new Set(body.features.filter(x => allowedFeatures.includes(x)))].slice(0, 48) : [];
  const elements = Array.isArray(body.elements) ? body.elements.slice(0, 80).map(e => ({
    name:String(e.name||'').slice(0,100), id:String(e.id||'').slice(0,64), type:String(e.type||'').slice(0,32),
    description:String(e.description||'').slice(0,500), stack:Number(e.stack)||64, rarity:String(e.rarity||'Common').slice(0,32),
    tab:String(e.tab||'Ingredients').slice(0,48), hardness:Number(e.hardness)||1.5,
    resistance:Number(e.resistance)||6, temperature:Number(e.temperature)||0.8,
    downfall:Number(e.downfall)||0.4, textureProvided:!!e.texture
  })) : [];
  const recipes = Array.isArray(body.recipes) ? body.recipes.slice(0, 80).map(r => ({name:String(r.name||'').slice(0,100),type:String(r.type||'crafting').slice(0,40),ingredients:Array.isArray(r.ingredients)?r.ingredients.slice(0,16):[],result:String(r.result||'').slice(0,100)})) : [];
  const sounds = Array.isArray(body.sounds) ? body.sounds.slice(0, 40).map(s => ({name:String(s.name||'').slice(0,100),id:String(s.id||'').slice(0,100)})) : [];
  const models = Array.isArray(body.models) ? body.models.slice(0, 40).map(m => ({name:String(m.name||'').slice(0,100),type:String(m.type||'').slice(0,32),width:Number(m.width)||16,height:Number(m.height)||16,depth:Number(m.depth)||16,texture:String(m.texture||'').slice(0,160)})) : [];
  if (!name) return res.status(400).json({ error: 'Enter a mod display name.' });
  if (!/^[a-z][a-z0-9_]{1,47}$/.test(modId)) return res.status(400).json({ error: 'Mod ID must start with a lowercase letter and contain only lowercase letters, numbers and underscores (2–48 characters).' });
  if (!/^[a-zA-Z_$][a-zA-Z0-9_$]*(\.[a-zA-Z_$][a-zA-Z0-9_$]*)+$/.test(pkg)) return res.status(400).json({ error: 'Enter a valid Java package, such as com.example.mymod.' });
  if (!version) return res.status(400).json({ error: 'Choose a Minecraft version.' });
  if (!allowedLoaders.includes(loader)) return res.status(400).json({ error: 'Unsupported loader. Source generation currently supports Fabric, Forge, NeoForge and Quilt.' });
  if (!allowedSides.includes(side)) return res.status(400).json({ error: 'Choose Client + Server, Client only or Server only.' });
  if (!['8','17','21','25'].includes(javaVersion)) return res.status(400).json({ error: 'Choose a supported Java version.' });
  if (!idea) return res.status(400).json({ error: 'Describe your mod idea or add at least one element before generating source.' });
  if (!features.length) return res.status(400).json({ error: 'Choose at least one supported mod feature.' });
  const prompt = `Create an ORIGINAL, complete, build-ready Minecraft Java Edition mod project. The user's educational reference is the public Modding by Kaupenjoe YouTube tutorial channel (https://www.youtube.com/@ModdingByKaupenjoe). Use the channel's tutorial topic progression and established Minecraft modding concepts as a learning/reference guide only. Do not copy source files, paid course material, or distinctive tutorial text; generate original implementations using official APIs.

Return ONLY valid JSON with this exact shape: {"projectName":"...","loader":"...","minecraftVersion":"...","notes":["..."],"files":[{"path":"relative/path","content":"complete file text"}]}. No markdown fences.

QUALITY REQUIREMENTS:
- Include complete Gradle settings/build files, properties, compatible plugin/dependency versions, loader metadata, Java entrypoints, resources, data JSON, and README. No Gradle wrapper binary.
- Use only real APIs and exact versions compatible with the selected Minecraft release and loader. Never invent packages, methods, event signatures, registry APIs, serializers, or dependency coordinates.
- Produce coherent source that compiles as one project: imports, package declarations, registration, initialization order, resource identifiers, matching JSON and every referenced class/resource must agree.
- Separate common, client-only and server-only initialization. Dedicated servers must never load client classes.
- Implement behavior, not stubs: items register and appear in creative tabs; blocks have block items, states/models/textures and loot; recipes have valid schemas/ingredients/results; entities include appropriate registration/attributes and client rendering separation; menus use server-authoritative inventory handling; networking validates packets server-side; commands use correct registration/permissions; world generation uses correct version-specific registration/data.
- Include datagen or correct static data assets as appropriate. Use valid namespace paths and lowercase resource IDs.
- No pseudocode, TODO-only classes, fake APIs, or placeholder implementations described as functional.
- Integrate the supplied element definitions, recipes, model metadata and sounds. Use supplied texture paths where present. For missing PNGs, add consistent model references and explicitly list the required assets in README/notes.
- Never claim compilation or testing. The separate Gradle build worker performs verification.
- Avoid absolute paths, traversal, hidden files, secrets, generated binaries and files outside a normal mod project.

USER PROJECT:
Name: ${name}
Mod ID: ${modId}
Java package: ${pkg}
Minecraft version: ${version}
Loader: ${loader}
Target side: ${side}
Java version requested: ${javaVersion}
Requested feature modules: ${features.join(', ')}
Mod idea: ${idea}
Element definitions: ${JSON.stringify(elements)}
Recipe definitions: ${JSON.stringify(recipes)}
Sound metadata: ${JSON.stringify(sounds)}
Model metadata: ${JSON.stringify(models)}

COMPATIBILITY:
- The selected loader and exact Minecraft version are authoritative. Never silently substitute another version.
- Respect the Java version required by the selected Minecraft/loader release. If the requested Java selection is incompatible, explain it in notes and use the compatible target.
- Fabric, Forge, NeoForge and Quilt are distinct. Do not mix their APIs. If an exact Quilt/Minecraft pairing or API cannot be verified, say so rather than fabricating code.
- Minecraft 1.21.x and 26.x have different APIs, metadata, mappings, Gradle plugins and Java requirements. Never reuse one version's setup blindly for another.
- Include a feature-to-file summary and manual asset requirements in README and notes.
- Explicitly list any requested feature that cannot be implemented safely for the selected target instead of pretending it works.`;

  try {
    const result = await ai.generateText({ purpose: 'minecraft-mod-project-generation', model: 'gpt', maxTokens: 20000, prompt, system: 'You are a senior Minecraft Java mod engineer. Produce original loader-specific implementations, prioritize compile correctness and version accuracy, avoid unsupported APIs, and report uncertain features honestly. Never claim code was compiled or tested. Return only the requested JSON.' , signal: AbortSignal.timeout(90000) });
    if (result.finishReason === 'length') return res.status(502).json({ error: 'The generated project was too large and the response was truncated. Generate a smaller feature set or simplify the mod idea, then try again.' });
    const raw = String(result.text || '').replace(/^\u0060\u0060\u0060(?:json)?\s*/i, '').replace(/\s*\u0060\u0060\u0060$/i, '');
    const first = raw.indexOf('{'), last = raw.lastIndexOf('}');
    if (first < 0 || last <= first) return res.status(502).json({ error: 'The generator did not return a complete project manifest. Try again.' });
    let project;
    try { project = JSON.parse(raw.slice(first, last + 1)); } catch { return res.status(502).json({ error: 'The generated project manifest was invalid JSON. Try again.' }); }
    if (!Array.isArray(project.files) || !project.files.length || project.files.length > 80) return res.status(502).json({ error: 'The generated project must contain between 1 and 80 source/resource files.' });
    let totalBytes = 0;
    for (const file of project.files) {
      const filePath = String(file && file.path || '').replace(/\\\\/g, '/');
      if (!filePath || filePath.startsWith('/') || filePath.split('/').some(part => !part || part === '.' || part === '..' || part.startsWith('.')) || typeof file.content !== 'string') return res.status(502).json({ error: 'The generator returned an unsafe file path or invalid file content.' });
      const size = Buffer.byteLength(file.content, 'utf8');
      if (size > 2 * 1024 * 1024) return res.status(502).json({ error: 'A generated source file exceeds the 2 MB limit.' });
      totalBytes += size;
    }
    if (totalBytes > 14 * 1024 * 1024) return res.status(502).json({ error: 'The generated project exceeds the 14 MB build upload limit.' });
    const paths = new Set(project.files.map(file => String(file.path).replace(/\\\\/g, '/')));
    if (!paths.has('build.gradle') && !paths.has('build.gradle.kts')) return res.status(502).json({ error: 'The generated project is missing build.gradle. Regenerate the project.' });
    if (!paths.has('settings.gradle') && !paths.has('settings.gradle.kts')) return res.status(502).json({ error: 'The generated project is missing settings.gradle. Regenerate the project.' });
    if (!project.files.some(file => String(file.path).endsWith('README.md'))) project.files.push({ path: 'README.md', content: '# ' + name + '\\n\\nMinecraft Java Edition mod generated by ModForge Studio.\\n\\nLoader: ' + loader + '\\nMinecraft: ' + version + '\\n\\nBuild with Gradle and install the resulting JAR with the matching loader.' });
    res.json({ result: JSON.stringify(project), usage: result.usage || null });
  } catch (err) {
    const message = String(err && err.message || err);
    const expiredKey = message.includes('expired_secret_key') || message.toLowerCase().includes('api key has expired');
    return res.status(502).json({ error: expiredKey ? 'Your connected AI provider key has expired. Open this Hatchable project’s Setup page, replace or reconnect the OpenAI API key, then try generating again.' : (message.includes('setup') || message.includes('412') ? 'AI setup is required. Open the Hatchable project Setup page and connect a supported AI provider, then retry.' : 'Generation failed: ' + message.slice(0, 350)) });
  }
}
