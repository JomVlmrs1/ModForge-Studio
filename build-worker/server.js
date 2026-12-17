'use strict';
const express = require('express');
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { spawn } = require('child_process');
const app = express();
const PORT = Number(process.env.PORT || 8080);
const MAX_FILES = 80, MAX_FILE_BYTES = 2 * 1024 * 1024, MAX_TOTAL_BYTES = 14 * 1024 * 1024;
const BUILD_TIMEOUT_MS = 240000, JOB_TTL_MS = 15 * 60 * 1000;
const ALLOWED_ORIGINS = new Set(['https://modforge-studio-ss8e.hatchable.site','https://jomvlmrs1.github.io']);
const jobs = new Map();
let activeBuilds = 0;
app.disable('x-powered-by');
app.use((req,res,next) => {
  const origin=req.headers.origin;
  if(origin && ALLOWED_ORIGINS.has(origin)){res.setHeader('Access-Control-Allow-Origin',origin);res.setHeader('Vary','Origin');}
  res.setHeader('Access-Control-Allow-Methods','GET,POST,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers','Content-Type');
  if(req.method==='OPTIONS') return res.sendStatus(204);
  next();
});
app.use(express.json({limit:'18mb',strict:true}));
function authorized(req,res,next){
  const expected=process.env.MODFORGE_BUILD_TOKEN||'';
  const supplied=String(req.headers['x-modforge-token']||'');
  if(!expected || supplied.length!==expected.length || !crypto.timingSafeEqual(Buffer.from(supplied),Buffer.from(expected)))
    return res.status(401).json({error:'Build service authorization failed.'});
  next();
}
app.get('/health',(_req,res)=>res.json({ok:true,service:'modforge-java-build-worker',activeBuilds,queue:jobs.size}));
function safePath(input){
  const value=String(input||'').replace(/\\/g,'/');
  if(!value||value.startsWith('/')||value.includes('\0'))return null;
  const parts=value.split('/');
  if(parts.some(p=>!p||p==='.'||p==='..'))return null;
  if(parts[0]==='.git'||parts[0]==='.gradle')return null;
  return parts.join(path.sep);
}
function writeProjectFile(root,filePath,content){
  const rel=safePath(filePath);
  if(!rel||typeof content!=='string')throw new Error('Unsafe or invalid project file path: '+String(filePath).slice(0,120));
  const data=Buffer.from(content,'utf8');
  if(data.length>MAX_FILE_BYTES)throw new Error('A project file exceeds the 2 MB limit.');
  const target=path.join(root,rel);fs.mkdirSync(path.dirname(target),{recursive:true});fs.writeFileSync(target,data,{flag:'wx'});
}
function runGradle(cwd){
  return new Promise((resolve,reject)=>{
    const child=spawn('gradle',['build','--no-daemon','--stacktrace','--max-workers=2'],{
      cwd,env:{PATH:process.env.PATH||'/usr/bin:/bin',JAVA_HOME:process.env.JAVA_HOME||'',HOME:'/tmp',GRADLE_USER_HOME:'/tmp/gradle-cache',LANG:'C.UTF-8'},stdio:['ignore','pipe','pipe']
    });
    let output='';const collect=c=>{output+=c.toString();if(output.length>100000)output=output.slice(-100000);};
    child.stdout.on('data',collect);child.stderr.on('data',collect);
    const timer=setTimeout(()=>{child.kill('SIGKILL');reject(new Error('Gradle build exceeded the 4-minute time limit.\n'+output.slice(-12000)));},BUILD_TIMEOUT_MS);
    child.on('error',e=>{clearTimeout(timer);reject(new Error('Could not start Gradle: '+e.message));});
    child.on('close',code=>{clearTimeout(timer);if(code===0)resolve(output);else reject(new Error('Gradle build failed (exit '+code+').\n'+output.slice(-16000)));});
  });
}
async function executeBuild(job,body){
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'modforge-build-'));job.root=root;
  try{
    for(const f of body.files)writeProjectFile(root,f.path,f.content);
    for(const a of body.assets||[]){
      const rel=safePath(a.path),bytes=Buffer.from(a.base64.replace(/^data:[^,]*,/,'').replace(/\s/g,''),'base64');
      if(bytes.length>MAX_FILE_BYTES)throw new Error('An asset exceeds the 2 MB limit.');
      const target=path.join(root,rel);fs.mkdirSync(path.dirname(target),{recursive:true});fs.writeFileSync(target,bytes,{flag:'wx'});
    }
    const log=await runGradle(root),libs=path.join(root,'build','libs');
    const jars=fs.existsSync(libs)?fs.readdirSync(libs).filter(n=>n.endsWith('.jar')&&!/(sources|javadoc|dev)\.jar$/i.test(n))
      .map(n=>({name:n,full:path.join(libs,n),size:fs.statSync(path.join(libs,n)).size})).filter(x=>x.size>0).sort((a,b)=>a.name.length-b.name.length):[];
    if(!jars.length)throw new Error('Gradle completed but did not produce an installable JAR in build/libs.\n'+log.slice(-10000));
    job.jar=jars[0].full;job.filename=path.basename(jars[0].name).replace(/["\\\r\n]/g,'_');job.log=log.slice(-5000);job.status='succeeded';job.finishedAt=Date.now();
  }catch(e){job.status='failed';job.error=String(e&&e.message||e).slice(0,18000);job.finishedAt=Date.now();}
  finally{activeBuilds--;if(job.status!=='succeeded'){fs.rmSync(root,{recursive:true,force:true});job.root=null;}}
}
app.post('/build',authorized,(req,res)=>{
  const body=req.body||{},files=Array.isArray(body.files)?body.files:[],assets=Array.isArray(body.assets)?body.assets:[];
  if(activeBuilds>=2)return res.status(429).json({error:'The build queue is full. Wait for another build to finish and retry.'});
  if(!files.length||files.length>MAX_FILES)return res.status(400).json({error:'The project must contain between 1 and 80 source files.'});
  if(!['Fabric','Forge','NeoForge','Quilt'].includes(String(body.loader)))return res.status(400).json({error:'Unsupported Minecraft mod loader.'});
  if(!/^[a-z][a-z0-9_]{1,47}$/.test(String(body.modId||'')))return res.status(400).json({error:'Invalid mod ID.'});
  let total=0;
  for(const f of files){if(!f||typeof f.content!=='string'||!safePath(f.path))return res.status(400).json({error:'A source file has an invalid path or content.'});total+=Buffer.byteLength(f.content);}
  for(const a of assets){if(!a||typeof a.path!=='string'||typeof a.base64!=='string'||!safePath(a.path))return res.status(400).json({error:'An asset has an invalid path or content.'});total+=Math.floor(a.base64.length*.75);}
  if(total>MAX_TOTAL_BYTES)return res.status(413).json({error:'The project exceeds the 14 MB build upload limit.'});
  if(!files.some(f=>/^(build\.gradle|build\.gradle\.kts)$/.test(f.path))||!files.some(f=>/^(settings\.gradle|settings\.gradle\.kts)$/.test(f.path)))
    return res.status(400).json({error:'Generated source is missing build.gradle and settings.gradle. Regenerate the Java project before building.'});
  const id=crypto.randomUUID(),job={id,status:'queued',createdAt:Date.now(),loader:String(body.loader),minecraftVersion:String(body.minecraftVersion||'')};
  jobs.set(id,job);activeBuilds++;job.status='building';res.status(202).json({jobId:id,status:job.status});
  executeBuild(job,body);
  setTimeout(()=>{const old=jobs.get(id);if(old){if(old.root)fs.rmSync(old.root,{recursive:true,force:true});jobs.delete(id);}},JOB_TTL_MS).unref();
});
app.get('/build/:id',authorized,(req,res)=>{
  const job=jobs.get(req.params.id);if(!job)return res.status(404).json({error:'Build job not found or expired.'});
  res.json({jobId:job.id,status:job.status,loader:job.loader,minecraftVersion:job.minecraftVersion,error:job.error||null,filename:job.filename||null});
});
app.get('/build/:id/download',authorized,(req,res)=>{
  const job=jobs.get(req.params.id);
  if(!job)return res.status(404).json({error:'Build job not found or expired.'});
  if(job.status!=='succeeded'||!job.jar||!fs.existsSync(job.jar))return res.status(409).json({error:'The JAR is not ready yet.'});
  res.setHeader('Content-Type','application/java-archive');res.setHeader('Content-Disposition','attachment; filename="'+job.filename+'"');
  res.setHeader('X-ModForge-Build','success');res.setHeader('X-ModForge-Loader',job.loader);res.setHeader('X-ModForge-Minecraft-Version',job.minecraftVersion);
  res.sendFile(job.jar);
});
app.listen(PORT,'0.0.0.0',()=>console.log('ModForge Java build worker listening on '+PORT));
