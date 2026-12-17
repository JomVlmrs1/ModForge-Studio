/* Project integrity, portable archives and automatic GitHub Actions builds. */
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
    } catch (error) { toast('Browser storage is full. Remove unused assets or save a project backup.'); }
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
        for (const sound of (data.sounds || [])) if (sound.file && zip.file(sound.file)) sound.data = await zip.file(sound.file).async('base64');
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

  const OWNER = 'JomVlmrs1', REPO = 'ModForge-Studio', API = 'https://api.github.com';
  const tokenKey = 'modforge_github_token';
  const headers = token => ({'Accept':'application/vnd.github+json','Authorization':'Bearer '+token,'X-GitHub-Api-Version':'2022-11-28'});
  const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
  async function githubFetch(url, token, options={}) {
    const response = await fetch(url, {...options, headers:{...headers(token),...(options.headers||{})}});
    if (!response.ok) {
      let detail = ''; try { const body = await response.json(); detail = body.message || ''; } catch (_) {}
      throw new Error('GitHub API ('+response.status+') '+(detail || response.statusText));
    }
    return response;
  }
  async function getToken() {
    let token = sessionStorage.getItem(tokenKey);
    if (token) return token;
    token = prompt('Connect GitHub to build your JAR automatically. Paste a fine-grained GitHub token for JomVlmrs1/ModForge-Studio. Required permissions: Contents Read and write; Actions Read-only. The token stays in this browser tab session.');
    if (!token) throw new Error('GitHub connection cancelled.');
    token = token.trim();
    const check = await githubFetch(API+'/repos/'+OWNER+'/'+REPO, token);
    const repoInfo = await check.json();
    if (!repoInfo.permissions?.push) throw new Error('This GitHub token does not have write access to the repository.');
    sessionStorage.setItem(tokenKey, token);
    return token;
  }
  function buildRequest() {
    const name = $('modName').value.trim(), modId = $('modId').value.trim().toLowerCase();
    const ideaField = $('idea');
    const enteredIdea = ideaField ? ideaField.value.trim() : '';
    const idea = enteredIdea || ('Create a clean, minimal starter mod named ' + name + ' for Minecraft Java Edition. Set up the correct ' + $('loader').value + ' entrypoint, mod metadata, and a working installable JAR for Minecraft ' + $('mcVersion').value + '. The user has not specified custom gameplay features, so do not invent extra features; provide a valid starter mod structure and a clear README explaining how to extend it.');
    if (!name || !/^[a-z0-9_]+$/.test(modId)) throw new Error('Enter a mod name and a valid lowercase mod ID.');
    const javaVersion = String($('javaVersion').value);
    if (!['17','21','25'].includes(javaVersion)) throw new Error('Choose Java 17, 21 or 25.');
    return {name,modId,loader:$('loader').value,minecraftVersion:$('mcVersion').value,packageName:$('packageName').value.trim()||'com.example.'+modId,idea,javaVersion,side:$('modSide').value,createdAt:new Date().toISOString()};
  }
  const buildProgress = (percent, message, state='active') => {
    const panel = $('buildProgress'), fill = $('buildProgressFill'), label = $('buildProgressLabel'), value = $('buildProgressValue');
    if (!panel || !fill || !label || !value) return;
    panel.hidden = false;
    panel.dataset.state = state;
    fill.style.width = Math.max(0,Math.min(100,percent))+'%';
    label.textContent = message;
    value.textContent = Math.round(percent)+'%';
    panel.setAttribute('aria-valuenow',String(Math.round(percent)));
  };
  async function automaticBuild() {
    const button = $('buildJarBtn'); button.disabled = true; button.textContent = 'Connecting…';
    buildProgress(2,'Connecting to GitHub Actions…');
    try {
      const request = buildRequest();
      const token = await getToken();
      buildProgress(5,'Submitting your mod build request…');
      button.textContent = 'Submitting build…';
      const fileName = 'request-'+Date.now()+'-'+Math.random().toString(36).slice(2,8)+'.json';
      const path = 'mod-requests/'+fileName;
      const encoded = btoa(unescape(encodeURIComponent(JSON.stringify(request,null,2))));
      const created = await githubFetch(API+'/repos/'+OWNER+'/'+REPO+'/contents/'+path, token, {
        method:'PUT',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({message:'Start automatic ModForge JAR build',content:encoded,branch:'main'})
      });
      const commit = await created.json();
      toast('Build request submitted. Follow the live build bar below.');
      let run = null, lastStep = '';
      for (let i=0;i<90;i++) {
        await delay(8000);
        const response = await githubFetch(API+'/repos/'+OWNER+'/'+REPO+'/actions/runs?event=push&head_sha='+commit.commit.sha+'&per_page=10',token);
        const data = await response.json();
        run = (data.workflow_runs||[]).find(item => item.path === '.github/workflows/build-mod.yml') || (data.workflow_runs||[])[0];
        if (run) {
          let percent = run.status === 'completed' ? 92 : 12;
          let message = run.status === 'queued' ? 'Build queued — waiting for a GitHub runner…' : 'GitHub Actions is preparing the build…';
          try {
            const jobResponse = await githubFetch(API+'/repos/'+OWNER+'/'+REPO+'/actions/runs/'+run.id+'/jobs?per_page=100',token);
            const jobData = await jobResponse.json();
            const steps = (jobData.jobs||[]).flatMap(job => job.steps||[]);
            const completed = steps.filter(step => step.status === 'completed').length;
            const active = steps.find(step => step.status === 'in_progress');
            if (steps.length) percent = Math.max(12,Math.min(90,12+78*(completed+(active?0.5:0))/steps.length));
            if (active) message = 'Building: '+active.name;
            else if (completed) message = 'Build progress: '+completed+' of '+steps.length+' steps completed';
            if (steps.length && message !== lastStep) lastStep = message;
          } catch (jobError) { /* Keep run-level progress if job details are temporarily unavailable. */ }
          buildProgress(percent,message);
          button.textContent = 'Building… '+Math.round(percent)+'%';
          if (run.status === 'completed') break;
        } else {
          buildProgress(8,'Waiting for GitHub Actions to start…');
          button.textContent = 'Waiting for runner…';
        }
      }
      if (!run) throw new Error('No workflow run was found yet. Check the GitHub Actions page for this commit.');
      if (run.status !== 'completed') throw new Error('The build is still running. Open the workflow run to follow progress: '+run.html_url);
      if (run.conclusion !== 'success') throw new Error('The build failed. Open the workflow run for the exact failed step: '+run.html_url);
      buildProgress(94,'Build successful — retrieving the compiled JAR…');
      button.textContent = 'Preparing JAR…';
      const artifactsResponse = await githubFetch(API+'/repos/'+OWNER+'/'+REPO+'/actions/runs/'+run.id+'/artifacts',token);
      const artifacts = (await artifactsResponse.json()).artifacts || [];
      const artifact = artifacts.find(a => a.name.endsWith('-jar') && !a.expired);
      if (!artifact) throw new Error('Build succeeded but no JAR artifact was published. Open: '+run.html_url);
      buildProgress(97,'Downloading and extracting the JAR…');
      const zipResponse = await githubFetch(API+'/repos/'+OWNER+'/'+REPO+'/actions/artifacts/'+artifact.id+'/zip',token);
      const zip = await zipResponse.blob();
      if (!window.JSZip) throw new Error('The JAR archive reader did not load. Check your internet connection and retry.');
      const archive = await JSZip.loadAsync(zip);
      const jarEntry = Object.values(archive.files).find(entry => !entry.dir && entry.name.toLowerCase().endsWith('.jar'));
      if (!jarEntry) throw new Error('The artifact did not contain a .jar file.');
      const jar = await jarEntry.async('blob');
      downloadBlob(jar,jarEntry.name.split('/').pop());
      buildProgress(100,'Success! Your compiled .jar has been downloaded.','success');
      toast('Success! Your compiled Minecraft mod JAR is downloading.');
      button.textContent = 'Build JAR again';
    } catch (error) {
      buildProgress(0,'Build error: '+(error.message || 'Automatic build could not start.'),'error');
      toast(error.message || 'Automatic build could not start.');
      button.textContent = 'Retry JAR build';
      console.error(error);
    } finally { button.disabled = false; }
  }
  generateJava = automaticBuild;
  window.modForgeRefreshBuildAvailability = function () {
    const button = $('buildJarBtn'); if (!button) return;
    button.disabled = false;
    button.title = 'Automatically generate, compile and download your Minecraft Java mod JAR using GitHub Actions.';
  };
  async function buildModJar() { return automaticBuild(); }
  document.querySelectorAll('#loader option, #newLoader option').forEach(option => {
    if (!['Fabric', 'Forge', 'NeoForge', 'Quilt'].includes(option.value || option.textContent.trim())) {
      option.disabled = true;
      if (!option.textContent.includes('not supported yet')) option.textContent += ' — not supported yet';
    }
  });
  $('buildJarBtn').disabled = false;
  $('buildJarBtn').textContent = 'Build & download JAR';
  $('buildJarBtn').onclick = buildModJar; $('generateProject').textContent = 'Generate & build JAR';
  $('generateProject').onclick = generateJava;
  renderRecipes(); renderSounds(); renderModelList();
})();
