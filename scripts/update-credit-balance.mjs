// Update the existing installation only. Explorer's existing Startup launcher can
// supply the ordinary Windows context when a Codex tool cannot launch a daemon.
import fs from "node:fs";
import path from "node:path";
import {fileURLToPath} from "node:url";
import {execFileSync} from "node:child_process";
import {request} from "../src/ipc.mjs";
import {readJson} from "../src/storage.mjs";
import {ensureStarted,taskContext} from "../src/lifecycle.mjs";
const viaStartup=process.argv.includes("--via-startup");
if(taskContext()&&!viaStartup)throw Error("Run in ordinary Windows PowerShell, or use the verified existing Windows Startup launcher.");
const root=path.resolve("C:/AI/Projects/.codex-fuel-guard-rober");
const manifest=readJson(path.join(root,"install-manifest.json"),null);
if(manifest?.root!==root)throw Error("Canonical installation manifest required.");
const entry=path.join(root,"app/src/cli.mjs");
const source=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"../src");
const names=["credits.mjs","core.mjs","cli.mjs","daemon.mjs","install.mjs"];
const quote=x=>"'"+x.replaceAll("'","''")+"'";
const ps=script=>execFileSync("powershell.exe",["-NoProfile","-NonInteractive","-Command",script],{windowsHide:true,encoding:"utf8"}).trim();
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const protectedFiles=[manifest.agents,manifest.hooks,manifest.launcher,manifest.bridge,path.join(manifest.codexHome,"config.toml"),path.join(root,"config.json"),path.join(root,"ipc-token"),path.join(root,"endpoint.json")];
const protectedBytes=new Map(protectedFiles.filter(Boolean).map(file=>[file,fs.readFileSync(file)]));
const old=await request("status",{},root);
if(old.installation!==root)throw Error("Listener installation mismatch; no change made.");
const command=ps(`(Get-CimInstance Win32_Process -Filter 'ProcessId=${Number(old.pid)}').CommandLine`);
if(!command.toLowerCase().includes(entry.toLowerCase())||!command.endsWith(" daemon"))throw Error("Listener process ownership check failed.");
const backup=path.join(root,"backups",`credit-balance-${Date.now()}`);
fs.mkdirSync(backup,{recursive:true});
const before=new Map(names.map(name=>{const file=path.join(root,"app/src",name);return [name,fs.existsSync(file)?fs.readFileSync(file):null];}));
const next=new Map(names.map(name=>[name,fs.readFileSync(path.join(source,name))]));
for(const [name,bytes] of before)if(bytes)fs.writeFileSync(path.join(backup,name),bytes);
fs.writeFileSync(path.join(backup,"rollback.json"),JSON.stringify({root,names,previouslyAbsent:[...before].filter(([,bytes])=>bytes===null).map(([name])=>name)},null,2));
if(viaStartup){
  const startup=fs.readFileSync(manifest.launcher,"utf8");
  if(!startup.startsWith("' Codex Fuel Guard owned startup")||!startup.includes(entry))throw Error("Existing Startup entry is not the canonical owned launcher.");
  // Prove shell context before stopping anything. No secret environment values.
  const probe=path.join(backup,"windows-context-probe.ps1"),result=path.join(backup,"windows-context.json");
  fs.writeFileSync(probe,`[IO.File]::WriteAllText(${quote(result)}, (@{user=[Security.Principal.WindowsIdentity]::GetCurrent().Name;threadIdPresent=[bool]$env:CODEX_THREAD_ID} | ConvertTo-Json))`);
  ps(`(New-Object -ComObject Shell.Application).ShellExecute('powershell.exe', ${quote(`-NoProfile -NonInteractive -ExecutionPolicy Bypass -File "${probe}"`)}, '', 'open', 0)`);
  for(let i=0;i<100&&!fs.existsSync(result);i++)await delay(100);
  const context=readJson(result,null);
  if(!context || context.threadIdPresent || /codexsandbox/i.test(context.user||""))throw Error("Windows shell context could not be verified; existing daemon was left running. Run this script from ordinary Windows without --via-startup.");
}
async function launch(){
  if(viaStartup)ps(`(New-Object -ComObject Shell.Application).ShellExecute(${quote(manifest.launcher)}, '', '', 'open', 0)`);
  else await ensureStarted({dir:root,entry});
  for(let i=0;i<60;i++){
    try{const status=await request("status",{},root);if(status.health==="ready"&&!status.stale)return status;}catch(e){if(e.code!=="ECONNREFUSED")throw e;}
    await delay(500);
  }
  throw Error("Updated Windows daemon did not become healthy; inspect startup.log.");
}
let stopped=false;
try{
  await request("stop",{},root);stopped=true;await delay(600);
  for(const [name,bytes] of next)fs.writeFileSync(path.join(root,"app/src",name),bytes);
  const status=await launch();
  if(!Array.isArray(status.credits)||status.creditStep!==25)throw Error("Wrong runtime reported after restart.");
  for(const [file,bytes] of protectedBytes)if(!fs.readFileSync(file).equals(bytes))throw Error(`Protected integration changed: ${file}`);
  console.log(JSON.stringify({updated:names,installation:root,pid:status.pid,health:status.health,credits:status.credits,creditStep:status.creditStep,integrationUnchanged:true,rollbackModules:backup},null,2));
}catch(error){
  if(stopped){
    try{const current=await request("status",{},root);if(current.installation===root)await request("stop",{},root);}catch{}
    await delay(600);
    for(const [name,bytes] of before){const file=path.join(root,"app/src",name);if(bytes===null){if(fs.existsSync(file))fs.unlinkSync(file);}else fs.writeFileSync(file,bytes);}
    await launch();
  }
  throw error;
}
