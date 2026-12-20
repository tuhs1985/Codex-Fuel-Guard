// Qualification builds only. A failed pin never falls through to another executable.
export function unixBundle(os,digest){
  const hash=os==='darwin'?'/usr/bin/shasum -a 256':'/usr/bin/sha256sum';
  return `#!/bin/sh
set -eu
case "$0" in /*) ;; *) echo "Use an absolute Fuel Guard path" >&2; exit 1;; esac
root=${'${0%/*}'}
node="$root/runtime/node"
unset NODE_OPTIONS NODE_PATH
fail() {
  echo "Fuel Guard private runtime $1. Check the package or use the external Node.js 24 picker." >&2
  exit 1
}
[ -f "$node" ] && [ ! -L "$node" ] && [ -x "$node" ] || fail "missing or blocked"
sum=$(${hash} < "$node") || fail "verification failed"
[ "${'${sum%% *}'}" = "${digest}" ] || fail "integrity failure"
exec "$node" --disable-warning=ExperimentalWarning "$root/plugin.mjs" "$@"
`;
}

export function windowsBundle(digest){
  // Same inline check for hook and skill, including systems that disallow .ps1.
  const check=`$ErrorActionPreference='Stop'; $node=Join-Path (Split-Path -LiteralPath $entry) 'runtime\\node.exe'; try { if ([IO.File]::GetAttributes([IO.Path]::GetDirectoryName($node)) -band [IO.FileAttributes]::ReparsePoint) { throw 'link' }; if ([IO.File]::GetAttributes($node) -band [IO.FileAttributes]::ReparsePoint) { throw 'link' }; $sha=[Security.Cryptography.SHA256]::Create(); $file=[IO.File]::OpenRead($node); try { $actual=[BitConverter]::ToString($sha.ComputeHash($file)).Replace('-','') } finally { $file.Dispose(); $sha.Dispose() }; if ($actual -ne '${digest}') { throw 'digest' } } catch { throw 'Fuel Guard private runtime missing, blocked or integrity failure. Use the external Node.js 24 picker.' }; $env:NODE_OPTIONS=$null; $env:NODE_PATH=$null`;
  return {check,command:'$entry="${PLUGIN_ROOT}/plugin.mjs"; '+check+'; & $node --disable-warning=ExperimentalWarning $entry --advisories; exit $LASTEXITCODE'};
}
