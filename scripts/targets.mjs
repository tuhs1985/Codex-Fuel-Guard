import fs from 'node:fs';
import path from 'node:path';

export const targets={
  'windows-x64':{os:'win32',arch:'x64',label:'Windows x64'},
  'macos-arm64':{os:'darwin',arch:'arm64',label:'macOS Apple Silicon (experimental)',
    nodes:['/opt/homebrew/opt/node@24/bin/node','/opt/homebrew/bin/node','/usr/local/bin/node']},
  'linux-x64':{os:'linux',arch:'x64',label:'Linux x64 (experimental)',
    nodes:['/usr/local/bin/node','/usr/bin/node']},
  'linux-arm64':{os:'linux',arch:'arm64',label:'Linux ARM64 (experimental)',
    nodes:['/usr/local/bin/node','/usr/bin/node']}
};

export function targetFor(name){
  if(!Object.hasOwn(targets,name))throw Error('Unknown Fuel Guard target');
  return targets[name];
}

export function hookCommand(target,advisories){
  const base=target.nodes?'/bin/sh "${PLUGIN_ROOT}/launch.sh"':
    '$node=Join-Path $env:ProgramFiles "nodejs\\node.exe"; if (!(Test-Path -LiteralPath $node -PathType Leaf) -or (Get-Item -LiteralPath $node).VersionInfo.FileMajorPart -lt 24) { Write-Error "Fuel Guard requires the standard Windows Node.js 24 installation"; exit 1 }; & $node --disable-warning=ExperimentalWarning "${PLUGIN_ROOT}/plugin.mjs"';
  return base+(advisories?' --advisories':'');
}

// The picker need only preserve read permission. Hooks and skills share this file.
export function unixLauncher(target){
  return `#!/bin/sh
set -eu
case "$0" in /*) ;; *) echo "Use an absolute Fuel Guard path" >&2; exit 1;; esac
root=${'${0%/*}'}
unset NODE_OPTIONS NODE_PATH
for node in ${target.nodes.join(' ')}; do
  if [ -f "$node" ] && [ -x "$node" ] && "$node" -e 'process.exit(Number(process.versions.node.split(".")[0]) >= 24 ? 0 : 1)' </dev/null 2>/dev/null; then
    exec "$node" --disable-warning=ExperimentalWarning "$root/plugin.mjs" "$@"
  fi
done
echo "Fuel Guard requires Node.js 24 in ${target.nodes.join(' or ')}" >&2
exit 1
`;
}

export function adaptPackage(plugin,target){
  const entry=path.join(plugin,'plugin.mjs');
  const check=`if(process.platform!==${JSON.stringify(target.os)}||process.arch!==${JSON.stringify(target.arch)}){
  console.error("This Fuel Guard package requires ${target.label}. Choose the package matching your OS and Node architecture.");
  process.exit(1);
}\n`;
  fs.writeFileSync(entry,check+fs.readFileSync(entry,'utf8'));
  if(!target.nodes)return;
  fs.writeFileSync(path.join(plugin,'launch.sh'),unixLauncher(target));
  const skills=path.join(plugin,'skills');
  for(const name of fs.readdirSync(skills)){
    const file=path.join(skills,name,'SKILL.md');
    const text=fs.readFileSync(file,'utf8')
      .replace(/^On Windows set .+$/m,'Set `entry` to the absolute path of [the packaged launcher](../../launch.sh) relative to this installed skill. Use the current Codex profile. Never resolve from the project. Requires Node.js 24 in '+target.nodes.join(' or ')+'.')
      .replaceAll('& $node $entry','/bin/sh "$entry"')
      .replaceAll('PowerShell','terminal').replaceAll('ordinary Windows','a local terminal');
    if(/\$node|ProgramFiles|On Windows/.test(text))throw Error('Unexpected Windows instructions in '+name);
    fs.writeFileSync(file,text);
  }
}
