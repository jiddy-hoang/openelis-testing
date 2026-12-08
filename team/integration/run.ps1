param(
    [ValidateSet('Smoke', 'I01', 'I02', 'I03', 'I04', 'I05', 'All')]
    [string]$Suite = 'Smoke',
    [string]$Maven = 'mvn',
    [string]$LocalRepository,
    [ValidateRange(1, 2)][int]$Repeat = 1,
    [switch]$Offline
)
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
$names = [ordered]@{
    Smoke = 'TeamIntegrationEnvironmentSmokeTest'
    I01 = 'I01SampleIntegrationTest'
    I02 = 'I02ResultValueIntegrationTest'
    I03 = 'I03ValidationSignalIntegrationTest'
    I04 = 'I04ValidationQueueIntegrationTest'
    I05 = 'I05ReleaseIntegrationTest'
}
$selected = if ($Suite -eq 'All') { @('I01','I02','I03','I04','I05') } else { @($Suite) }
$classes = @($selected | ForEach-Object { $names[$_] })
foreach ($class in $classes) {
    if (-not (Get-ChildItem (Join-Path $root 'src/test/java') -Filter "$class.java" -Recurse)) {
        throw "Suite $class has not been implemented on this checkout; no tests were run."
    }
}
$mavenCommand = Get-Command $Maven -ErrorAction Stop
Push-Location $root
$previousDockerHost = $env:DOCKER_HOST
try {
    $ErrorActionPreference = 'Continue'
    $javaOutput = & java -version 2>&1 | Out-String
    $ErrorActionPreference = 'Stop'
    if ($javaOutput -notmatch 'version "21[.]') { throw "Java 21 required: $javaOutput" }
    $dockerContext = (& docker context show).Trim()
    if ($LASTEXITCODE -ne 0) { throw 'Cannot read selected Docker context' }
    if (-not $env:DOCKER_HOST) {
        $env:DOCKER_HOST = (& docker context inspect $dockerContext --format '{{.Endpoints.docker.Host}}').Trim()
    }
    $dockerVersion = & docker version --format '{{.Server.Version}}'
    if ($LASTEXITCODE -ne 0) { throw 'Start Docker Desktop with Linux containers, then retry.' }
    $revision = (& git rev-parse HEAD).Trim()
    & git diff --quiet HEAD
    $dirty = $LASTEXITCODE -ne 0
    $untracked = @(& git ls-files --others --exclude-standard)
    $dirty = $dirty -or $untracked.Count -gt 0
    $options = @('-B', '-s', (Join-Path $PSScriptRoot 'settings.xml'))
    if ($LocalRepository) { $options += "-Dmaven.repo.local=$LocalRepository" }
    if ($Offline) { $options += '-o' }
    for ($iteration = 1; $iteration -le $Repeat; $iteration++) {
        $stamp = [DateTime]::UtcNow.ToString('yyyyMMddTHHmmssfffZ')
        $runDir = Join-Path $PSScriptRoot ".runs/$Suite-$stamp-$iteration"
        New-Item -ItemType Directory -Force $runDir | Out-Null
        $summary = [ordered]@{
            source_commit = $revision; source_dirty = $dirty
            suite = $Suite; expected_classes = $classes; iteration = $iteration
            java = $javaOutput.Trim(); docker_context = $dockerContext
            docker_server = "$dockerVersion"; postgres_image = 'postgres:14.4@sha256:9ceb24f8c5f15c053d973a3610866f473690875dc13eb3282b45302189321040'
            recorded_at_utc = [DateTime]::UtcNow.ToString('o')
            status = 'ERROR'; reports = @()
        }
        $arguments = $options + @(
            "-Dtest=$($classes -join ',')", '-DfailIfNoTests=true',
            '-Dsurefire.failIfNoSpecifiedTests=true', '-DskipTests=false', '-Dmaven.test.skip=false',
            "-Dteam.integration.evidence=$runDir",
            '-Djacoco.append=false', "-Djacoco.destFile=$runDir/jacoco.exec", 'test'
        )
        $summary.command_arguments = $arguments
        $startedAt = [DateTime]::UtcNow
        $previousPreference = $ErrorActionPreference
        $ErrorActionPreference = 'Continue'
        & $mavenCommand.Source @arguments 2>&1 | ForEach-Object { "$_" } | Tee-Object -FilePath (Join-Path $runDir 'maven.log') | Where-Object { $_ -match '^TEAM_|^\[ERROR\]|^\[INFO\] (BUILD|Tests run:)' }
        $exitCode = $LASTEXITCODE
        $ErrorActionPreference = $previousPreference
        $summary.maven_exit_code = $exitCode
        $valid = $exitCode -eq 0
        New-Item -ItemType Directory -Force (Join-Path $runDir 'surefire') | Out-Null
        foreach ($class in $classes) {
            $reportFile = @(Get-ChildItem (Join-Path $root 'target/surefire-reports') -Filter "TEST-*.$class.xml" -ErrorAction SilentlyContinue)
            if ($reportFile.Count -ne 1 -or $reportFile[0].LastWriteTimeUtc -lt $startedAt.AddSeconds(-2)) { $valid = $false; continue }
            Copy-Item -LiteralPath $reportFile[0].FullName -Destination (Join-Path $runDir 'surefire')
            [xml]$report = Get-Content -LiteralPath $reportFile[0].FullName -Raw
            $s = $report.testsuite
            $summary.reports += @{
                class = $s.name; tests = [int]$s.tests; failures = [int]$s.failures
                errors = [int]$s.errors; skipped = [int]$s.skipped
            }
            if ([int]$s.tests -lt 1 -or [int]$s.failures -ne 0 -or [int]$s.errors -ne 0 -or [int]$s.skipped -ne 0) { $valid = $false }
        }
        if ($valid) { $summary.status = 'PASS' }
        $json = $summary | ConvertTo-Json -Depth 8
        [IO.File]::WriteAllText((Join-Path $runDir 'summary.json'), $json, (New-Object Text.UTF8Encoding($false)))
        Write-Host "Evidence: $runDir"
        if (-not $valid) { throw 'Integration run did not pass; inspect summary.json and maven.log.' }
    }
} finally {
    $env:DOCKER_HOST = $previousDockerHost
    Pop-Location
}
