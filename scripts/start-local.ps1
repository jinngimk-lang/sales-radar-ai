param([string]$CredentialFile, [switch]$Backend, [switch]$NoBrowser, [int]$Port=4173)
$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath (Split-Path $PSScriptRoot -Parent)
if (-not (Get-Command node.exe -ErrorAction SilentlyContinue)) { throw 'Install Node.js 24 first.' }
if ([int](node.exe -p "process.versions.node.split('.')[0]") -lt 22) { throw 'Use Node.js 24 for the local workspace.' }
if ($Backend) { Set-Location backend }
if (-not (Test-Path -LiteralPath 'node_modules')) {
  npm.cmd ci --no-audit --no-fund
  if ($LASTEXITCODE -ne 0) { throw 'Dependency install failed.' }
}
if (-not $Backend -and -not (Test-Path -LiteralPath 'dist/index.html')) {
  npm.cmd run build
  if ($LASTEXITCODE -ne 0) { throw 'Build failed.' }
}
if ($CredentialFile -and (Test-Path -LiteralPath $CredentialFile)) {
  Import-Module "$PSHOME\Modules\Microsoft.PowerShell.Security\Microsoft.PowerShell.Security.psd1"
  $protected = Get-Content -Raw -LiteralPath $CredentialFile | ConvertTo-SecureString
  $env:SKILLROUTER_API_KEY = [System.Net.NetworkCredential]::new('', $protected).Password
}
if ($env:SKILLROUTER_API_KEY) {
  $env:AI_PROVIDER = 'skillrouter'
  Write-Host 'Product planning: SkillRouter / aragonclaude-flash'
}
if ($Backend) { npm.cmd run dev; exit $LASTEXITCODE }
$env:TRADE_STANDALONE = '1'
$options = @('node_modules/vite/bin/vite.js', 'preview', '--config', 'vite.config.ts', '--host', '127.0.0.1', '--port', "$Port", '--strictPort')
if (-not $NoBrowser) { $options += @('--open','/app/home') }
Write-Host "Open http://127.0.0.1:$Port/app/home  |  Ctrl+C to stop"
node.exe @options
exit $LASTEXITCODE
