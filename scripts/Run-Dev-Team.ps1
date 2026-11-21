[CmdletBinding()]
param(
    [string]$ProjectPath = (Join-Path $PSScriptRoot '..'),
    [string]$PrdPath = (Join-Path $PSScriptRoot '..\..\outputs\Virtual_Caseworker_PRD_Draft.md'),
    [string]$DecisionLogPath = (Join-Path $PSScriptRoot '..\..\outputs\Virtual_Caseworker_Research_and_Decision_Log.md'),
    [string]$GuideSpecPath = (Join-Path $PSScriptRoot '..\..\outputs\Virtual_Caseworker_Development_Guide_First_Version.md'),
    [string]$ProfileSpecPath = (Join-Path $PSScriptRoot '..\..\outputs\Virtual_Caseworker_Development_Profile_Spec.md'),
    [string]$SpikePath = (Join-Path $PSScriptRoot '..\..\outputs\Day4_Document_Requirement_Spike.md'),
    [string]$FloorTestsPath = (Join-Path $PSScriptRoot '..\..\outputs\Day5_Virtual_Caseworker_Floor_Test_List.md'),
    [string]$Goal = 'Implement the next bounded slice of the product-owner-approved demo floor using fictional data.',
    [ValidateRange(1, 5)][int]$MaxCycles = 3,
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
        'frontend' { @('app/page.tsx', 'app/layout.tsx', 'app/journey.tsx', 'app/goal-chooser.tsx', 'app/welcome.tsx', 'app/globals.css', 'public/', 'tests/frontend/') }
        'backend'  { @('app/api/', 'lib/journey.ts', 'lib/route.ts', 'lib/origin.ts', 'lib/error.ts', 'proxy.ts', 'tests/backend/') }
        'database' { @('prisma/', 'lib/db.ts', 'db/', 'tests/database/') }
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

function Test-GovernanceAcknowledgement($Report) {
    $reportedDocs = @($Report.governance_docs_read) -join ' '
    foreach ($requiredName in @('AGENTS.md', 'TEAM_GOVERNANCE.md', 'PRD.md', 'Research-and-Decision-Log.md', 'Development-Guide.md', 'Development-Profile.md', 'Day4-Spike.md', 'Day5-Floor-Tests.md')) {
        if ($reportedDocs -notlike "*$requiredName*") { return $false }
    }
    return (@($Report.skills_consulted | Where-Object { $_ }).Count -gt 0)
}

$project = (Resolve-Path -LiteralPath $ProjectPath).Path
$prd = Resolve-RequiredFile $PrdPath 'PRD'
$decisions = Resolve-RequiredFile $DecisionLogPath 'Research and Decision Log'
$guideSpec = Resolve-RequiredFile $GuideSpecPath 'Development Guide specification'
$profileSpec = Resolve-RequiredFile $ProfileSpecPath 'Development Profile specification'
$spike = Resolve-RequiredFile $SpikePath 'Day 4 spike'
$floorTests = Resolve-RequiredFile $FloorTestsPath 'Day 5 floor tests'
$governance = Resolve-RequiredFile (Join-Path $project 'governance\TEAM_GOVERNANCE.md') 'Team Governance'
$agentRules = Resolve-RequiredFile (Join-Path $project 'AGENTS.md') 'AGENTS.md'
$planSchema = Resolve-RequiredFile (Join-Path $PSScriptRoot 'senior-plan.schema.json') 'Senior plan schema'
$reportSchema = Resolve-RequiredFile (Join-Path $PSScriptRoot 'specialist-report.schema.json') 'Specialist report schema'
$premergeSchema = Resolve-RequiredFile (Join-Path $PSScriptRoot 'premerge-qa.schema.json') 'Pre-merge QA schema'
$integratedSchema = Resolve-RequiredFile (Join-Path $PSScriptRoot 'integrated-qa.schema.json') 'Integrated QA schema'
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
$projectPackage = Get-Content -LiteralPath (Join-Path $project 'package.json') -Raw | ConvertFrom-Json
if (-not $projectPackage.scripts.test) { throw 'The project needs an npm test script before a team run.' }

Write-Output "Project: $project"
Write-Output "Codex CLI: $codexPath"
Write-Output "Base commit: $baseCommit"
Write-Output 'Required documents: present'
Write-Output 'Integrated npm test gate: present'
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
$guideSnapshot = Join-Path $contextDir 'Development-Guide.md'
$profileSnapshot = Join-Path $contextDir 'Development-Profile.md'
$spikeSnapshot = Join-Path $contextDir 'Day4-Spike.md'
$floorTestsSnapshot = Join-Path $contextDir 'Day5-Floor-Tests.md'
$governanceSnapshot = Join-Path $contextDir 'Team-Governance.md'
Copy-Item -LiteralPath $prd -Destination $prdSnapshot
Copy-Item -LiteralPath $decisions -Destination $decisionSnapshot
Copy-Item -LiteralPath $guideSpec -Destination $guideSnapshot
Copy-Item -LiteralPath $profileSpec -Destination $profileSnapshot
Copy-Item -LiteralPath $spike -Destination $spikeSnapshot
Copy-Item -LiteralPath $floorTests -Destination $floorTestsSnapshot
Copy-Item -LiteralPath $governance -Destination $governanceSnapshot
$contextManifest = [ordered]@{
    run_id = $runId
    base_commit = $baseCommit
    goal = $Goal
    prd_sha256 = (Get-FileHash -LiteralPath $prdSnapshot -Algorithm SHA256).Hash
    decisions_sha256 = (Get-FileHash -LiteralPath $decisionSnapshot -Algorithm SHA256).Hash
    guide_sha256 = (Get-FileHash -LiteralPath $guideSnapshot -Algorithm SHA256).Hash
    profile_sha256 = (Get-FileHash -LiteralPath $profileSnapshot -Algorithm SHA256).Hash
    spike_sha256 = (Get-FileHash -LiteralPath $spikeSnapshot -Algorithm SHA256).Hash
    floor_tests_sha256 = (Get-FileHash -LiteralPath $floorTestsSnapshot -Algorithm SHA256).Hash
    governance_sha256 = (Get-FileHash -LiteralPath $governanceSnapshot -Algorithm SHA256).Hash
}
$contextManifest | ConvertTo-Json | Set-Content -LiteralPath (Join-Path $contextDir 'manifest.json') -Encoding UTF8

$seniorPlanPrompt = @"
You are the senior engineer for Virtual Caseworker. Your job is to assign one bounded, independent task to each of three specialists: frontend developer, backend developer, and database analyst. Read these documents before deciding: $agentRules, $governanceSnapshot, $prdSnapshot, $decisionSnapshot, $guideSnapshot, $profileSnapshot, $spikeSnapshot, $floorTestsSnapshot. Use the current approved demo floor and this run goal: $Goal

The frontend developer may change only app/page.tsx, app/layout.tsx, app/journey.tsx, app/goal-chooser.tsx, app/welcome.tsx, app/globals.css, public/, or tests/frontend/. The backend developer may change only app/api/, lib/journey.ts, lib/route.ts, lib/origin.ts, lib/error.ts, proxy.ts, or tests/backend/. The database analyst may change only prisma/, lib/db.ts, db/, or tests/database/. Shared files, deployment, production migrations, and real participant data are outside specialist authority. Give a shared interface contract that lets the work fit together. Keep Clerk, Neon, Prisma, and Vercel as selected technology. One signed-in fictional floor journey passed, but full first-version coverage and Production integration are not verified. For every assignment identify normal, invalid-input, failure, access, and state-change edge cases that apply; require command and observed-result evidence before a role claims completion. Name relevant governance documents, installed skills to read when applicable, and current official documentation to verify for evolving integrations. If a dependency prevents safe implementation, assign analysis and a proposed interface instead of guessing. In governance_docs_read list the eight governing filenames from the prompt; in skills_consulted name the relevant installed skills you read, or explain that none applied. Return only the structured plan required by the output schema.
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
if (-not (Test-GovernanceAcknowledgement $plan)) { throw 'Senior plan omitted a required document or skills acknowledgement.' }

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
        'frontend' { 'app/page.tsx, app/layout.tsx, app/journey.tsx, app/goal-chooser.tsx, app/welcome.tsx, app/globals.css, public/, and tests/frontend/' }
        'backend'  { 'app/api/, lib/journey.ts, lib/route.ts, lib/origin.ts, lib/error.ts, proxy.ts, and tests/backend/' }
        'database' { 'prisma/, lib/db.ts, db/, and tests/database/' }
    }
    $rolePrompt = @"
