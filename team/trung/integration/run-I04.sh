#!/usr/bin/env bash
# macOS/Linux counterpart of team/integration/run.ps1 for Trung's I04 evidence.
# Usage: team/trung/integration/run-I04.sh [I04|Smoke] [repeat]
# Each iteration is its own Maven run (its own PostgreSQL container). Writes
# maven.log, surefire XML and summary.json to team/evidence/integration/I04/.
set -euo pipefail

cd "$(dirname "$0")/../../.."
suite="${1:-I04}"
repeat="${2:-1}"
case "$suite" in
I04)
    class=I04ValidationQueueIntegrationTest
    out=team/evidence/integration/I04
    ;;
Smoke)
    class=TeamIntegrationEnvironmentSmokeTest
    out=team/evidence/integration/I04/smoke
    ;;
*)
    echo "unknown suite: $suite" >&2
    exit 2
    ;;
esac

if [ -x /usr/libexec/java_home ]; then
    JAVA_HOME="$(/usr/libexec/java_home -v 21)"
    export JAVA_HOME
fi
if [ -z "${DOCKER_HOST:-}" ]; then
    DOCKER_HOST="$(docker context inspect "$(docker context show)" --format '{{.Endpoints.docker.Host}}')"
    export DOCKER_HOST
fi

commit="$(git rev-parse HEAD)"
dirty=false
if [ -n "$(git status --porcelain -- src team/trung)" ]; then
    dirty=true
fi
report="target/surefire-reports/TEST-org.openelisglobal.team.integration.$class.xml"
args=(-B -s team/integration/settings.xml "-Dtest=$class" -DfailIfNoTests=true
    -Dsurefire.failIfNoSpecifiedTests=true -DskipTests=false -Dmaven.test.skip=false test)

status=0
for iteration in $(seq 1 "$repeat"); do
    dir="$out/run-$iteration"
    mkdir -p "$dir"
    rm -f "$report"
    set +e
    mvn "${args[@]}" >"$dir/maven.log" 2>&1
    exit_code=$?
    set -e
    if [ -f "$report" ]; then
        # Drop <properties>: machine paths and JVM settings, not test results.
        sed '/<properties>/,/<\/properties>/d' "$report" >"$dir/surefire.xml"
    fi
    python3 -I - "$dir" "$suite" "$class" "$iteration" "$commit" "$dirty" "$exit_code" \
        "$(docker version --format '{{.Server.Version}}')" "$(java -version 2>&1 | head -1)" "${args[*]}" <<'PY' || status=1
import datetime, json, os, sys
import xml.etree.ElementTree as ET

d, suite, cls, it, commit, dirty, code, docker, java, args = sys.argv[1:]
summary = {
    "source_commit": commit, "source_dirty": dirty == "true", "suite": suite,
    "expected_classes": [cls], "iteration": int(it), "java": java,
    "docker_server": docker,
    "postgres_image": "postgres:14.4@sha256:9ceb24f8c5f15c053d973a3610866f473690875dc13eb3282b45302189321040",
    "recorded_at_utc": datetime.datetime.now(datetime.timezone.utc).isoformat(),
    "status": "FAIL", "reports": [], "command_arguments": args.split(" "),
    "maven_exit_code": int(code),
}
xml = os.path.join(d, "surefire.xml")
if os.path.exists(xml):
    r = ET.parse(xml).getroot()
    rep = {k: int(r.get(k)) for k in ("tests", "failures", "errors", "skipped")}
    rep["class"] = r.get("name")
    summary["reports"].append(rep)
    ok = (code == "0" and rep["tests"] > 0 and rep["failures"] == rep["errors"] == rep["skipped"] == 0
          and summary["source_dirty"] is False)
    summary["status"] = "PASS" if ok else "FAIL"
with open(os.path.join(d, "summary.json"), "w") as f:
    json.dump(summary, f, indent=2)
    f.write("\n")
print(f"{suite} run {it}: {summary['status']} {summary['reports']}")
sys.exit(0 if summary["status"] == "PASS" else 1)
PY
done
exit "$status"
