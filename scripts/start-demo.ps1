[CmdletBinding()]
param(
    [ValidatePattern('^0x[0-9a-fA-F]{40}$')]
    [string]$WalletAddress,
    [string]$Python = 'python'
)

$ErrorActionPreference = 'Stop'
$repo = Split-Path -Parent $PSScriptRoot
$contracts = Join-Path $repo 'contracts'
$frontend = Join-Path $repo 'frontend'
$venv = Join-Path $repo '.venv'
$venvPython = Join-Path $venv 'Scripts\python.exe'
$logs = Join-Path $venv 'demo-logs'
$node = (Get-Command node.exe).Source
$npm = (Get-Command npm.cmd).Source

function Invoke-Checked($program, $arguments) {
    & $program @arguments
    if ($LASTEXITCODE -ne 0) {
        throw "$program failed with exit code $LASTEXITCODE."
    }
}

function Start-DemoService($name, $port, $program, $arguments, $directory) {
    if (Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue) { return }
    $settings = @{
        FilePath = $program
        ArgumentList = $arguments
        WorkingDirectory = $directory
        WindowStyle = 'Hidden'
        RedirectStandardOutput = Join-Path $logs "$name.out.log"
        RedirectStandardError = Join-Path $logs "$name.err.log"
    }
    Start-Process @settings
}

function Wait-DemoService($name, [scriptblock]$probe) {
    for ($attempt = 0; $attempt -lt 30; $attempt++) {
        try {
            if (& $probe) { return }
        } catch {
            # The service may still be starting.
        }
        Start-Sleep -Seconds 1
    }
    throw "$name did not become ready. Check the logs in $logs and make sure its port is available."
}

if (!(Test-Path -LiteralPath $venvPython)) {
    Invoke-Checked $Python @('-m', 'venv', $venv)
}
New-Item -ItemType Directory -Force -Path $logs | Out-Null

$requirements = Join-Path $repo 'backend\requirements.txt'
$requirementsHash = (Get-FileHash -LiteralPath $requirements).Hash
$marker = Join-Path $venv 'demo-requirements.sha256'
if (!(Test-Path -LiteralPath $marker) -or (Get-Content -LiteralPath $marker -Raw).Trim() -ne $requirementsHash) {
    Invoke-Checked $venvPython @('-m', 'pip', 'install', '-r', $requirements)
    Set-Content -LiteralPath $marker -Value $requirementsHash
}

if (!(Test-Path -LiteralPath (Join-Path $contracts 'node_modules\hardhat\internal\cli\bootstrap.js'))) {
    Invoke-Checked $npm @('--prefix', $contracts, 'ci')
}
if (!(Test-Path -LiteralPath (Join-Path $frontend 'node_modules\vite\bin\vite.js'))) {
    Invoke-Checked $npm @('--prefix', $frontend, 'ci')
}

Start-DemoService 'hardhat' 8545 $node @('node_modules/hardhat/internal/cli/bootstrap.js', 'node', '--hostname', '127.0.0.1') $contracts
Wait-DemoService 'Hardhat' {
    $request = @{
        Uri = 'http://127.0.0.1:8545'
        Method = 'Post'
        ContentType = 'application/json'
        Body = '{"jsonrpc":"2.0","id":1,"method":"web3_clientVersion","params":[]}'
        TimeoutSec = 2
    }
    (Invoke-RestMethod @request).result -match 'hardhat'
}

$previousWallet = $env:MERKLEGUARD_DEMO_WALLET
Push-Location -LiteralPath $contracts
try {
    $env:MERKLEGUARD_DEMO_WALLET = $WalletAddress
    Invoke-Checked $npm @('run', 'demo:local')
} finally {
    $env:MERKLEGUARD_DEMO_WALLET = $previousWallet
    Pop-Location
}

Start-DemoService 'backend' 8000 $venvPython @('-m', 'uvicorn', 'backend.main:app', '--host', '127.0.0.1', '--port', '8000') $repo
Wait-DemoService 'MerkleGuard backend' {
    (Invoke-RestMethod 'http://127.0.0.1:8000/api/health' -TimeoutSec 2).service -eq 'merkleguard-backend'
}

Start-DemoService 'frontend' 5173 $node @('node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', '5173', '--strictPort') $frontend
Wait-DemoService 'MerkleGuard frontend' {
    (Invoke-WebRequest 'http://127.0.0.1:5173/' -UseBasicParsing -TimeoutSec 2).Content -match '<title>MerkleGuard'
}
Wait-DemoService 'Frontend API proxy' {
    (Invoke-RestMethod 'http://127.0.0.1:5173/api/health' -TimeoutSec 2).service -eq 'merkleguard-backend'
}

Write-Host 'MerkleGuard: http://127.0.0.1:5173/'
Write-Host 'Open Bao chung Blockchain and look up bang_diem_k65.csv.'
Write-Host "Logs: $logs"
