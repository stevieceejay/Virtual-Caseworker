[CmdletBinding()]
param(
    [string]$ProjectPath = (Join-Path $PSScriptRoot '..')
)

$ErrorActionPreference = 'Stop'
$project = (Resolve-Path -LiteralPath $ProjectPath).Path
$results = Join-Path $project 'verification-artifacts'
New-Item -ItemType Directory -Force -Path $results | Out-Null

function Get-TestHashes {
    $hashes = @{}
    foreach ($file in Get-ChildItem -LiteralPath (Join-Path $project 'tests') -File -Recurse) {
        $relative = [IO.Path]::GetRelativePath($project, $file.FullName).Replace('\', '/')
        $hashes[$relative] = (Get-FileHash -LiteralPath $file.FullName -Algorithm SHA256).Hash
    }
    return $hashes
}

function Assert-UnchangedTests($Before) {
    $after = Get-TestHashes
    if ((@($Before.Keys | Sort-Object) -join '|') -ne (@($after.Keys | Sort-Object) -join '|')) {
        throw 'Verification changed the test-file inventory.'
    }
    foreach ($name in $Before.Keys) {
        if ($Before[$name] -ne $after[$name]) { throw "Verification changed an existing test: $name" }
    }
}

function Invoke-Gate([string]$Name, [scriptblock]$Action) {
    Write-Output "Checking $Name..."
    & $Action
    if ($LASTEXITCODE -ne 0) { throw "$Name failed with exit code $LASTEXITCODE" }
    Write-Output "PASS: $Name"
}

function Invoke-VisualCheck {
    $node = (Get-Command node -ErrorAction Stop).Source
    $port = Get-Random -Minimum 42000 -Maximum 49000
    $baseUrl = "http://localhost:$port"
    $oldTestMode = $env:VC_UI_TEST_MODE
    $server = $null
    try {
        $env:VC_UI_TEST_MODE = '1'
        $server = Start-Process -FilePath $node -ArgumentList @(
            (Join-Path $project 'node_modules\next\dist\bin\next'), 'start', '--port', "$port"
        ) -WorkingDirectory $project -WindowStyle Hidden -PassThru `
          -RedirectStandardOutput (Join-Path $results 'server-out.log') `
          -RedirectStandardError (Join-Path $results 'server-error.log')
        $ready = $false
        for ($attempt = 0; $attempt -lt 40; $attempt++) {
            if ($server.HasExited) { throw 'Visual-check server exited before it was ready.' }
            try {
                $response = Invoke-WebRequest -Uri "$baseUrl/test-harness/journey" -TimeoutSec 2 -UseBasicParsing
                if ($response.StatusCode -eq 200) { $ready = $true; break }
            } catch { Start-Sleep -Milliseconds 500 }
        }
        if (-not $ready) { throw 'Visual-check server did not become ready.' }
        & $node (Join-Path $PSScriptRoot 'Capture-UI.mjs') $baseUrl $results
        if ($LASTEXITCODE -ne 0) { throw "Visual browser check failed with exit code $LASTEXITCODE" }
    } finally {
        if ($server -and -not $server.HasExited) { Stop-Process -Id $server.Id -Force }
        if ($null -eq $oldTestMode) { Remove-Item Env:VC_UI_TEST_MODE -ErrorAction SilentlyContinue }
        else { $env:VC_UI_TEST_MODE = $oldTestMode }
    }
}

$before = Get-TestHashes
$baseline = Get-Content -LiteralPath (Join-Path $PSScriptRoot 'test-baseline.json') -Raw | ConvertFrom-Json
foreach ($entry in $baseline) {
    if (-not $before.ContainsKey($entry.path) -or $before[$entry.path] -ne $entry.sha256) {
        throw "Existing test differs from the protected baseline: $($entry.path)"
    }
}

Push-Location $project
try {
    Invoke-Gate 'lint' { npm run lint }
    Invoke-Gate 'unit tests' { npm run test:unit }
    Invoke-Gate 'production build and TypeScript' { npm run build }
    Write-Output 'Checking visual desktop and phone layout...'
    Invoke-VisualCheck
    Write-Output 'PASS: visual desktop and phone layout; screenshots saved in verification-artifacts'
    Invoke-Gate 'browser integration tests' { & (Join-Path $project 'node_modules\.bin\playwright.cmd') test }
    Invoke-Gate 'fictional service journey' { npm run test:journey }
    Invoke-Gate 'four-goal fictional coordination journey' { npm run test:coordination }
    Invoke-Gate 'fictional whole-goal Trash journey' { npm run test:goal-trash }
    Invoke-Gate 'fictional restore audit rehearsal' { npm run test:restore-audit }
    Invoke-Gate 'fictional write-ahead journal journey' { npm run test:journal }
    Assert-UnchangedTests $before
    Write-Output 'PASS: existing test files remained unchanged.'
    Write-Output 'PASS: compile, unit, browser, visual, and fictional service gates. This does not imply unbuilt PRD features are complete.'
} finally {
    Pop-Location
    Assert-UnchangedTests $before
}
