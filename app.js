(() => {
"use strict";
const starter = {
"src/main/java/com/example/mod/ExampleMod.java": [
"package com.example.mod;","","import net.fabricmc.api.ModInitializer;","","public class ExampleMod implements ModInitializer {",
"    public static final String MOD_ID = \"myfirstmod\";","","    @Override","    public void onInitialize() {","        System.out.println(\"Hello Minecraft modding!\");","    }","}"
].join("\n"),
"src/main/resources/fabric.mod.json": [
"{","  \"schemaVersion\": 1,","  \"id\": \"myfirstmod\",","  \"version\": \"1.0.0\",","  \"name\": \"My First Mod\",","  \"description\": \"A Minecraft Java Edition mod made with ModStudio.\",","  \"environment\": \"*\",","  \"entrypoints\": { \"main\": [\"com.example.mod.ExampleMod\"] },","  \"depends\": { \"fabricloader\": \">=0.16.0\", \"minecraft\": \"~1.21.1\", \"java\": \">=21\" }","}"
].join("\n"),
"build.gradle": [
"plugins {","    id 'fabric-loom' version '1.8-SNAPSHOT'","    id 'maven-publish'","}","version = '1.0.0'","group = 'com.example'","base { archivesName = 'myfirstmod' }","","repositories { mavenCentral() }","dependencies {","    minecraft \"com.mojang:minecraft:1.21.1\"","    mappings \"net.fabricmc:yarn:1.21.1+build.3:v2\"","    modImplementation \"net.fabricmc:fabric-loader:0.16.10\"","    modImplementation \"net.fabricmc.fabric-api:fabric-api:0.110.0+1.21.1\"","}"
].join("\n"),
"settings.gradle": "pluginManagement { repositories { maven { url = 'https://maven.fabricmc.net/' }; gradlePluginPortal(); mavenCentral() } }\nrootProject.name = 'myfirstmod'",
"gradle.properties": "org.gradle.jvmargs=-Xmx2G\norg.gradle.parallel=true",
"README.md": "# My First Mod\n\nA Minecraft Java Edition mod workspace created with ModStudio.\n\n## Build\nOpen this project with Gradle and run ./gradlew build."
};
let project = JSON.parse(localStorage.getItem("modstudio-project") || "null") || {name:"Untitled Mod Project",files:starter};
let currentPath = Object.keys(project.files)[0], editor = null, dirty = false;
const $ = id => document.getElementById(id);
const ext = p => (p.split(".").pop() || "").toLowerCase();
function modeFor(p){const e=ext(p);if(e==="java")return "text/x-java";if(e==="json")return "application/json";if(e==="js")return "javascript";if(e==="gradle")return "groovy";if(e==="xml")return "xml";if(e==="css")return "css";if(e==="md")return "markdown";return "text/plain";}
function toast(s){const t=$("toast");t.textContent=s;t.classList.add("show");window.setTimeout(()=>t.classList.remove("show"),2200);}
function persist(){project.name=$("projectName").textContent;project.modName=$("modName").value;project.modId=$("modId").value;localStorage.setItem("modstudio-project",JSON.stringify(project));dirty=false;$("saveState").textContent="All changes saved";}
function markDirty(){dirty=true;$("saveState").textContent="Unsaved changes";if(editor&&currentPath)project.files[currentPath]=editor.getValue();}
function renderTree(){
 const tree=$("fileTree");tree.innerHTML="";
 Object.keys(project.files).sort().forEach(path=>{
  const parts=path.split("/");const name=parts.pop();let parent=tree;let prefix="";
  parts.forEach(part=>{
   prefix=prefix?prefix+"/"+part:part;
   let folder=parent.querySelector('[data-folder="'+CSS.escape(prefix)+'"]');
   if(!folder){folder=document.createElement("div");folder.className="tree-folder";folder.dataset.folder=prefix;const row=document.createElement("div");row.className="tree-row";row.textContent="▸  ▰  "+part;folder.appendChild(row);const child=document.createElement("div");child.className="folder-children";folder.appendChild(child);parent.appendChild(folder);}
   parent=folder.querySelector(".folder-children");
  });
  const row=document.createElement("div");row.className="tree-row"+(path===currentPath?" selected":"");row.style.paddingLeft="28px";row.textContent=(ext(path)==="java"?"J  ":ext(path)==="json"?"{}  ":"▤  ")+name;row.title=path;row.onclick=()=>openFile(path);parent.appendChild(row);
 });
}
function renderTabs(){const tabs=$("tabs");tabs.innerHTML="";if(!currentPath)return;const t=document.createElement("div");t.className="tab active";t.textContent=currentPath.split("/").pop()+"   ×";tabs.appendChild(t);}
function openFile(path){if(dirty&&editor&&currentPath)project.files[currentPath]=editor.getValue();currentPath=path;$("welcome").hidden=true;if(editor){editor.getWrapperElement().style.display="";editor.setOption("mode",modeFor(path));editor.setValue(project.files[path]||"");editor.clearHistory();}renderTree();renderTabs();$("breadcrumbs").textContent=path.replaceAll("/","  /  ");$("statusFile").textContent=ext(path).toUpperCase();if(editor)editor.focus();}
const suggestions=["@Override","public","private","protected","static","final","void","class","interface","enum","new","return","if","else","for","while","import","package","extends","implements","String","int","boolean","Identifier","Registry","Registries","Item","ItemStack","Block","BlockItem","ModInitializer","onInitialize","register","Identifier.of","LOGGER","MinecraftClient","World","PlayerEntity","BlockEntity","EntityType","FabricBlockSettings","SoundEvent","StatusEffect","ModItems","ModBlocks","MOD_ID","FabricLoader","Item.Settings","Block.Settings","appendTooltip","inventoryTick","onUse","onInitializeClient","LoggerFactory","RegistryKey"];
function completion(cm){const cur=cm.getCursor();const token=cm.getTokenAt(cur);const word=token.string.slice(0,cur.ch-token.start);let list=suggestions.filter(w=>w.toLowerCase().startsWith(word.toLowerCase())&&w!==word).map(w=>({text:w,displayText:w}));if(!word)list=suggestions.slice(0,18).map(w=>({text:w,displayText:w}));return {list:list,from:CodeMirror.Pos(cur.line,token.start),to:CodeMirror.Pos(cur.line,cur.ch)};}
function showProblems(){const code=editor?editor.getValue():"";const problems=[];if(currentPath&&ext(currentPath)==="java"&&code.includes("public class")&&!code.includes("{"))problems.push("Missing class body.");$("problemCount").textContent=problems.length;$("panelContent").innerHTML=problems.length?problems.map(x=>'<div class="output-line">⚠ '+x+"</div>").join(""):'<div class="problem-empty">✓ No basic syntax issues detected in the current file.</div>';}
function save(){if(editor&&currentPath)project.files[currentPath]=editor.getValue();persist();toast("Project saved in this browser");}
function init(){
 editor=CodeMirror($("editorHost"),{value:project.files[currentPath],mode:modeFor(currentPath),theme:"material-darker",lineNumbers:true,indentUnit:4,tabSize:4,autoCloseBrackets:true,matchBrackets:true,styleActiveLine:true,extraKeys:{"Ctrl-S":save,"Cmd-S":save,"Ctrl-Space":"autocomplete","Tab":cm=>{if(cm.somethingSelected())cm.indentSelection("add");else cm.replaceSelection("    ","end");}}});
 editor.getWrapperElement().style.height="100%";
 editor.on("change",()=>{markDirty();showProblems();});
 editor.on("cursorActivity",()=>{const c=editor.getCursor();$("cursorPos").textContent="Ln "+(c.line+1)+", Col "+(c.ch+1);});
 editor.on("inputRead",(cm,change)=>{if(change.text.join("").match(/[a-zA-Z.@]/)&&!cm.state.completionActive)cm.showHint({hint:completion,completeSingle:false});});
 renderTree();renderTabs();showProblems();
}
function addFile(path,content){if(!path)return;if(!path.includes("."))path+=".java";if(project.files[path]!==undefined){toast("That file already exists");return;}project.files[path]=content||"";openFile(path);markDirty();renderTree();toast("Created "+path);}
function showModal(title,description,placeholder,action){$("modalTitle").textContent=title;$("modalBody").innerHTML="<p>"+description+"</p>";const input=document.createElement("input");input.placeholder=placeholder;$("modalBody").appendChild(input);const btn=document.createElement("button");btn.className="primary";btn.textContent="Create";$("modalBody").appendChild(btn);$("modal").hidden=false;input.focus();btn.onclick=()=>{action(input.value);$("modal").hidden=true;};}
$("modalClose").onclick=()=>$("modal").hidden=true;
$("addFileBtn").onclick=()=>showModal("Create a new file","Enter a project-relative path.","src/main/java/com/example/mod/NewItem.java",p=>addFile(p,""));
$("addFolderBtn").onclick=()=>showModal("Create a Java class","Choose a class name.","MyNewFeature",n=>{const name=n.replace(/[^\w]/g,"");if(name)addFile("src/main/java/com/example/mod/"+name+".java","package com.example.mod;\n\npublic class "+name+" {\n    // Add your mod feature here\n}\n");});
["homeCreateProject","homeEmptyCreate","homeNewProject"].forEach(id=>{const el=$(id);if(el)el.onclick=()=>$("newProjectBtn").click();});\n$("newProjectBtn").onclick=()=>showModal("Create a new mod project","Start a fresh Fabric starter workspace.","My New Mod",n=>{const mod=(n||"newmod").toLowerCase().replace(/[^a-z0-9_]/g,"");project={name:n||"New Mod",files:Object.assign({},starter)};document.body.classList.add("in-studio");Object.keys(project.files).forEach(p=>{project.files[p]=project.files[p].replaceAll("My First Mod",n||"New Mod").replaceAll("myfirstmod",mod);});$("projectName").textContent=project.name;$("treeProjectName").textContent=project.name.toUpperCase();currentPath=Object.keys(project.files)[0];dirty=false;openFile(currentPath);persist();});
$("saveBtn").onclick=save;
$("downloadBtn").onclick=()=>{if(!currentPath)return;const blob=new Blob([editor.getValue()],{type:"text/plain"});const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download=currentPath.split("/").pop();a.click();URL.revokeObjectURL(a.href);toast("Downloaded "+a.download);};
function showPanel(which){document.querySelectorAll(".panel-tabs button[data-panel]").forEach(b=>b.classList.toggle("selected",b.dataset.panel===which));const c=$("panelContent");if(which==="problems")showProblems();else if(which==="output")c.innerHTML='<div class="output-line">Ready. Select Build JAR to inspect the current build status.</div>';else if(which==="terminal")c.innerHTML='<div class="output-line">This browser editor does not run Gradle commands.</div><div class="output-line">Connect a build service to compile .jar files.</div>';else c.innerHTML='<div class="output-line">Fabric API quick reference</div><div class="output-line">ModInitializer · onInitialize() · Registry.register() · Identifier.of() · Item.Settings · Block.Settings</div><div class="output-line">Use Ctrl + Space for code suggestions.</div>';}
document.querySelectorAll(".panel-tabs button[data-panel]").forEach(b=>b.onclick=()=>showPanel(b.dataset.panel));
$("closePanel").onclick=()=>{$("panelContent").parentElement.style.display=$("panelContent").parentElement.style.display==="none"?"flex":"none";};
$("buildBtn").onclick=()=>{showPanel("output");$("panelContent").innerHTML='<div class="output-line">ModStudio build system</div><div class="output-line">A real Minecraft .jar requires a Gradle build runner connected to this workspace.</div><div class="output-line" style="color:#e6b86a">Build runner not connected — no JAR has been generated.</div>';toast("JAR build runner is not connected yet");};
$("openExample").onclick=()=>openFile("src/main/java/com/example/mod/ExampleMod.java");
$("modName").onchange=()=>{project.modName=$("modName").value;markDirty();};
$("modId").onchange=()=>{project.modId=$("modId").value;markDirty();};
$("loader").onchange=()=>toast("Loader selected: "+$("loader").value+" (starter template currently Fabric)");
$("mcVersion").onchange=()=>toast("Minecraft target: "+$("mcVersion").value);
$("collapseExplorer").onclick=()=>document.querySelector(".workspace").classList.toggle("hidden-explorer");
$("searchActivity").onclick=()=>showModal("Search workspace","Find text in project files.","Search term",q=>{const hits=Object.entries(project.files).filter(pair=>pair[1].toLowerCase().includes(q.toLowerCase()));$("panelContent").innerHTML=hits.map(pair=>'<div class="output-line">'+pair[0]+"</div>").join("")||"No matches";showPanel("output");});
$("projectName").textContent=project.name;$("treeProjectName").textContent=project.name.toUpperCase();if(project.modName)$("modName").value=project.modName;if(project.modId)$("modId").value=project.modId;
init();window.addEventListener("beforeunload",e=>{if(dirty){e.preventDefault();e.returnValue="";}});
})();