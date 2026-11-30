$ErrorActionPreference = 'Stop'

$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

$vistaDir = Join-Path $root 'public\Vista'
$dirs = @('files', 'lib', 'locale', 'media', 'skin')
$files = @('index.htm', 'script.js', 'script_general.js', 'script_mobile.js', 'socialThumbnail.jpg', 'thumbnail.png')

$hasRootExport = ($dirs + $files) | Where-Object { Test-Path (Join-Path $root $_) }
if ($hasRootExport.Count -gt 0) {
    Write-Host "Memindahkan hasil publish dari root ke public\Vista\..."
    foreach ($d in $dirs) {
        $src = Join-Path $root $d
        $dest = Join-Path $vistaDir $d
        if (Test-Path $src) {
            if (Test-Path $dest) { Remove-Item -Path $dest -Recurse -Force }
            Move-Item -Path $src -Destination $dest -Force
        }
    }
    foreach ($f in $files) {
        $src = Join-Path $root $f
        $dest = Join-Path $vistaDir $f
        if (Test-Path $src) {
            Move-Item -Path $src -Destination $dest -Force
        }
    }
} else {
    Write-Host "Tidak ada file publish di root; memeriksa langsung isi public\Vista\..."
}

$indexHtm = Join-Path $vistaDir 'index.htm'
if (-not (Test-Path $indexHtm)) {
    throw "public\Vista\index.htm tidak ditemukan."
}

$htmContent = Get-Content $indexHtm -Raw -Encoding UTF8
$htmUpdated = $htmContent -replace 'KIJB[-\s]*2025(?:\s*\(Duplicated\))*', 'KIJB 2026' -replace 'KIJB[-\s]*2026(?:\s*\(Duplicated\))+', 'KIJB 2026'
if ($htmUpdated -notmatch 'custom\.css') {
    $htmUpdated = $htmUpdated -replace '</head>', "    <link rel=`"stylesheet`" href=`"custom.css?v=20261129s`"/>`r`n    <script defer src=`"custom.js?v=20261129s`"></script>`r`n</head>"
}
if ($htmUpdated -ne $htmContent) {
    [System.IO.File]::WriteAllText($indexHtm, $htmUpdated, (New-Object System.Text.UTF8Encoding($false)))
    Write-Host "Menyeragamkan judul KIJB 2026 dan custom.css/js di public\Vista\index.htm"
}

$indexHtml = Join-Path $vistaDir 'index.html'
if (Test-Path $indexHtml) {
    $htmlContent = Get-Content $indexHtml -Raw -Encoding UTF8
    $htmlUpdated = $htmlContent -replace 'KIJB[-\s]*2025(?:\s*\(Duplicated\))*', 'KIJB 2026' -replace 'KIJB[-\s]*2026(?:\s*\(Duplicated\))+', 'KIJB 2026'
    if ($htmUpdated -match 'script\.js\?v=(\d+)') {
        $ver = $Matches[1]
        $htmlUpdated = $htmlUpdated -replace '(?<!custom\.(?:css|js))\?v=\d+', "?v=$ver"
    }
    if ($htmUpdated -match 'media/(panorama_[^/]+)/') {
        $pano = $Matches[1]
        $htmlUpdated = $htmlUpdated -replace 'media/panorama_[^/]+/', "media/$pano/"
    }
    if ($htmlUpdated -ne $htmlContent) {
        [System.IO.File]::WriteAllText($indexHtml, $htmlUpdated, (New-Object System.Text.UTF8Encoding($false)))
        Write-Host "Menyamakan judul KIJB 2026, ?v=$ver, dan preload panorama di public\Vista\index.html"
    }
}

$localeEn = Join-Path $vistaDir 'locale\en.txt'
if (Test-Path $localeEn) {
    $enContent = Get-Content $localeEn -Raw -Encoding UTF8
    $enUpdated = $enContent -replace '(?m)^tour\.name\s*=[^\r\n]*', 'tour.name = KIJB 2026'
    $enUpdated = $enUpdated -replace '(?m)^(WebFrame_[^\r\n]*\.url\s*=\s*)(?:https?://[^/\s]+/)?(document/[^\r\n#?]+\.pdf)(?:[^\r\n]*)?$', '$1lib/pdfjs/web/viewer.html?file=../../../$2#page=1&zoom=page-width&pagemode=none'
    if ($enUpdated -ne $enContent) {
        [System.IO.File]::WriteAllText($localeEn, $enUpdated, (New-Object System.Text.UTF8Encoding($false)))
        Write-Host "Menyeragamkan tour.name menjadi KIJB 2026 dan PDF WebFrame di public\Vista\locale\en.txt"
    }
}

Write-Host "Memverifikasi integritas hash SHA-256 (tanpa mengubah script_general.js / script_mobile.js)..."
$verifyJs = @'
const fs = require("fs");
const crypto = require("crypto");
const vm = require("vm");
function h(k) {
  const e = Array.isArray(k) ? "array" : k === null ? "null" : typeof k;
  switch (e) {
    case "array": return "[" + k.map(h).join(",") + "]";
    case "object": return "{" + Object.keys(k).sort().map(b => h(b) + ":" + h(k[b])).join(",") + "}";
    case "boolean": return k ? "true" : "false";
    case "number": return k.toFixed(3);
    case "string": return '"' + k.split('"').join('\\"') + '"';
    case "null": case "undefined": return e;
    case "function": return "<" + e + ">";
  }
  return "";
}
let ok = true;
for (const fn of ["public/Vista/script_general.js", "public/Vista/script_mobile.js"]) {
  let captured;
  const ctx = { TDV: { PlayerAPI: { defineScript: s => { captured = s; } }, Tour: { Script: new Proxy({}, { get: () => function(){} }) } } };
  vm.runInNewContext(fs.readFileSync(fn, "utf8"), ctx);
  const origHash = captured.hash;
  delete captured.hash;
  const calc = crypto.createHash("sha256").update("tdv" + h(captured), "utf8").digest("hex");
  const valid = origHash === calc;
  console.log(`${fn}: watermark=${captured.watermark}, hash_valid=${valid}`);
  if (captured.watermark || !valid) ok = false;
}
process.exit(ok ? 0 : 1);
'@

$verifyJs | node -
if ($LASTEXITCODE -ne 0) {
    throw "Verifikasi hash gagal! Pastikan script_general.js / script_mobile.js tidak dimodifikasi setelah export."
}
Write-Host "Selesai. Siap dijalankan tanpa watermark."
