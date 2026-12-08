param(
    [string]$Maven = 'mvn',
    [string]$LocalRepository
)

$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
$mavenOptions = @('-B', '-s', (Join-Path $PSScriptRoot 'settings.xml'))
if ($LocalRepository) { $mavenOptions += "-Dmaven.repo.local=$LocalRepository" }
$sourceCommit = git -C $root rev-parse HEAD
if ($LASTEXITCODE -ne 0) { throw 'Cannot identify source commit' }
$sourcePaths = @(
    'src/main/java/org/openelisglobal/result/service/ResultServiceImpl.java',
    'src/test/java/org/openelisglobal/result/service/U03GetSimpleResultValueTest.java',
    'src/test/java/org/openelisglobal/result/service/U04GetMultiSelectSelectedIdValuesTest.java'
)
git -C $root diff --quiet HEAD -- $sourcePaths
if ($LASTEXITCODE -ne 0) { throw 'Commit the source/test files before recording evidence' }
foreach ($path in $sourcePaths) {
    git -C $root ls-files --error-unmatch -- $path | Out-Null
    if ($LASTEXITCODE -ne 0) { throw "Not committed: $path" }
}
$runs = @(
    @{ unit = 'U03'; suite = 'U03GetSimpleResultValueTest'; method = 'getSimpleResultValue'; count = 33 },
    @{ unit = 'U04'; suite = 'U04GetMultiSelectSelectedIdValuesTest'; method = 'getMultiSelectSelectedIdValues'; count = 13 }
)
$summary = [ordered]@{
    source_commit = $sourceCommit
    recorded_at_utc = [DateTime]::UtcNow.ToString('o')
    scope = 'Only Uyen U03 and U04; independent execution data per suite. Not full CI or team test results.'
    units = @()
}
Push-Location $root
try {
    foreach ($run in $runs) {
        $unit = $run.unit
        $directory = Join-Path $PSScriptRoot "evidence/$unit"
        New-Item -ItemType Directory -Force $directory | Out-Null
        $execFile = Join-Path $root "target/uyen-$unit.exec"
        # append=false creates fresh coverage without deleting any existing evidence.
        $testArgs = $mavenOptions + @(
            "-Dtest=$($run.suite)", '-DfailIfNoTests=true',
            '-Djacoco.append=false', "-Djacoco.destFile=$execFile",
            '-Dsurefire.useFile=true', 'test'
        )
        & $Maven @testArgs 2>&1 | Tee-Object -FilePath (Join-Path $directory 'test.log')
        if ($LASTEXITCODE -ne 0) { throw "$unit Maven test failed" }
        $suiteFile = Join-Path $root "target/surefire-reports/TEST-org.openelisglobal.result.service.$($run.suite).xml"
        [xml]$suite = Get-Content -LiteralPath $suiteFile -Raw
        if ([int]$suite.testsuite.tests -ne $run.count -or [int]$suite.testsuite.failures -ne 0 -or
            [int]$suite.testsuite.errors -ne 0 -or [int]$suite.testsuite.skipped -ne 0) {
            throw "$unit unexpected test counts"
        }
        Copy-Item -LiteralPath $suiteFile -Destination (Join-Path $directory 'surefire.xml')
        $reportArgs = $mavenOptions + @('-f', (Join-Path $PSScriptRoot 'report-pom.xml'), "-Dunit=$unit", 'jacoco:report')
        & $Maven @reportArgs 2>&1 | Tee-Object -FilePath (Join-Path $directory 'report.log')
        if ($LASTEXITCODE -ne 0) { throw "$unit JaCoCo report failed" }
        $xmlPath = Join-Path $directory 'jacoco/jacoco.xml'
        [xml]$coverage = Get-Content -LiteralPath $xmlPath -Raw
        $method = $coverage.report.package.class.method | Where-Object name -EQ $run.method
        if (@($method).Count -ne 1) { throw "$unit target method not found" }
        $counters = [ordered]@{}
        foreach ($counter in $method.counter) {
            $counters[$counter.type] = @{ covered = [int]$counter.covered; missed = [int]$counter.missed }
        }
        $summary.units += [ordered]@{
            unit = $unit; suite = $run.suite; method = $run.method
            tests = [int]$suite.testsuite.tests; failures = 0; errors = 0; skipped = 0
            counters = $counters
            xml_sha256 = (Get-FileHash -LiteralPath $xmlPath -Algorithm SHA256).Hash.ToLowerInvariant()
        }
    }
    $summary | ConvertTo-Json -Depth 10 | Set-Content -LiteralPath (Join-Path $PSScriptRoot 'evidence/summary.json') -Encoding UTF8
} finally {
    Pop-Location
}
