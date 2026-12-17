/* Project integrity, portable archives and editor consistency. */
(() => {
  const safeAssetName = value => String(value || 'asset').replace(/[^a-z0-9_.-]/gi, '_').replace(/\.\.+/g, '_');
  const safeProjectPath = value => {
    const path = String(value || '').replace(/\\/g, '/').replace(/^\/+/, '');
    if (!path || path.split('/').some(part => !part || part === '.' || part === '..')) return '';
    return path;
  };
  const downloadBlob = (blob, filename) => {
    const url = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = url; a.download = filename; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  };
  const originalPersist = persist;
  try {
    const savedSource = JSON.parse(localStorage.getItem('modforge_generated_files') || '[]');
    if (!generatedFiles.length && Array.isArray(savedSource)) generatedFiles = savedSource;
  } catch (error) {}
  persist = function () {
    originalPersist();
    try {
      localStorage.setItem('modforge_models', JSON.stringify(modforgeModels));
      localStorage.setItem('modforge_generated_files', JSON.stringify(generatedFiles));
    } catch (error) { toast('Browser storage is full. Export a source ZIP to keep a backup.'); }
  };
  renderRecipes = function () {
    const box = $('recipeList'); if (!box) return; box.innerHTML = '';
    recipes.forEach((recipe, index) => {
      const row = document.createElement('div'); row.className = 'asset-row';
      const label = document.createElement('span'); label.textContent = recipe.name + ' · ' + recipe.type;
      const remove = document.createElement('button'); remove.type = 'button'; remove.textContent = 'Remove';
      remove.setAttribute('aria-label', 'Remove recipe ' + recipe.name);
      remove.onclick = () => { recipes.splice(index, 1); persist(); renderRecipes(); toast('Recipe removed'); };
      row.append(label, remove); box.appendChild(row);
    });
  };
  renderSounds = function () {
    const box = $('soundList'); if (!box) return; box.innerHTML = '';
    sounds.forEach((sound, index) => {
      const row = document.createElement('div'); row.className = 'asset-row';
      const label = document.createElement('span'); label.textContent = sound.name + ' · OGG sound';
      const remove = document.createElement('button'); remove.type = 'button'; remove.textContent = 'Remove';
      remove.setAttribute('aria-label', 'Remove sound ' + sound.name);
      remove.onclick = () => { sounds.splice(index, 1); persist(); renderSounds(); toast('Sound removed'); };
      row.append(label, remove); box.appendChild(row);
    });
  };
  renderModelList = function () {
    const box = $('modelList'); if (!box) return; box.innerHTML = '';
    modforgeModels.forEach((model, index) => {
      const row = document.createElement('div'); row.className = 'asset-row';
      const label = document.createElement('span');
      label.textContent = model.name + ' · ' + model.type + ' · ' + model.width + '×' + model.height + '×' + model.depth + ' px';
      const load = document.createElement('button'); load.type = 'button'; load.textContent = 'Load';
      load.onclick = () => {
        $('modelName').value = model.name; $('modelType').value = model.type;
        $('modelWidth').value = model.width; $('modelHeight').value = model.height;
        $('modelDepth').value = model.depth; $('modelTexture').value = model.texture || '';
        updateModelPreview();
      };
      const remove = document.createElement('button'); remove.type = 'button'; remove.textContent = 'Remove';
      remove.onclick = () => { modforgeModels.splice(index, 1); persist(); renderModelList(); toast('Model removed'); };
      row.append(label, load, remove); box.appendChild(row);
    });
  };
  addRecipe = function () {
    if (!elements.length) { toast('Create an item or block first'); return; }
    const rawName = prompt('Recipe ID (example: ruby_ingot_from_smelting)');
    if (!rawName) return;
    const name = rawName.trim().toLowerCase().replace(/[^a-z0-9_]/g, '_').replace(/^_+|_+$/g, '');
    if (!name) { toast('Enter a valid recipe ID'); return; }
    if (recipes.some(recipe => recipe.name === name)) { toast('That recipe ID already exists'); return; }
    const type = (prompt('Recipe type: crafting, smelting, blasting or stonecutting', 'crafting') || 'crafting').trim().toLowerCase();
    if (!['crafting', 'smelting', 'blasting', 'stonecutting'].includes(type)) { toast('Choose crafting, smelting, blasting or stonecutting'); return; }
    recipes.push({ name, type, status: 'blueprint' }); persist(); renderRecipes(); toast('Recipe blueprint added');
  };
  exportProject = async function () {
    if (!window.JSZip) { toast('ZIP export library did not load. Check your connection and retry.'); return; }
    const namespace = safeAssetName($('modId').value || 'my_mod').toLowerCase(), root = namespace;
    const manifest = {
      format: 'modforge-project', schemaVersion: 2, exportedAt: new Date().toISOString(),
      name: $('modName').value, modId: $('modId').value, loader: $('loader').value,
      minecraftVersion: $('mcVersion').value, side: $('modSide').value,
      javaVersion: $('javaVersion')?.value || '21', packageName: $('packageName')?.value || '',
      idea: $('idea')?.value || '', elements: elements.map(({ texture, ...element }) => ({ ...element })),
      recipes: recipes.map(recipe => ({ ...recipe })), sounds: [],
      models: modforgeModels.map(model => ({ ...model })), generatedFiles: []
    };
    const zip = new JSZip();
    for (const element of elements) {
      if (!element.texture || !String(element.texture).startsWith('data:image/')) continue;
      const id = safeAssetName(element.id).toLowerCase();
      const kind = element.type === 'block' ? 'block' : 'item';
      zip.file(root + '/src/main/resources/assets/' + namespace + '/textures/' + kind + '/' + id + '.png', element.texture.split(',')[1], { base64: true });
      if (kind === 'block') {
        zip.file(root + '/src/main/resources/assets/' + namespace + '/models/block/' + id + '.json',
          JSON.stringify({ parent: 'minecraft:block/cube_all', textures: { all: namespace + ':block/' + id } }, null, 2));
        zip.file(root + '/src/main/resources/assets/' + namespace + '/blockstates/' + id + '.json',
          JSON.stringify({ variants: { '': { model: namespace + ':block/' + id } } }, null, 2));
      } else {
        zip.file(root + '/src/main/resources/assets/' + namespace + '/models/item/' + id + '.json',
          JSON.stringify({ parent: 'minecraft:item/generated', textures: { layer0: namespace + ':item/' + id } }, null, 2));
      }
    }
    const soundEvents = {};
    for (const [index, sound] of sounds.entries()) {
      if (!sound.data) continue;
      const filename = safeAssetName(sound.name || ('sound_' + index + '.ogg'));
      const eventId = filename.replace(/\.ogg$/i, '').toLowerCase();
      const path = root + '/src/main/resources/assets/' + namespace + '/sounds/' + filename;
      const base64 = String(sound.data).includes(',') ? String(sound.data).split(',').pop() : String(sound.data);
      zip.file(path, base64, { base64: true });
      manifest.sounds.push({ name: sound.name || filename, file: path });
      soundEvents[eventId] = { sounds: [{ name: namespace + ':' + eventId }] };
    }
    if (Object.keys(soundEvents).length) {
      zip.file(root + '/src/main/resources/assets/' + namespace + '/sounds.json', JSON.stringify(soundEvents, null, 2));
    }
    for (const model of modforgeModels) {
      const type = model.type === 'block' ? 'block' : 'item';
      const path = root + '/src/main/resources/assets/' + namespace + '/models/' + type + '/' + safeAssetName(model.name) + '.json';
      zip.file(path, JSON.stringify(model.source || modelJson(model), null, 2));
    }
    for (const file of generatedFiles) {
      const path = safeProjectPath(file.path);
      if (!path || typeof file.content !== 'string') continue;
      manifest.generatedFiles.push(path); zip.file(root + '/' + path, file.content);
    }
    const javaVersion = String(manifest.javaVersion).match(/^(8|17|21|25)$/) ? manifest.javaVersion : '21';
    const workflow = [
      'name: Build and publish Minecraft mod JAR',
      'on:',
      '  workflow_dispatch:',
      '  push:',
      "    paths: ['**/*.java', '**/*.gradle', 'gradle.properties', 'settings.gradle*', 'build.gradle*', 'src/**']",
      'permissions:',
      '  contents: write',
      'jobs:',
      '  build:',
      '    runs-on: ubuntu-latest',
      '    steps:',
      '      - uses: actions/checkout@v4',
      '      - uses: actions/setup-java@v4',
      '        with:',
      '          distribution: temurin',
      "          java-version: '" + javaVersion + "'",
      '      - uses: gradle/actions/setup-gradle@v4',
      '        with:',
      "          gradle-version: '8.14'",
      '      - name: Build mod JAR',
      '        run: gradle build --no-daemon',
      '      - name: Publish direct JAR download',
      '        uses: softprops/action-gh-release@v2',
      '        with:',
      "          tag_name: mod-build-" + namespace + "-${{ github.run_number }}",
      "          name: " + namespace + " mod JAR build #${{ github.run_number }}",
      '          files: "**/build/libs/*.jar"',
      '          fail_on_unmatched_files: true',
      '      - name: Keep workflow artifact backup',
      '        uses: actions/upload-artifact@v4',
      '        with:',
      "          name: modforge-" + namespace + "-jar",
      '          path: "**/build/libs/*.jar"',
      '          if-no-files-found: error',
      '          retention-days: 14'
    ].join('\n');
    zip.file(root + '/.github/workflows/build-mod.yml', workflow);
    zip.file(root + '/modforge-project.json', JSON.stringify(manifest, null, 2));
    zip.file(root + '/README-MODFORGE.txt',
      'MODFORGE STUDIO — SOURCE PROJECT\n\nThis ZIP is the editable Gradle source project, not the compiled mod JAR.\n\n' +
      'BUILD AND DOWNLOAD THE REAL JAR\n1. Extract the ZIP, open the inner mod folder, and push the CONTENTS of that folder to the repository root (the .github folder must be at the repository root).\n' +
      '2. Open the repository Actions tab and run "Build and publish Minecraft mod JAR", or push a source change.\n' +
      '3. Wait for the Gradle build to finish successfully.\n4. Open the repository Releases page and download the .jar file from the newest mod-build release. The Actions artifact backup is a ZIP; extract it to get the JAR. Backup artifact name: "modforge-' + namespace + '-jar" workflow artifact.\n' +
      '5. Install the resulting compatible JAR in the Minecraft instance mods folder with the matching loader.\n\n' +
      'The workflow requires a valid Gradle build project and correct loader/version dependencies. A successful GitHub Actions build confirms a JAR was produced; this ZIP itself is not installable.\n');
    const blob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE', compressionOptions: { level: 6 } });
    downloadBlob(blob, namespace + '-source-project.zip'); toast('Source ZIP exported. Build it with GitHub Actions to publish the installable .jar in Releases.');
  };
  importProjectFile = async function (file) {
    try {
      let data, zip = null, root = '';
      if (file.name.toLowerCase().endsWith('.json')) data = JSON.parse(await file.text());
      else {
        if (!window.JSZip) throw new Error('ZIP support did not load. Check your internet connection.');
        zip = await JSZip.loadAsync(file);
        const meta = zip.file('modforge-project.json') || Object.values(zip.files).find(entry => !entry.dir && entry.name.endsWith('/modforge-project.json'));
        if (!meta) throw new Error('This ZIP does not contain a ModForge project manifest.');
        data = JSON.parse(await meta.async('text'));
        root = meta.name.slice(0, -'modforge-project.json'.length).replace(/\/$/, '');
        const namespace = safeAssetName(data.modId || 'mod').toLowerCase();
        for (const element of (data.elements || [])) {
          const kind = element.type === 'block' ? 'block' : 'item';
          const expected = root + '/src/main/resources/assets/' + namespace + '/textures/' + kind + '/' + safeAssetName(element.id) + '.png';
          const asset = zip.file(expected) || Object.values(zip.files).find(entry => !entry.dir && entry.name.endsWith('/textures/' + kind + '/' + safeAssetName(element.id) + '.png'));
          if (asset) element.texture = 'data:image/png;base64,' + await asset.async('base64');
        }
        for (const sound of (data.sounds || [])) {
          if (sound.file && zip.file(sound.file)) sound.data = await zip.file(sound.file).async('base64');
        }
        const loadedFiles = [];
        for (const path of (data.generatedFiles || [])) {
          const safePath = safeProjectPath(path), entry = safePath && zip.file(root + '/' + safePath);
          if (entry) loadedFiles.push({ path: safePath, content: await entry.async('text') });
        }
        data.generatedFiles = loadedFiles;
      }
      if (!data || !Array.isArray(data.elements)) throw new Error('The selected file is not a valid ModForge project.');
      elements = data.elements; recipes = Array.isArray(data.recipes) ? data.recipes : [];
      sounds = Array.isArray(data.sounds) ? data.sounds : [];
      generatedFiles = Array.isArray(data.generatedFiles) ? data.generatedFiles : [];
      selectedElement = null;
      modforgeModels.splice(0, modforgeModels.length, ...(Array.isArray(data.models) ? data.models : [])); saveModels();
      $('modName').value = data.name || 'Imported Mod'; $('modId').value = data.modId || 'imported_mod';
      $('loader').value = data.loader || 'NeoForge'; $('mcVersion').value = data.minecraftVersion || data.version || '1.21.1';
      $('modSide').value = data.side || 'both';
      if ($('javaVersion')) $('javaVersion').value = String(data.javaVersion || '21');
      if ($('packageName') && data.packageName) $('packageName').value = data.packageName;
      if ($('idea')) $('idea').value = data.idea || '';
      $('modClient').value = $('loader').value; $('projectTitle').textContent = $('modName').value;
      $('sideLoader').textContent = $('loader').value; $('sideVersion').textContent = $('mcVersion').value;
      persist(); renderElements(); renderRecipes(); renderSounds(); renderModelList(); refreshProjectHome();
      document.body.classList.add('project-open'); switchView('elements');
      toast('Project opened with its saved assets and source files');
    } catch (error) { toast(error.message || 'Could not open project'); }
  };
  const originalCreateProject = createProject;
  createProject = function () {
    originalCreateProject();
    if ($('projectModal').classList.contains('hidden')) { modforgeModels.splice(0, modforgeModels.length); saveModels(); }
  };
  generateJava = async function () {
    if (!['Fabric', 'Forge', 'NeoForge', 'Quilt'].includes($('loader').value)) {
      toast('AI source generation currently supports Fabric, Forge, NeoForge and Quilt only. Choose one of these loaders.'); return;
    }
    const name = $('modName').value.trim(), modId = $('modId').value.trim();
    const idea = $('idea').value.trim() || 'A Minecraft mod containing: ' + elements.map(element => element.name + ' (' + element.type + ')').join(', ');
    if (!name || !/^[a-z][a-z0-9_]{1,47}$/.test(modId)) { toast('Check the mod name and ID before generating.'); return; }
    const button = $('generateProject'), originalText = button.textContent;
    button.disabled = true; button.textContent = 'Generating source…';
    try {
      const response = await fetch('https://modforge-studio-ss8e.hatchable.site/api/generate', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name, modId, packageName: $('packageName').value, version: $('mcVersion').value,
          loader: $('loader').value, side: $('modSide').value, javaVersion: $('javaVersion').value,
          features: ['items','blocks','food','tools','armor','recipes','ores','mobs','biomes','commands','keybinds','gui'],
          idea
        })
      });
      let data = {};
      try { data = await response.json(); } catch (parseError) { throw new Error('The generator returned an unreadable response. Try again.'); }
      if (!response.ok) throw new Error(data.error || ('Generation failed (HTTP ' + response.status + ').'));
      let raw = String(data.result || '').trim();
      raw = raw.replace(/^[\x60]{3}(?:json)?\s*/i, '').replace(/\s*[\x60]{3}$/, '');
      const start = raw.indexOf('{'), end = raw.lastIndexOf('}');
      if (start < 0 || end <= start) throw new Error('The AI response did not contain a valid project manifest. Try a shorter mod description.');
      const project = JSON.parse(raw.slice(start, end + 1));
      if (!Array.isArray(project.files) || !project.files.length) throw new Error('The generated project did not include any source files.');
      if (project.files.length > 60) throw new Error('The generated project contains too many files. Simplify the requested features.');
      let totalBytes = 0;
      const cleaned = project.files.map(file => {
        const path = safeProjectPath(file.path);
        if (!path || path.startsWith('.git/') || path.startsWith('.github/')) throw new Error('The generated project contains an unsafe file path.');
        if (typeof file.content !== 'string') throw new Error('A generated source file has invalid content.');
        totalBytes += new Blob([file.content]).size;
        return { path, content: file.content };
      });
      if (totalBytes > 1800000) throw new Error('The generated source project is too large to safely store in this browser. Reduce the requested features.');
      generatedFiles = cleaned; selectedPath = generatedFiles[0].path;
      renderSource(); switchView('source');
      toast('Java source generated. Build & download the installable JAR when ready.');
    } catch (error) {
      toast(error.message || 'Generation failed');
    } finally {
      button.disabled = false; button.textContent = originalText;
    }
  };
  window.modForgeRefreshBuildAvailability = async function () {
    const buttons = [$('buildJarBtn'), $('buildJarSourceBtn')].filter(Boolean);
    buttons.forEach(button => { button.disabled = true; button.title = 'Checking the Gradle build service…'; });
    try {
      const response = await fetch('/api/build?health=1', { cache: 'no-store' });
      const data = await response.json().catch(() => ({}));
      const ready = response.ok && data.ok === true;
      buttons.forEach(button => { button.disabled = !ready; button.title = ready ? 'Compile and download the installable Minecraft Java mod JAR' : 'The secure build service needs configuration'; });
    } catch (_) {
      buttons.forEach(button => { button.disabled = true; button.title = 'The build service is not connected yet'; });
    }
  };
  async function buildModJar() {
    if (!Array.isArray(generatedFiles) || !generatedFiles.length) {
      toast('Generate Java source first, then build your mod JAR.'); return;
    }
    const buttons = [$('buildJarBtn'), $('buildJarSourceBtn')].filter(Boolean);
    const previous = buttons.map(button => ({ button, text: button.textContent, disabled: button.disabled }));
    buttons.forEach(button => { button.disabled = true; button.textContent = 'Building JAR…'; });
    try {
      const namespace = safeAssetName($('modId').value || 'my_mod').toLowerCase();
      const fileMap = new Map();
      for (const file of generatedFiles) {
        const path = safeProjectPath(file.path);
        if (!path || typeof file.content !== 'string') throw new Error('A generated source file has an invalid path or content.');
        fileMap.set(path, file.content);
      }
      const assets = [];
      for (const element of elements) {
        const id = safeAssetName(element.id).toLowerCase();
        const kind = element.type === 'block' ? 'block' : 'item';
        if (element.texture && String(element.texture).startsWith('data:image/')) {
          assets.push({ path: 'src/main/resources/assets/' + namespace + '/textures/' + kind + '/' + id + '.png', base64: String(element.texture).split(',').pop() });
        }
        if (kind === 'block') {
          fileMap.set('src/main/resources/assets/' + namespace + '/models/block/' + id + '.json',
            JSON.stringify({ parent: 'minecraft:block/cube_all', textures: { all: namespace + ':block/' + id } }, null, 2));
          fileMap.set('src/main/resources/assets/' + namespace + '/blockstates/' + id + '.json',
            JSON.stringify({ variants: { '': { model: namespace + ':block/' + id } } }, null, 2));
        } else {
          fileMap.set('src/main/resources/assets/' + namespace + '/models/item/' + id + '.json',
            JSON.stringify({ parent: 'minecraft:item/generated', textures: { layer0: namespace + ':item/' + id } }, null, 2));
        }
      }
      for (const model of modforgeModels) {
        const type = model.type === 'block' ? 'block' : 'item';
        fileMap.set('src/main/resources/assets/' + namespace + '/models/' + type + '/' + safeAssetName(model.name) + '.json',
          JSON.stringify(model.source || modelJson(model), null, 2));
      }
      const soundEvents = {};
      for (const [index, sound] of sounds.entries()) {
        if (!sound.data) continue;
        const filename = safeAssetName(sound.name || ('sound_' + index + '.ogg'));
        const eventId = filename.replace(/\\.ogg$/i, '').toLowerCase();
        const base64 = String(sound.data).includes(',') ? String(sound.data).split(',').pop() : String(sound.data);
        assets.push({ path: 'src/main/resources/assets/' + namespace + '/sounds/' + filename, base64 });
        soundEvents[eventId] = { sounds: [{ name: namespace + ':' + eventId }] };
      }
      if (Object.keys(soundEvents).length) {
        fileMap.set('src/main/resources/assets/' + namespace + '/sounds.json', JSON.stringify(soundEvents, null, 2));
      }
      const files = Array.from(fileMap, ([path, content]) => ({ path, content }));
      const response = await fetch('/api/build', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: $('modName').value, modId: namespace, loader: $('loader').value,
          minecraftVersion: $('mcVersion').value, javaVersion: $('javaVersion')?.value || '21',
          files, assets
        })
      });
      const created = await response.json().catch(() => ({}));
      if (!response.ok || !created.jobId) throw new Error(created.error || ('Build could not start (HTTP ' + response.status + ').'));
      let result = null;
      for (let attempt = 0; attempt < 130; attempt++) {
        await new Promise(resolve => setTimeout(resolve, 2000));
        const statusResponse = await fetch('/api/build?jobId=' + encodeURIComponent(created.jobId), { cache: 'no-store' });
        result = await statusResponse.json().catch(() => ({}));
        if (!statusResponse.ok) throw new Error(result.error || 'Could not read the build status.');
        if (result.status === 'succeeded') break;
        if (result.status === 'failed') throw new Error(result.error || 'Gradle could not compile this mod project.');
        buttons.forEach(button => { button.textContent = 'Compiling JAR… ' + Math.min(99, Math.round((attempt + 1) / 130 * 100)) + '%'; });
      }
      if (!result || result.status !== 'succeeded') throw new Error('The build is taking longer than expected. Your build job may still be running; try again shortly.');
      const downloadResponse = await fetch('/api/build?jobId=' + encodeURIComponent(created.jobId) + '&download=1', { cache: 'no-store' });
      if (!downloadResponse.ok) {
        const error = await downloadResponse.json().catch(() => ({}));
        throw new Error(error.error || 'The compiled JAR could not be downloaded.');
      }
      const blob = await downloadResponse.blob();
      if (blob.size < 4 || blob.type !== 'application/java-archive') {
        throw new Error('The build service did not return a valid Java archive. No file was downloaded.');
      }
      const disposition = downloadResponse.headers.get('Content-Disposition') || '';
      const match = disposition.match(/filename="([^"]+)"/i);
      const filename = match ? match[1] : result.filename || namespace + '-' + $('mcVersion').value + '.jar';
      downloadBlob(blob, filename);
      toast('Gradle build succeeded. Install the downloaded JAR in your Minecraft mods folder.');
    } catch (error) {
      toast(error.message || 'The mod could not be built.');
    } finally {
      previous.forEach(item => { item.button.disabled = !generatedFiles.length; item.button.textContent = item.text; });
    }
  }
  document.querySelectorAll('#loader option, #newLoader option').forEach(option => {
    if (!['Fabric', 'Forge', 'NeoForge', 'Quilt'].includes(option.value || option.textContent.trim())) {
      option.disabled = true;
      if (!option.textContent.includes('not supported yet')) option.textContent += ' — not supported yet';
    }
  });
  $('exportBtn').onclick = exportProject; $('downloadAll').onclick = exportProject; $('buildJarBtn').onclick = buildModJar; $('buildJarSourceBtn').onclick = buildModJar; $('generateProject').onclick = generateJava;
  renderRecipes(); renderSounds(); renderModelList();
})();