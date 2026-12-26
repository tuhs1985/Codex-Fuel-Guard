// One artifact shared by the four native qualification targets.
import fs from 'node:fs';
import path from 'node:path';
import {targetFor} from './targets.mjs';

const windows=targetFor('windows-x64'),mac=targetFor('macos-arm64');
const linux=targetFor('linux-x64'),arm=targetFor('linux-arm64');
const pairs=[windows,mac,linux,arm].map(t=>t.os+'-'+t.arch);
const supported=JSON.stringify(pairs);

export const universal={
  label:'Universal build for Windows x64, macOS arm64 and Linux x64/arm64',
  commands(advisories){
    const flags=advisories?' --advisories':'';
    // Leave the root in the environment. Codex interpolates braced placeholders
    // into shell source before execution, even inside double quotes.
    return {
      command:'case "$PLUGIN_ROOT" in /*) ;; *) exit 1 ;; esac; exec /bin/sh "$PLUGIN_ROOT/launch.sh"'+flags,
      commandWindows:[
        '$ErrorActionPreference="Stop"',
        '$env:NODE_OPTIONS=$null','$env:NODE_PATH=$null',
        'if ($env:ProgramFiles -notmatch "^[A-Za-z]:[\\\\/]" -or $env:PLUGIN_ROOT -notmatch "^[A-Za-z]:[\\\\/]") { throw "Absolute Fuel Guard runtime paths required" }',
        '$node=Join-Path $env:ProgramFiles "nodejs\\node.exe"',
        'if (!(Test-Path -LiteralPath $node -PathType Leaf) -or (Get-Item -LiteralPath $node).VersionInfo.FileMajorPart -lt 24) { throw "Fuel Guard requires standard Windows Node.js 24" }',
        '& $node --disable-warning=ExperimentalWarning "$env:PLUGIN_ROOT/plugin.mjs"'+flags,
        'exit $LASTEXITCODE'
      ].join('; ')
    };
  }
};

function launcher(){
  const linuxNodes=[...new Set([...linux.nodes,...arm.nodes])];
  return `#!/bin/sh
set -eu
case "$0" in /*) ;; *) echo "Use an absolute Fuel Guard path" >&2; exit 1;; esac
root=${'${0%/*}'}
unset NODE_OPTIONS NODE_PATH
case "$(/usr/bin/uname -s)" in
  Darwin) nodes='${mac.nodes.join(' ')}' ;;
  Linux) nodes='${linuxNodes.join(' ')}' ;;
  *) echo "Unsupported Fuel Guard host" >&2; exit 1 ;;
esac
for node in $nodes; do
  if [ -f "$node" ] && [ -x "$node" ] && "$node" -e 'process.exit(Number(process.versions.node.split(".")[0]) >= 24 && ${supported}.includes(process.platform+"-"+process.arch) ? 0 : 1)' </dev/null 2>/dev/null; then
    exec "$node" --disable-warning=ExperimentalWarning "$root/plugin.mjs" "$@"
  fi
done
echo "Fuel Guard requires native Node.js 24 in $nodes" >&2
exit 1
`;
}

export function adaptUniversal(plugin){
  const entry=path.join(plugin,'plugin.mjs');
  const guard=`if(!${supported}.includes(process.platform+'-'+process.arch)){
  console.error("Unsupported Fuel Guard platform or Node architecture");
  process.exit(1);
}\n`;
  fs.writeFileSync(entry,guard+fs.readFileSync(entry,'utf8'));
  fs.writeFileSync(path.join(plugin,'launch.sh'),launcher());
  const skills=path.join(plugin,'skills');
  for(const name of fs.readdirSync(skills)){
    const file=path.join(skills,name,'SKILL.md');
    const original=fs.readFileSync(file,'utf8');
    const intro=original.match(/^On Windows set .+$/m)?.[0];
    const calls=original.match(/& \$node \$entry/g)?.length;
    if(!intro||!calls)throw Error('Unrecognized skill '+name);
    const text=original.replace(intro,()=>[
      'Choose only the command for the current host. Stop on an unsupported host.',
      'Windows x64 only. Use a fresh PowerShell process with NODE_OPTIONS and NODE_PATH unset. '+intro,
      'On macOS arm64 and Linux x64/arm64 set `entry` to the absolute path of [the packaged launcher](../../launch.sh) relative to this installed skill. Use the current Codex profile and native Node.js 24. Never resolve from the project.'
    ].join('\n\n')).replace(/`& \$node \$entry ([^`\n]+)`/g,
      (cmd,args)=>cmd+' on Windows or `/bin/sh "$entry" '+args+'` on macOS/Linux')
      .replaceAll('ordinary Windows','a local terminal').replaceAll('ordinary PowerShell','local terminal');
    if(text.split('/bin/sh "$entry" ').length!==calls+1)throw Error('Unpaired command in '+name);
    fs.writeFileSync(file,text);
  }
}
