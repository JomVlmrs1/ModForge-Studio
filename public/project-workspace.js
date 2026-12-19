/* Bridge-inspired Java project explorer and editable source workspace. */
(()=> {
 'use strict';
 const $=id=>document.getElementById(id);
 const safePath=value=>{
   const p=String(value||'').replace(/\\/g,'/').replace(/^\/+/, '').trim();
   if(!p||p.split('/').some(x=>!x||x==='.'||x==='..')) return '';
   return p;
 };
 let activePath='', dirty=false, query='';
 function files(){return Array.isArray(window.generatedFiles)?window.generatedFiles:[]}
 function saveAll(){try{localStorage.setItem('modforge_generated_files',JSON.stringify(files()));if(typeof window.persist==='function')window.persist();}catch(e){toast('Could not save source files. Export or copy your changes.');}}
 function ensureNav(){
   const side=document.querySelector('.sidebar'); if(!side||$('sourceNav'))return;
   const b=document.createElement('button');b.id='sourceNav';b.className='nav-item';b.dataset.view='source';b.innerHTML='<span>⌘</span> Code & project files';
   const settings=side.querySelector('[data-view="settings"]');settings?.before(b);
   b.addEventListener('click',()=>window.switchView('source'));
 }
 function ensureToolbar(){
   const view=$('view-source');if(!view||$('sourceEditorShell'))return;
   const head=view.querySelector('.source-head');
   if(head){const actions=head.querySelector('.detail-actions')||head;actions.innerHTML='<button type="button" class="outline-btn" id="sourceNewFile">＋ New file</button><button type="button" class="outline-btn" id="sourceImportFile">Import file</button><input id="sourceImportInput" type="file" hidden><button type="button" class="accent-btn" id="sourceSaveFile">Save file</button><button type="button" class="outline-btn" id="sourceDownloadFile">↓ Download file</button><button type="button" class="danger-btn" id="sourceDeleteFile">Delete file</button>';}
   const panel=$('workspacePanel');if(!panel)return;
   panel.id='sourceEditorShell';panel.innerHTML='<div class="mf-source-layout"><aside class="mf-file-tree"><div class="mf-tree-head"><b>PROJECT EXPLORER</b><span id="mfFileCount">0 files</span></div><input id="mfFileSearch" class="mf-file-search" placeholder="Filter files…"><div id="mfFileTree"></div></aside><section class="mf-editor"><div class="mf-editor-tab" id="mfEditorTab">No file selected</div><textarea id="mfSourceText" spellcheck="false" autocapitalize="off" autocomplete="off" aria-label="Source file editor" placeholder="Select a file or create a new file to edit its contents."></textarea><div class="mf-editor-status"><span id="mfEditorStatus">Choose a file from the project explorer.</span><span>Java · JSON · Gradle · TOML · resources</span></div></section></div>';
   $('sourceNewFile').onclick=createFile;
   $('sourceSaveFile').onclick=saveActive;
   $('sourceDeleteFile').onclick=deleteActive;
   $('sourceDownloadFile').onclick=downloadActive;
   $('sourceImportFile').onclick=()=>$('sourceImportInput').click();
   $('sourceImportInput').onchange=async e=>{const f=e.target.files?.[0];if(!f)return;const path=safePath(prompt('Project-relative path for this file',f.name));if(!path){e.target.value='';return}const content=await f.text();const arr=files();const old=arr.find(x=>x.path===path);if(old&&!confirm('Replace '+path+'?')){e.target.value='';return}if(old)old.content=content;else arr.push({path,content});activePath=path;dirty=false;saveAll();renderExplorer();selectFile(path);toast('File imported');e.target.value='';};
   $('mfFileSearch').oninput=e=>{query=e.target.value.toLowerCase();renderTree()};
   $('mfSourceText').oninput=()=>{dirty=true;$('mfEditorStatus').textContent='Unsaved changes';$('mfEditorTab').classList.add('dirty')};
 }
 function renderTree(){
   const tree=$('mfFileTree');if(!tree)return;tree.replaceChildren();
   const arr=files().filter(f=>String(f.path).toLowerCase().includes(query)).slice().sort((a,b)=>a.path.localeCompare(b.path));
   $('mfFileCount').textContent=files().length+' files';
   if(!arr.length){const empty=document.createElement('p');empty.className='mf-tree-empty';empty.textContent=files().length?'No files match your search.':'Generate your Java project or create a file to start.';tree.append(empty);return;}
   const folders=new Map();
   arr.forEach(f=>{const parts=f.path.split('/');const folder=parts.slice(0,-1).join('/')||'Project root';if(!folders.has(folder))folders.set(folder,[]);folders.get(folder).push(f)});
   for(const [folder,items] of folders){const group=document.createElement('div');group.className='mf-folder-group';const label=document.createElement('div');label.className='mf-folder-label';label.textContent='▾ '+folder;group.append(label);items.forEach(f=>{const b=document.createElement('button');b.type='button';b.className='mf-file-row'+(f.path===activePath?' active':'');b.textContent='▤ '+f.path.split('/').pop();b.title=f.path;b.onclick=()=>{if(dirty&&!confirm('Discard unsaved changes in '+activePath+'?'))return;selectFile(f.path)};group.append(b)});tree.append(group)}
 }
 function renderExplorer(){renderTree();const current=files().find(f=>f.path===activePath);if(!current&&files().length)selectFile(files()[0].path);else if(!current){activePath='';$('mfEditorTab').textContent='No file selected';$('mfSourceText').value='';$('mfEditorStatus').textContent='Generate a project or create a file.'}}
 function selectFile(path){const f=files().find(x=>x.path===path);if(!f)return;activePath=path;dirty=false;$('mfEditorTab').textContent=path;$('mfEditorTab').classList.remove('dirty');$('mfSourceText').value=f.content||'';$('mfEditorStatus').textContent='Saved · '+(f.content||'').split('\n').length+' lines';renderTree()}
 function saveActive(){const f=files().find(x=>x.path===activePath);if(!f){toast('Select a file first');return}f.content=$('mfSourceText').value;dirty=false;$('mfEditorTab').classList.remove('dirty');$('mfEditorStatus').textContent='Saved · '+f.content.split('\n').length+' lines';saveAll();renderTree();toast('Saved '+activePath)}
 function createFile(){const raw=prompt('New file path (example: src/main/java/com/example/mod/Example.java)','src/main/java/');if(raw===null)return;const path=safePath(raw);if(!path){toast('Enter a safe project-relative path');return}if(files().some(f=>f.path===path)){toast('That file already exists');return}files().push({path,content:''});activePath=path;dirty=false;saveAll();renderExplorer();selectFile(path);$('mfSourceText').focus();toast('File created')}
 function deleteActive(){if(!activePath)return;if(!confirm('Delete '+activePath+' from this project?'))return;const i=files().findIndex(f=>f.path===activePath);if(i>=0)files().splice(i,1);activePath='';dirty=false;saveAll();renderExplorer();toast('File deleted')}
 function downloadActive(){const f=files().find(x=>x.path===activePath);if(!f){toast('Select a file first');return}const blob=new Blob([f.content||''],{type:'text/plain;charset=utf-8'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=f.path.split('/').pop();a.click();setTimeout(()=>URL.revokeObjectURL(url),1200)}
 function renderSource(){ensureNav();ensureToolbar();renderExplorer()}
 const original=window.renderSource;
 window.renderSource=renderSource;
 const originalSwitch=window.switchView;
 window.switchView=function(name){if(typeof originalSwitch==='function')originalSwitch(name);if(name==='source')renderSource()};
 document.addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='s'&&$('view-source')?.classList.contains('active')){e.preventDefault();saveActive()}});
 ensureNav();ensureToolbar();
 if(typeof original==='function'&&files().length)renderSource();
 window.modForgeSourceWorkspace={render:renderSource,save:saveActive};
})();