You are the $role specialist reporting to the senior engineer. Read AGENTS.md and governance/TEAM_GOVERNANCE.md in this worktree, then the fixed documents at $prdSnapshot, $decisionSnapshot, $guideSnapshot, $profileSnapshot, $spikeSnapshot, and $floorTestsSnapshot. These are the documents that regulate this run. Read task-relevant installed SKILL.md files before using their workflows. Verify evolving Clerk, Neon, Prisma, and Vercel details in official documentation if your task needs them.

Run goal: $Goal
Senior summary: $($plan.summary)
Shared interface contract: $($plan.shared_contract)
Your assignment: $($assignment.task)
Acceptance checks: $($assignment.acceptance_checks -join '; ')
Required docs and skills: $($assignment.docs_and_skills -join '; ')
Dependencies to report: $($assignment.dependencies -join '; ')

You may change only $allowedText. Do not edit shared files, commit, merge, push, deploy, connect a production database, run real migrations, use real participant data, or expose secrets. If a needed change is outside your paths, describe it in your handoff. Test the normal path and relevant edge cases with fictional data. In checks and edge_cases_checked record exact commands, expected and observed outcomes; put every blocked, skipped, or unrun relevant case in untested_cases. Never call an unrun case passed. In governance_docs_read, include the exact filenames AGENTS.md, TEAM_GOVERNANCE.md, PRD.md, Research-and-Decision-Log.md, Development-Guide.md, Development-Profile.md, Day4-Spike.md, and Day5-Floor-Tests.md after reading them. In files_changed, list every changed file as a repository-relative path using forward slashes, matching Git status. Report what you checked, any unresolved risk, and the exact skills and official documentation you consulted. Return only the structured report required by the output schema.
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
            if (@($report.checks | Where-Object { $_ }).Count -eq 0) { $issues += 'Specialist did not report an executed check.' }
            if (@($report.edge_cases_checked | Where-Object { $_ }).Count -eq 0) { $issues += 'Specialist did not report a relevant edge-case check.' }
            if (@($report.untested_cases | Where-Object { $_ }).Count -gt 0) { $issues += 'Specialist has untested relevant cases.' }
            $reportedDocs = @($report.governance_docs_read) -join ' '
            foreach ($requiredName in @('AGENTS.md', 'TEAM_GOVERNANCE.md', 'PRD.md', 'Research-and-Decision-Log.md', 'Development-Guide.md', 'Development-Profile.md', 'Day4-Spike.md', 'Day5-Floor-Tests.md')) {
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

$preQaPrompt = @"
You are the independent QA agent. Read AGENTS.md, $governanceSnapshot, $prdSnapshot, $decisionSnapshot, $guideSnapshot, $profileSnapshot, $spikeSnapshot, $floorTestsSnapshot, the senior plan at $planPath, all specialist reports in $reportDir, and the mechanical compliance report at $compliancePath. Inspect each isolated worktree: frontend $($worktrees.frontend); backend $($worktrees.backend); database $($worktrees.database). Read relevant installed skills and record them, or explain that none applied. In governance_docs_read name AGENTS.md, TEAM_GOVERNANCE.md, PRD.md, Research-and-Decision-Log.md, Development-Guide.md, Development-Profile.md, Day4-Spike.md, and Day5-Floor-Tests.md after reading them. Run relevant normal-path and edge-case checks for each changed section. Record exact evidence in tests_run and edge_cases_checked; record every blocked, skipped, unbuilt, or unrun relevant case in untested_cases. Do not edit code. Do not call a role passing merely because its report says it passed; inspect the changes and test evidence. A role that lacks working behavior or a meaningful check is not ready to merge. Return the structured QA verdict required by the schema, with concrete failures and fix instructions. The in-scope first-version PRD governs; later roadmap items are not required for this gate.
"@
$preQaPromptPath = Join-Path $runRoot 'premerge-qa-prompt.txt'
$preQaPath = Join-Path $reportDir 'premerge-qa.json'
$preQaLog = Join-Path $reportDir 'premerge-qa.log'
Set-Content -LiteralPath $preQaPromptPath -Value $preQaPrompt -Encoding UTF8
Write-Output 'Independent QA is testing each section and checking governance before merge...'
Get-Content -LiteralPath $preQaPromptPath -Raw | & $codexPath exec -C $project -s read-only --ephemeral --output-schema $premergeSchema -o $preQaPath - 2>&1 | Out-File -LiteralPath $preQaLog -Encoding utf8
if ($LASTEXITCODE -ne 0 -or -not (Test-Path -LiteralPath $preQaPath)) {
    throw "Pre-merge QA failed to report. Work remains unmerged. See $preQaLog"
}
$preQa = Get-Content -LiteralPath $preQaPath -Raw | ConvertFrom-Json
$mechanicalIssues = @($compliance | Where-Object { $_.governance_issues.Count -gt 0 -or $_.path_violations.Count -gt 0 })
$premergeReady = ($mechanicalIssues.Count -eq 0 -and (Test-GovernanceAcknowledgement $preQa) -and $preQa.ready_to_merge -eq $true -and $preQa.frontend_pass -eq $true -and $preQa.backend_pass -eq $true -and $preQa.database_pass -eq $true -and $preQa.governance_pass -eq $true -and @($preQa.tests_run | Where-Object { $_ }).Count -gt 0 -and @($preQa.edge_cases_checked | Where-Object { $_ }).Count -gt 0 -and @($preQa.untested_cases | Where-Object { $_ }).Count -eq 0 -and @($preQa.failures | Where-Object { $_ }).Count -eq 0)

$integrationStatus = 'Not merged; pre-merge QA or governance checks did not pass.'
$integrationWorktree = $null
$integratedQaPath = $null
$integratedReady = $false
if ($premergeReady) {
    $integrationBranch = "team/$runId/integration"
    $integrationWorktree = Join-Path $worktreeDir 'integration'
    & git -C $project worktree add -b $integrationBranch $integrationWorktree $baseCommit | Out-Null
    if ($LASTEXITCODE -ne 0) { throw 'Could not create the integration worktree.' }
    $mergeSucceeded = $true
    foreach ($role in $roles) {
        $roleWorktree = $worktrees[$role]
        $roleFiles = @($compliance | Where-Object { $_.role -eq $role } | Select-Object -ExpandProperty changed_files)
        if ($roleFiles.Count -eq 0) { continue }
        & git -C $roleWorktree add -- $roleFiles
        if ($LASTEXITCODE -ne 0) { $mergeSucceeded = $false; break }
        & git -C $roleWorktree commit -m "Team $runId $role work"
        if ($LASTEXITCODE -ne 0) { $mergeSucceeded = $false; break }
        & git -C $integrationWorktree merge --no-ff --no-edit "team/$runId/$role"
        if ($LASTEXITCODE -ne 0) { $mergeSucceeded = $false; break }
    }
    if (-not $mergeSucceeded) {
        $integrationStatus = 'Merge stopped because a Git operation failed; inspect the integration worktree.'
    } else {
        $integrationStatus = 'Specialist branches merged in an isolated integration worktree.'
        $mergedCommit = (& git -C $integrationWorktree rev-parse HEAD).Trim()
        for ($cycle = 1; $cycle -le $MaxCycles; $cycle++) {
            $previousQa = if ($integratedQaPath -and (Test-Path -LiteralPath $integratedQaPath)) { $integratedQaPath } else { 'None yet' }
            $seniorBuildPrompt = @"
You are the senior engineer integrating Virtual Caseworker after independent pre-merge QA. Read AGENTS.md, $governanceSnapshot, $prdSnapshot, $decisionSnapshot, $guideSnapshot, $profileSnapshot, $spikeSnapshot, $floorTestsSnapshot, the plan at $planPath, pre-merge QA at $preQaPath, specialist reports in $reportDir, and previous integrated QA at $previousQa. This is integration cycle $cycle of $MaxCycles. Work in the integration worktree only. Wire the frontend, backend, and database work into one functioning app for the in-scope first-version PRD requirements and this run goal: $Goal. Add or repair normal-path and edge-case tests, install worktree dependencies, provision only isolated fictional test credentials, and run the full checks. Resolve shared-file needs such as package.json. Do not change AGENTS.md, governance/, or scripts/; do not commit, push, deploy, connect a real participant database, or use real participant data. Report commands, actual outcomes, blocked or unrun cases, and skills and official docs consulted. A section is not done until it works in the combined app and QA confirms its relevant edge cases.
"@
            $seniorBuildPromptPath = Join-Path $runRoot "senior-integration-$cycle-prompt.txt"
            $seniorBuildReport = Join-Path $reportDir "senior-integration-$cycle.md"
            $seniorBuildLog = Join-Path $reportDir "senior-integration-$cycle.log"
            Set-Content -LiteralPath $seniorBuildPromptPath -Value $seniorBuildPrompt -Encoding UTF8
            Write-Output "Senior engineer is integrating and testing the combined app (cycle $cycle)..."
            Get-Content -LiteralPath $seniorBuildPromptPath -Raw | & $codexPath exec -C $integrationWorktree -s workspace-write --approve-for-me --ephemeral -o $seniorBuildReport - 2>&1 | Out-File -LiteralPath $seniorBuildLog -Encoding utf8
            $seniorBuildExit = $LASTEXITCODE
            if ($seniorBuildExit -ne 0 -or -not (Test-Path -LiteralPath $seniorBuildReport)) {
                $integrationStatus = "Senior integration failed in cycle $cycle; see $seniorBuildLog."
                break
            }

            $testLog = Join-Path $reportDir "integrated-npm-test-$cycle.log"
            $testExit = -1
            try {
                $packageFile = Join-Path $integrationWorktree 'package.json'
                $packageData = Get-Content -LiteralPath $packageFile -Raw | ConvertFrom-Json
                if ($packageData.scripts.test) {
                    Push-Location $integrationWorktree
                    try {
                        & npm test 2>&1 | Out-File -LiteralPath $testLog -Encoding utf8
                        $testExit = $LASTEXITCODE
                    } finally { Pop-Location }
                } else {
                    Set-Content -LiteralPath $testLog -Value 'No npm test script is defined.' -Encoding UTF8
                }
            } catch {
                Set-Content -LiteralPath $testLog -Value "Test command could not run: $($_.Exception.Message)" -Encoding UTF8
            }

            $protectedTracked = @(& git -C $integrationWorktree diff $mergedCommit --name-only -- AGENTS.md governance/ scripts/)
            $protectedUntracked = @(& git -C $integrationWorktree ls-files --others --exclude-standard -- AGENTS.md governance/ scripts/)
            $protectedChanges = @($protectedTracked + $protectedUntracked | Where-Object { $_ } | Sort-Object -Unique)
            $headAfterBuild = (& git -C $integrationWorktree rev-parse HEAD).Trim()
            $integratedQaPrompt = @"
You are the independent QA agent testing the combined Virtual Caseworker app. Read AGENTS.md, $governanceSnapshot, $prdSnapshot, $decisionSnapshot, $guideSnapshot, $profileSnapshot, $spikeSnapshot, $floorTestsSnapshot, specialist reports, pre-merge QA at $preQaPath, senior integration report at $seniorBuildReport, and npm test output at $testLog. Read relevant installed skills and record them, or explain that none applied. In governance_docs_read name AGENTS.md, TEAM_GOVERNANCE.md, PRD.md, Research-and-Decision-Log.md, Development-Guide.md, Development-Profile.md, Day4-Spike.md, and Day5-Floor-Tests.md after reading them. Inspect and, where possible, test the integrated app at $integrationWorktree. Check every in-scope first-version PRD requirement, not merely the current run goal; do not count later roadmap items as required now. Check frontend, backend, database, and their complete flow. Include invalid inputs, unclear or missing sources, authorization boundaries, failed saves and reads, version changes, deletion/restore, and mobile interaction where relevant. Record exact commands and observed results in tests_run and edge_cases_checked; list every blocked, skipped, unbuilt, or unrun in-scope check in untested_cases and scope_gaps. Check governance, including these protected-file changes: $($protectedChanges -join ', '). Do not edit code, commit, merge, or deploy. Return the structured verdict required by the schema. Only set ready_for_review true if the whole integrated app and each role's section function according to the in-scope PRD with normal and edge-case evidence and no untested cases.
"@
            $integratedQaPromptPath = Join-Path $runRoot "integrated-qa-$cycle-prompt.txt"
            $integratedQaPath = Join-Path $reportDir "integrated-qa-$cycle.json"
            $integratedQaLog = Join-Path $reportDir "integrated-qa-$cycle.log"
            Set-Content -LiteralPath $integratedQaPromptPath -Value $integratedQaPrompt -Encoding UTF8
            Write-Output "Independent QA is testing the combined app (cycle $cycle)..."
            Get-Content -LiteralPath $integratedQaPromptPath -Raw | & $codexPath exec -C $integrationWorktree -s read-only --ephemeral --output-schema $integratedSchema -o $integratedQaPath - 2>&1 | Out-File -LiteralPath $integratedQaLog -Encoding utf8
            if ($LASTEXITCODE -ne 0 -or -not (Test-Path -LiteralPath $integratedQaPath)) {
                $integrationStatus = "Integrated QA could not complete in cycle $cycle."
                break
            }
            $integratedQa = Get-Content -LiteralPath $integratedQaPath -Raw | ConvertFrom-Json
            $integratedReady = ($seniorBuildExit -eq 0 -and $testExit -eq 0 -and $protectedChanges.Count -eq 0 -and $headAfterBuild -eq $mergedCommit -and (Test-GovernanceAcknowledgement $integratedQa) -and $integratedQa.ready_for_review -eq $true -and $integratedQa.prd_scope_pass -eq $true -and $integratedQa.frontend_pass -eq $true -and $integratedQa.backend_pass -eq $true -and $integratedQa.database_pass -eq $true -and $integratedQa.integration_pass -eq $true -and $integratedQa.governance_pass -eq $true -and @($integratedQa.tests_run | Where-Object { $_ }).Count -gt 0 -and @($integratedQa.edge_cases_checked | Where-Object { $_ }).Count -gt 0 -and @($integratedQa.untested_cases | Where-Object { $_ }).Count -eq 0 -and @($integratedQa.scope_gaps | Where-Object { $_ }).Count -eq 0 -and @($integratedQa.failures | Where-Object { $_ }).Count -eq 0)
            if ($integratedReady) {
                $integrationStatus = 'Integrated app passed the required local test and independent QA gates; branch is ready for human review.'
                break
            }
            $integrationStatus = "Integrated app is incomplete after cycle $cycle; QA findings remain open."
        }
    }
}

$reviewPrompt = @"
You are the senior engineer completing this Virtual Caseworker team run. Read AGENTS.md, $governanceSnapshot, $prdSnapshot, $decisionSnapshot, $guideSnapshot, $profileSnapshot, $spikeSnapshot, $floorTestsSnapshot, your original plan at $planPath, all three specialist reports in $reportDir, the launcher compliance result at $compliancePath, pre-merge QA at $preQaPath, and integrated QA at $integratedQaPath if it exists. Inspect changed code in these isolated worktrees: frontend $($worktrees.frontend); backend $($worktrees.backend); database $($worktrees.database); integration $integrationWorktree. The run goal was: $Goal. Integration status: $integrationStatus

Produce a Markdown review for the product owner: what each role delivered, which normal and edge-case acceptance checks have evidence, missing or blocked checks, any governance or path violation, integration conflicts, and whether the combined app is ready. Include a Governance and Skills section naming the eight governing documents and any installed skills consulted. Distinguish completed work from proposals. Do not edit, commit, merge, deploy, or claim a feature passed without evidence. If a worker failed, QA found a gap, or the integrated app did not pass all gates, clearly mark the overall work incomplete and list next fixes.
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

if ($integratedReady) {
    Write-Output "Integrated work is ready for human review. Senior review: $reviewPath"
} else {
    Write-Output "Integrated work is incomplete. Senior review: $reviewPath"
}
Write-Output "Compliance report: $compliancePath"
Write-Output "Specialist worktrees remain at: $worktreeDir"
if ($integrationWorktree) { Write-Output "Integration worktree: $integrationWorktree" }
if (-not $integratedReady) { exit 2 }
