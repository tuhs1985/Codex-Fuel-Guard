# Explicit build-time acquisition only. Never included in plugin packages.
param([Parameter(Mandatory=$true)][string]$Gpgv)
$ErrorActionPreference='Stop'
$version='24.24.0'
$pin=Get-Content -Raw -LiteralPath (Join-Path $PSScriptRoot 'runtime-pins.json') | ConvertFrom-Json
$dir=Join-Path (Split-Path $PSScriptRoot) '.local/runtime-0711'
New-Item -ItemType Directory -Force -Path $dir | Out-Null
function Get-NodeReleaseInput([string]$url,[string]$file){
    Invoke-WebRequest -UseBasicParsing -Uri $url -OutFile (Join-Path $dir $file)
}
Push-Location $dir
try{
    $base="https://nodejs.org/dist/v$version"
    Get-NodeReleaseInput "$base/SHASUMS256.txt.asc" 'SHASUMS256.txt.asc'
    Get-NodeReleaseInput 'https://github.com/nodejs/release-keys/raw/HEAD/gpg/pubring.kbx' 'pubring.kbx'
    $result=& $Gpgv --keyring ./pubring.kbx --status-fd 1 ./SHASUMS256.txt.asc
    if($LASTEXITCODE -or !($result -match '^\[GNUPG:\] VALIDSIG 5BE8A3F6C8A5C01D106C0AD820B1A390B168D356 ')){throw 'Unverified release signature'}
    $signed=Get-Content -LiteralPath SHASUMS256.txt.asc
    foreach($item in $pin.PSObject.Properties.Value){
        $file=$item.archive
        if($signed -cnotcontains "$($item.archiveHash)  $file"){throw "Missing signed checksum for $file"}
        if(!(Test-Path -LiteralPath $file)){Get-NodeReleaseInput "$base/$file" $file}
        if((Get-FileHash -LiteralPath $file).Hash -ne $item.archiveHash){throw "Corrupt archive $file"}
        $root=$file -replace '\.(zip|tar.gz|tar.xz)$',''
        $binary=if($file.EndsWith('.zip')){'node.exe'}else{'bin/node'}
        tar.exe -xf $file "$root/$binary" "$root/LICENSE"
        if($LASTEXITCODE -or (Get-FileHash "$root/$binary").Hash -ne $item.binary -or
           (Get-FileHash "$root/LICENSE").Hash -ne $item.license){throw "Unverified contents $file"}
        if($binary -eq 'node.exe'){
            $sig=Get-AuthenticodeSignature "$root/$binary"
            if($sig.Status -ne 'Valid' -or $sig.SignerCertificate.Subject -notmatch '^CN=OpenJS Foundation,'){throw 'Unverified Windows publisher'}
        }
        Write-Output "Verified $file"
    }
}finally{Pop-Location}
