/* Per-element custom PNG texture importer. Runs after the core and element catalog scripts. */
(() => {
  const $ = id => document.getElementById(id);
  const MAX_BYTES = 2 * 1024 * 1024;
  const MAX_DIMENSION = 1024;
  let fileInput;

  function ensurePanel() {
    let panel = $('elementTexturePanel');
    if (panel) return panel;
    panel = document.createElement('section');
    panel.id = 'elementTexturePanel';
    panel.className = 'element-texture-panel';
    panel.innerHTML = '<div class="texture-panel-heading"><div><div class="eyebrow">CUSTOM ELEMENT TEXTURE</div><h3>Texture</h3><p>Import your own transparent PNG, just like an element asset in a visual mod editor.</p></div><span class="texture-format">PNG</span></div><div class="element-texture-body"><div class="element-texture-preview" id="elementTexturePreview"><span class="texture-placeholder">16×16<br>PNG</span></div><div class="element-texture-controls"><div class="element-texture-name" id="elementTextureName">No texture imported</div><div class="element-texture-meta" id="elementTextureMeta">Recommended: pixel-art PNG · up to 1024×1024 · 2 MB</div><div class="element-texture-actions"><button type="button" class="accent-btn" id="chooseElementTexture">↑ Import texture</button><button type="button" class="outline-btn" id="removeElementTexture" disabled>Remove</button></div><div class="element-texture-drop" id="elementTextureDrop">Tap to choose a PNG or drop it here</div></div></div>';
    const form = document.querySelector('#view-detail .detail-form');
    const actions = form && form.querySelector('.detail-actions');
    if (actions) form.insertBefore(panel, actions);
    fileInput = document.createElement('input');
    fileInput.type = 'file';
    fileInput.accept = 'image/png,.png';
    fileInput.hidden = true;
    fileInput.id = 'elementTextureFile';
    panel.appendChild(fileInput);
    $('chooseElementTexture').addEventListener('click', () => fileInput.click());
    $('elementTextureDrop').addEventListener('click', () => fileInput.click());
    $('removeElementTexture').addEventListener('click', removeTexture);
    fileInput.addEventListener('change', () => {
      const file = fileInput.files && fileInput.files[0];
      if (file) importTexture(file);
      fileInput.value = '';
    });
    const drop = $('elementTextureDrop');
    ['dragenter','dragover'].forEach(type => drop.addEventListener(type, event => {
      event.preventDefault(); drop.classList.add('drag-over');
    }));
    ['dragleave','drop'].forEach(type => drop.addEventListener(type, event => {
      event.preventDefault(); drop.classList.remove('drag-over');
    }));
    drop.addEventListener('drop', event => {
      const file = event.dataTransfer && event.dataTransfer.files[0];
      if (file) importTexture(file);
    });
    return panel;
  }

  function renderTexture() {
    if (!$('elementTexturePanel')) ensurePanel();
    const data = selectedElement && selectedElement.texture;
    const preview = $('elementTexturePreview');
    preview.innerHTML = '';
    if (data) {
      const img = document.createElement('img');
      img.src = data;
      img.alt = 'Imported element texture preview';
      preview.appendChild(img);
      $('elementTextureName').textContent = selectedElement.textureName || 'Custom texture.png';
      $('elementTextureMeta').textContent = (selectedElement.textureWidth || '?') + ' × ' + (selectedElement.textureHeight || '?') + ' px · PNG texture';
      $('removeElementTexture').disabled = false;
    } else {
      const placeholder = document.createElement('span');
      placeholder.className = 'texture-placeholder';
      placeholder.innerHTML = '16×16<br>PNG';
      preview.appendChild(placeholder);
      $('elementTextureName').textContent = 'No texture imported';
      $('elementTextureMeta').textContent = 'Recommended: pixel-art PNG · up to 1024×1024 · 2 MB';
      $('removeElementTexture').disabled = true;
    }
  }

  async function importTexture(file) {
    if (!selectedElement) { toast('Create or open an element first.'); return; }
    if (file.type !== 'image/png' && !/\.png$/i.test(file.name)) {
      toast('Please import a PNG texture.'); return;
    }
    if (file.size > MAX_BYTES) { toast('Texture is too large. Maximum size is 2 MB.'); return; }
    try {
      const data = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Could not read this PNG file.'));
        reader.readAsDataURL(file);
      });
      if (!data.startsWith('data:image/png;base64,')) throw new Error('This file is not a valid PNG image.');
      const img = new Image();
      await new Promise((resolve, reject) => {
        img.onload = resolve;
        img.onerror = () => reject(new Error('The PNG image could not be decoded.'));
        img.src = data;
      });
      if (!img.naturalWidth || !img.naturalHeight || img.naturalWidth > MAX_DIMENSION || img.naturalHeight > MAX_DIMENSION) {
        throw new Error('Texture dimensions must be between 1×1 and 1024×1024 pixels.');
      }
      selectedElement.texture = data;
      selectedElement.textureName = file.name.slice(0, 120);
      selectedElement.textureWidth = img.naturalWidth;
      selectedElement.textureHeight = img.naturalHeight;
      persist();
      renderElements();
      renderTexture();
      if ($('itemPreview')) {
        $('itemPreview').innerHTML = '';
        const previewImage = document.createElement('img');
        previewImage.src = data;
        previewImage.alt = file.name;
        previewImage.style.cssText = 'width:100px;height:100px;image-rendering:pixelated;object-fit:contain';
        $('itemPreview').appendChild(previewImage);
      }
      toast('Texture imported for ' + (selectedElement.name || 'element'));
    } catch (error) { toast(error.message || 'Texture import failed.'); }
  }

  function removeTexture() {
    if (!selectedElement) return;
    delete selectedElement.texture;
    delete selectedElement.textureName;
    delete selectedElement.textureWidth;
    delete selectedElement.textureHeight;
    persist();
    renderElements();
    renderTexture();
    if (typeof editElement === 'function') editElement(selectedElement);
    toast('Element texture removed');
  }

  const originalMake = makeElement;
  const originalEdit = editElement;
  const originalSave = saveElement;
  makeElement = function(type) { originalMake(type); ensurePanel(); renderTexture(); };
  editElement = function(element) { originalEdit(element); ensurePanel(); renderTexture(); };
  saveElement = function() {
    const result = originalSave();
    renderTexture();
    return result;
  };
})();