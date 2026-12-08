#!/usr/bin/env bash
# Runs the U07 and U08 suites one at a time, each with fresh coverage data, and
# writes the log, surefire XML and JaCoCo HTML/XML to team/evidence/unit-U07-U08/.
# Needs Java 21, Maven and an installed dataexport submodule.
set -euo pipefail

cd "$(dirname "$0")/../.."
if [ -x /usr/libexec/java_home ]; then
    JAVA_HOME="$(/usr/libexec/java_home -v 21)"
    export JAVA_HOME
fi

evidence=team/evidence/unit-U07-U08
mvn_cmd=(mvn -B -s team/uyen/settings.xml)

for pair in U07:U07ResultFlagTest U08:U08IsClearTest; do
    unit="${pair%%:*}"
    suite="${pair##*:}"
    mkdir -p "$evidence/$unit"
    "${mvn_cmd[@]}" "-Dtest=$suite" -DfailIfNoTests=true -Djacoco.append=false \
        "-Djacoco.destFile=$PWD/target/trung-$unit.exec" test 2>&1 | tee "$evidence/$unit/test.log"
    # Drop <properties>: it lists machine paths and JVM settings, not test results.
    sed '/<properties>/,/<\/properties>/d' \
        "target/surefire-reports/TEST-org.openelisglobal.resultvalidation.util.$suite.xml" >"$evidence/$unit/surefire.xml"
    "${mvn_cmd[@]}" -f team/unit-test/U07-U08-report-pom.xml "-Dunit=$unit" jacoco:report 2>&1 |
        tee "$evidence/$unit/report.log"
done

git rev-parse HEAD >"$evidence/source-commit.txt"
