[CmdletBinding()]
param(
    [string]$ProjectPath = (Join-Path $PSScriptRoot '..'),
    [string]$PrdPath = (Join-Path $PSScriptRoot '..\..\outputs\Virtual_Caseworker_PRD_Draft.md'),
    [string]$DecisionLogPath = (Join-Path $PSScriptRoot '..\..\outputs\Virtual_Caseworker_Research_and_Decision_Log.md'),
    [string]$SpikePath = (Join-Path $PSScriptRoot '..\..\outputs\Day4_Document_Requirement_Spike.md'),
    [string]$FloorTestsPath = (Join-Path $PSScriptRoot '..\..\outputs\Day5_Virtual_Caseworker_Floor_Test_List.md'),
    [string]$Goal = 'Implement the next bounded slice of the product-owner-approved demo floor using fictional data.',
    [switch]$CheckOnly
)

$ErrorActionPreference = 'Stop'

function Resolve-RequiredFile([string]$Path, [string]$Label) {
    if (-not (Test-Path -LiteralPath $Path -PathType Leaf)) {
        throw "$Label is missing: $Path"
    }
    return (Resolve-Path -LiteralPath $Path).Path
}

function Test-AllowedPath([string]$Role, [string]$Path) {
    $allowed = switch ($Role) {
        'frontend' { @('frontend/', 'public/') }
        'backend'  { @('server.ts', 'api/', 'server/') }
        'database' { @('prisma/', 'db/') }
        default    { @() }
    }
    $normalized = $Path.Replace('\', '/')
    foreach ($entry in $allowed) {
        if ($entry.EndsWith('/')) {
            if ($normalized.StartsWith($entry, [StringComparison]::OrdinalIgnoreCase)) { return $true }
        } elseif ($normalized.Equals($entry, [StringComparison]::OrdinalIgnoreCase)) {
            return $true
        }
    }
    return $false
}

$project = (Resolve-Path -LiteralPath $ProjectPath).Path
$prd = Resolve-RequiredFile $PrdPath 'PRD'
$decisions = Resolve-RequiredFile $DecisionLogPath 'Research and Decision Log'
$spike = Resolve-RequiredFile $SpikePath 'Day 4 spike'
$floorTests = Resolve-RequiredFile $FloorTestsPath 'Day 5 floor tests'
$governance = Resolve-RequiredFile (Join-Path $project 'governance\TEAM_GOVERNANCE.md') 'Team Governance'
$agentRules = Resolve-RequiredFile (Join-Path $project 'AGENTS.md') 'AGENTS.md'
$planSchema = Resolve-RequiredFile (Join-Path $PSScriptRoot 'senior-plan.schema.json') 'Senior plan schema'
$reportSchema = Resolve-RequiredFile (Join-Path $PSScriptRoot 'specialist-report.schema.json') 'Specialist report schema'
$codexCommand = Get-Command codex -ErrorAction SilentlyContinue
if (-not $codexCommand) { throw 'Codex CLI is not installed or is not on PATH.' }
$codexPath = $codexCommand.Source

$repoRoot = & git -C $project rev-parse --show-toplevel 2>$null
if ($LASTEXITCODE -ne 0 -or -not $repoRoot) {
    throw "The project must be a Git repository with an initial commit: $project"
}
$repoRoot = [IO.Path]::GetFullPath(($repoRoot | Select-Object -First 1).Trim())
if (-not $repoRoot.Equals([IO.Path]::GetFullPath($project), [StringComparison]::OrdinalIgnoreCase)) {
    throw "ProjectPath must be the repository root. Git root: $repoRoot"
}
$baseCommit = (& git -C $project rev-parse HEAD).Trim()
if ($LASTEXITCODE -ne 0) { throw 'The repository needs an initial commit.' }
$dirty = @(& git -C $project status --porcelain --untracked-files=all)
if ($LASTEXITCODE -ne 0) { throw 'Could not check the repository status.' }

Write-Output "Project: $project"
Write-Output "Codex CLI: $codexPath"
Write-Output "Base commit: $baseCommit"
Write-Output 'Required documents: present'
if ($dirty.Count -gt 0) { Write-Output "Uncommitted files: $($dirty.Count)" }
if ($CheckOnly) { return }
if ($dirty.Count -gt 0) {
    throw 'Commit or set aside current project changes before starting isolated specialist worktrees.'
}

$runId = Get-Date -Format 'yyyyMMdd-HHmmss'
$runRoot = Join-Path (Split-Path -Parent $project) (Join-Path 'team-runs' $runId)
$contextDir = Join-Path $runRoot 'context'
$worktreeDir = Join-Path $runRoot 'worktrees'
$reportDir = Join-Path $runRoot 'reports'
New-Item -ItemType Directory -Force -Path $contextDir, $worktreeDir, $reportDir | Out-Null

$prdSnapshot = Join-Path $contextDir 'PRD.md'
$decisionSnapshot = Join-Path $contextDir 'Research-and-Decision-Log.md'
$spikeSnapshot = Join-Path $contextDir 'Day4-Spike.md'
$floorTestsSnapshot = Join-Path $contextDir 'Day5-Floor-Tests.md'
$governanceSnapshot = Join-Path $contextDir 'Team-Governance.md'
Copy-Item -LiteralPath $prd -Destination $prdSnapshot
Copy-Item -LiteralPath $decisions -Destination $decisionSnapshot
Copy-Item -LiteralPath $spike -Destination $spikeSnapshot
Copy-Item -LiteralPath $floorTests -Destination $floorTestsSnapshot
Copy-Item -LiteralPath $governance -Destination $governanceSnapshot
$contextManifest = [ordered]@{
    run_id = $runId
    base_commit = $baseCommit
    goal = $Goal
    prd_sha256 = (Get-FileHash -LiteralPath $prdSnapshot -Algorithm SHA256).Hash
    decisions_sha256 = (Get-FileHash -LiteralPath $decisionSnapshot -Algorithm SHA256).Hash
    spike_sha256 = (Get-FileHash -LiteralPath $spikeSnapshot -Algorithm SHA256).Hash
    floor_tests_sha256 = (Get-FileHash -LiteralPath $floorTestsSnapshot -Algorithm SHA256).Hash
    governance_sha256 = (Get-FileHash -LiteralPath $governanceSnapshot -Algorithm SHA256).Hash
}
$contextManifest | ConvertTo-Json | Set-Content -LiteralPath (Join-Path $contextDir 'manifest.json') -Encoding UTF8

$seniorPlanPrompt = @"
You are the senior engineer for Virtual Caseworker. Your job is to assign one bounded, independent task to each of three specialists: frontend developer, backend developer, and database analyst. Read these documents before deciding: $agentRules, $governanceSnapshot, $prdSnapshot, $decisionSnapshot, $spikeSnapshot, $floorTestsSnapshot. Use the current approved demo floor and this run goal: $Goal

The frontend developer may change only frontend/ or public/. The backend developer may change only server.ts, api/, or server/. The database analyst may change only prisma/ or db/. Shared files, deployment, production migrations, and real participant data are outside specialist authority. Give a shared interface contract that lets the work fit together. Keep Clerk, Neon, Prisma, and Vercel as selected technology, but do not claim they are already integrated. For every assignment name relevant governance documents, installed skills to read when applicable, and current official documentation to verify for evolving integrations. If a dependency prevents safe implementation, assign analysis and a proposed interface instead of guessing. In governance_docs_read list the six governing filenames from the prompt; in skills_consulted name the relevant installed skills you read, or explain that none applied. Return only the structured plan required by the output schema.
"@
$planPromptPath = Join-Path $runRoot 'senior-plan-prompt.txt'
$planPath = Join-Path $reportDir 'senior-plan.json'
$planLog = Join-Path $reportDir 'senior-plan.log'
Set-Content -LiteralPath $planPromptPath -Value $seniorPlanPrompt -Encoding UTF8
Write-Output 'Senior engineer is assigning tasks...'
Get-Content -LiteralPath $planPromptPath -Raw | & $codexPath exec -C $project -s read-only --ephemeral --output-schema $planSchema -o $planPath - 2>&1 | Out-File -LiteralPath $planLog -Encoding utf8
if ($LASTEXITCODE -ne 0 -or -not (Test-Path -LiteralPath $planPath)) {
    throw "Senior planning failed. See $planLog"
}
$plan = Get-Content -LiteralPath $planPath -Raw | ConvertFrom-Json
$seniorDocs = @($plan.governance_docs_read) -join ' '
foreach ($requiredName in @('AGENTS.md', 'TEAM_GOVERNANCE.md', 'PRD.md', 'Research-and-Decision-Log.md', 'Day4-Spike.md', 'Day5-Floor-Tests.md')) {
    if ($seniorDocs -notlike "*$requiredName*") { throw "Senior plan omitted document acknowledgement: $requiredName" }
}
if (@($plan.skills_consulted | Where-Object { $_ }).Count -eq 0) { throw 'Senior plan omitted its skills assessment.' }

$roles = @('frontend', 'backend', 'database')
$worktrees = @{}
$jobs = @()
foreach ($role in $roles) {
    $branch = "team/$runId/$role"
    $worktree = Join-Path $worktreeDir $role
    & git -C $project worktree add -b $branch $worktree $baseCommit | Out-Null
    if ($LASTEXITCODE -ne 0) { throw "Could not create the $role worktree." }
    $worktrees[$role] = $worktree
    $assignment = $plan.$role
    $allowedText = switch ($role) {
        'frontend' { 'frontend/ and public/' }
        'backend'  { 'server.ts, api/, and server/' }
        'database' { 'prisma/ and db/' }
    }
    $rolePrompt = @"
You are the $role specialist reporting to the senior engineer. Read AGENTS.md and governance/TEAM_GOVERNANCE.md in this worktree, then the fixed documents at $prdSnapshot, $decisionSnapshot, $spikeSnapshot, and $floorTestsSnapshot. These are the documents that regulate this run. Read task-relevant installed SKILL.md files before using their workflows. Verify evolving Clerk, Neon, Prisma, and Vercel details in official documentation if your task needs them.

Run goal: $Goal
Senior summary: $($plan.summary)
Shared interface contract: $($plan.shared_contract)
Your assignment: $($assignment.task)
Acceptance checks: $($assignment.acceptance_checks -join '; ')
Required docs and skills: $($assignment.docs_and_skills -join '; ')
Dependencies to report: $($assignment.dependencies -join '; ')

You may change only $allowedText. Do not edit shared files, commit, merge, push, deploy, connect a production database, run real migrations, use real participant data, or expose secrets. If a needed change is outside your paths, describe it in your handoff. Run relevant local checks when possible. In governance_docs_read, include the exact filenames AGENTS.md, TEAM_GOVERNANCE.md, PRD.md, Research-and-Decision-Log.md, Day4-Spike.md, and Day5-Floor-Tests.md after reading them. In files_changed, list every changed file as a repository-relative path using forward slashes, matching Git status. Report what you checked, any unresolved risk, and the exact skills and official documentation you consulted. Return only the structured report required by the output schema.
"@
    $promptPath = Join-Path $runRoot "$role-prompt.txt"
    $reportPath = Join-Path $reportDir "$role-report.json"
    $logPath = Join-Path $reportDir "$role.log"
    Set-Content -LiteralPath $promptPath -Value $rolePrompt -Encoding UTF8
    $jobs += Start-Job -Name $role -ArgumentList @($role, $codexPath, $worktree, $promptPath, $reportPath, $logPath, $reportSchema) -ScriptBlock {
        param($jobRole, $exe, $cwd, $inputFile, $outputFile, $logFile, $schemaFile)
        $inputText = Get-Content -LiteralPath $inputFile -Raw
        $inputText | & $exe exec -C $cwd -s workspace-write --approve-for-me --ephemeral --output-schema $schemaFile -o $outputFile - 2>&1 | Out-File -LiteralPath $logFile -Encoding utf8
        [pscustomobject]@{ role = $jobRole; exit_code = $LASTEXITCODE }
    }
    Write-Output "Started $role specialist in a separate worktree."
}

$jobs | Wait-Job | Out-Null
$jobResults = @($jobs | Receive-Job)
$jobs | Remove-Job
$compliance = @()
foreach ($role in $roles) {
    $worktree = $worktrees[$role]
    $changedTracked = @(& git -C $worktree diff HEAD --name-only)
    $changedUntracked = @(& git -C $worktree ls-files --others --exclude-standard)
    $changedFiles = @($changedTracked + $changedUntracked | Where-Object { $_ } | Sort-Object -Unique)
    $violations = @($changedFiles | Where-Object { -not (Test-AllowedPath $role $_) })
    $issues = @()
    $headNow = (& git -C $worktree rev-parse HEAD).Trim()
    if ($headNow -ne $baseCommit) { $issues += 'Specialist changed the Git commit.' }
    $reportPath = Join-Path $reportDir "$role-report.json"
    $reportExists = Test-Path -LiteralPath $reportPath
    $acknowledged = $false
    if ($reportExists) {
        try {
            $report = Get-Content -LiteralPath $reportPath -Raw | ConvertFrom-Json
            $acknowledged = ($report.governance_acknowledged -eq $true)
            if (-not $acknowledged) { $issues += 'Governance was not acknowledged.' }
            if (@($report.skills_consulted | Where-Object { $_ }).Count -eq 0) { $issues += 'Specialist did not report a skills assessment.' }
            $reportedDocs = @($report.governance_docs_read) -join ' '
            foreach ($requiredName in @('AGENTS.md', 'TEAM_GOVERNANCE.md', 'PRD.md', 'Research-and-Decision-Log.md', 'Day4-Spike.md', 'Day5-Floor-Tests.md')) {
                if ($reportedDocs -notlike "*$requiredName*") { $issues += "Missing document acknowledgement: $requiredName" }
            }
            $reportedFiles = @($report.files_changed | Where-Object { $_ } | ForEach-Object { $_.Replace('\', '/') } | Sort-Object -Unique)
            if ((@($reportedFiles) -join '|') -ne (@($changedFiles) -join '|')) {
                $issues += 'Reported changed files do not match Git status.'
            }
        } catch {
            $issues += 'Report is not valid JSON.'
        }
    } else {
        $issues += 'Specialist report is missing.'
    }
    $jobResult = $jobResults | Where-Object { $_.role -eq $role } | Select-Object -First 1
    if (-not $jobResult -or $jobResult.exit_code -ne 0) { $issues += 'Specialist process failed.' }
    if ($violations.Count -gt 0) { $issues += 'Changed paths exceed the role boundary.' }
    $compliance += [pscustomobject]@{
        role = $role
        exit_code = if ($jobResult) { $jobResult.exit_code } else { -1 }
        worktree = $worktree
        changed_files = $changedFiles
        path_violations = $violations
        governance_issues = $issues
        commit_unchanged = ($headNow -eq $baseCommit)
        report_exists = $reportExists
        governance_acknowledged = $acknowledged
    }
}
$compliancePath = Join-Path $reportDir 'compliance.json'
$compliance | ConvertTo-Json -Depth 8 | Set-Content -LiteralPath $compliancePath -Encoding UTF8

$reviewPrompt = @"
You are the senior engineer completing this Virtual Caseworker team run. Read AGENTS.md, $governanceSnapshot, $prdSnapshot, $decisionSnapshot, $spikeSnapshot, $floorTestsSnapshot, your original plan at $planPath, all three specialist reports in $reportDir, and the launcher compliance result at $compliancePath. Inspect changed code in these isolated worktrees: frontend $($worktrees.frontend); backend $($worktrees.backend); database $($worktrees.database). The run goal was: $Goal

Produce a Markdown review for the product owner: what each role delivered, which acceptance checks have evidence, missing checks, any governance or path violation, integration conflicts, and the recommended integration order. Distinguish completed work from proposals. Do not edit, commit, merge, deploy, or claim a feature passed without evidence. If any worker failed, omitted required document acknowledgements, or violated a path rule, clearly mark that work as not ready to integrate.
"@
$reviewPromptPath = Join-Path $runRoot 'senior-review-prompt.txt'
$reviewPath = Join-Path $reportDir 'senior-review.md'
$reviewLog = Join-Path $reportDir 'senior-review.log'
Set-Content -LiteralPath $reviewPromptPath -Value $reviewPrompt -Encoding UTF8
Write-Output 'Senior engineer is reviewing all specialist reports and changes...'
Get-Content -LiteralPath $reviewPromptPath -Raw | & $codexPath exec -C $project -s read-only --ephemeral -o $reviewPath - 2>&1 | Out-File -LiteralPath $reviewLog -Encoding utf8
if ($LASTEXITCODE -ne 0 -or -not (Test-Path -LiteralPath $reviewPath)) {
    throw "Senior review failed. Specialist reports remain at $reportDir. See $reviewLog"
}

Write-Output "Run complete. Senior review: $reviewPath"
Write-Output "Compliance report: $compliancePath"
Write-Output "Specialist worktrees remain at: $worktreeDir"
