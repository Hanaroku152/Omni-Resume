$ErrorActionPreference = 'Stop'
Push-Location -LiteralPath (Split-Path -Parent $PSScriptRoot)
try {
  npm.cmd run build
  if ($LASTEXITCODE -ne 0) { throw 'Production build failed.' }
  Add-Type -AssemblyName System.IO.Compression.FileSystem
  $root = (Resolve-Path -LiteralPath 'dist').Path
  $out = New-Item -ItemType Directory -Force -Path 'release'
  $name = 'omni-resume-site-' + (Get-Date -Format 'yyyyMMdd-HHmmss') + '.zip'
  $zip = Join-Path $out.FullName $name
  [System.IO.Compression.ZipFile]::CreateFromDirectory($root, $zip)
  $package = [System.IO.Compression.ZipFile]::OpenRead($zip)
  try {
    $entries = $package.Entries.FullName -replace '\\','/'
    foreach ($file in @('index.html', 'marks/index.json', 'crests/index.json', 'licenses/LICENSE.md', 'privacy.md')) {
      if ($entries -notcontains $file) { throw "Missing file $file" }
    }
    if ($entries -match '(^|/)(resumes|resume-backups|node_modules|test-results|[.]git)(/|$)') { throw 'Unexpected directory in release' }
    Write-Output "$($entries.Count) files in $zip"
  } finally { $package.Dispose() }
  $hash = (Get-FileHash -Algorithm SHA256 -LiteralPath $zip).Hash.ToLowerInvariant()
  "$hash  $name" | Set-Content -LiteralPath ($zip + '.sha256') -Encoding ascii
  Write-Output $hash
} finally { Pop-Location }
