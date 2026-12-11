"""Run only selected System stories and preserve a verifiable, private run report."""

import argparse
import datetime
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[1]


def read(path):
    return json.loads(path.read_text(encoding="utf-8"))


def specs(suites):
    for suite in suites:
        yield from suite.get("specs", [])
        yield from specs(suite.get("suites", []))


def git(*args):
    return subprocess.check_output(["git", *args], cwd=REPO, text=True).strip()


def main():
    for stream in (sys.stdout, sys.stderr):
        if hasattr(stream, "reconfigure"):
            stream.reconfigure(encoding="utf-8", errors="replace")
    parser = argparse.ArgumentParser(description=__doc__)
    target = parser.add_mutually_exclusive_group(required=True)
    target.add_argument("--story", nargs="+", help="For example: US03 or US05 US06 US12")
    target.add_argument("--member", choices=["thuy", "uyen", "tung", "trung", "van"])
    target.add_argument("--shared", action="store_true", help="S00 authentication only")
    parser.add_argument("--list", action="store_true", help="Validate registration, then list without running")
    args = parser.parse_args()
    assignment = read(HERE / "assignments.json")
    selected = [s.upper() for s in (args.story or [])]
    if args.member:
        selected = [key for key, value in assignment["stories"].items() if value["owner"] == args.member]
    expected_ids = set()
    files = []
    if args.shared:
        files.append("S00-auth.spec.ts")
        expected_ids.update(f"TC_S00_{i:02d}" for i in range(1, 4))
    for story in selected:
        if story not in assignment["stories"]:
            raise SystemExit("Unknown story: " + story)
        number = story[2:]
        matches = sorted((HERE / "tests").glob(f"S{number}-*.spec.ts"))
        if len(matches) != 1:
            raise SystemExit(f"{story}: member must write exactly one tests/S{number}-*.spec.ts; found {len(matches)}. See README.md. No test has run.")
        files.append(matches[0].name)
        expected_ids.update(f"TC_S{number}_{i:02d}" for i in range(1, assignment["stories"][story]["cases"] + 1))
    local = HERE / ".local"
    if not (local / "runtime.json").exists() or not (local / "accounts.json").exists():
        raise SystemExit("Run python team/system/setup.py first")
    settings, accounts = read(local / "runtime.json"), read(local / "accounts.json")
    stamp = datetime.datetime.now(datetime.timezone.utc).strftime("%Y%m%dT%H%M%S%fZ")
    out = Path(settings["artifactRoot"]) / (stamp + "-" + ("S00" if args.shared else "-".join(selected)))
    out.mkdir(parents=True)
    profile = accounts["profiles"]["reception"]
    env = dict(os.environ, PLAYWRIGHT_BROWSERS_PATH=settings["browserPath"],
               PLAYWRIGHT_SKIP_BROWSER_GC="1", TEMP=settings["temporaryPath"], TMP=settings["temporaryPath"],
               ST_ARTIFACT_DIR=str(out), TEST_USER=profile["username"], TEST_PASS=profile["password"])
    npm = shutil.which("npm")
    if not npm:
        raise SystemExit("npm not found")
    command = [npm, "run", "pw:test", "--", *files, "--project=team-system"]
    listed = subprocess.run([*command, "--list", "--reporter=json"], cwd=HERE, env=env, capture_output=True, text=True, encoding="utf-8", errors="replace")
    if listed.returncode:
        print(listed.stdout + listed.stderr)
        raise SystemExit("Playwright registration failed")
    registration = json.loads(listed.stdout[listed.stdout.index("{"):])
    registered = list(specs(registration.get("suites", [])))
    actual_ids = {match.group(0) for spec in registered for match in re.finditer(r"TC_S\d{2}_\d{2}", spec["title"])}
    if actual_ids != expected_ids:
        raise SystemExit(f"Case IDs differ from the design. Missing: {sorted(expected_ids - actual_ids)}; extra: {sorted(actual_ids - expected_ids)}. No test has run.")
    count = sum(len(spec.get("tests", [])) for spec in registered)
    if count == 0:
        raise SystemExit("No registered tests; refusing an empty success")
    if args.shared and count != assignment["shared"]["loginProfiles"] + 2:
        raise SystemExit("S00 requires all 11 login profiles plus invalid login and logout")
    print(f"Registered {count} browser tests covering {len(actual_ids)} design case IDs", flush=True)
    if args.list:
        for spec in registered:
            print(spec["title"])
        return
    source_commit = git("rev-parse", "HEAD")
    source_status = git("status", "--porcelain")
    lock = REPO / "team/runtime/images.lock.json"
    observed = subprocess.run(["docker", "ps", "-a", "--filter", "label=com.docker.compose.project=openelis-team-330", "--format", "{{.Names}}"], capture_output=True, text=True, encoding="utf-8", errors="replace")
    if observed.returncode:
        raise SystemExit("Docker state cannot be verified; start Docker Desktop and the System stack")
    expected_images = read(lock)
    names = observed.stdout.splitlines()
    if not names:
        raise SystemExit("No System containers found; run python team/local.py up and check")
    inspected = subprocess.check_output(["docker", "inspect", *names], text=True, encoding="utf-8")
    running = [[c["Name"].lstrip("/"), c["Config"]["Image"], c["State"]["Status"]] for c in json.loads(inspected)]
    for item in expected_images:
        if item["service"] == "certs":
            continue
        match = [row for row in running if row[0] == f"openelis-team-330-{item['service']}-1"]
        if len(match) != 1 or match[0][1] != item["image"] or match[0][2] != "running":
            raise SystemExit("Runtime does not match images.lock.json: " + item["service"])
    completed = subprocess.run(command, cwd=HERE, env=env, capture_output=True, text=True, encoding="utf-8", errors="replace")
    (out / "console.txt").write_text(completed.stdout + completed.stderr, encoding="utf-8")
    report_path = out / "results.json"
    report = read(report_path) if report_path.exists() else {}
    stats = report.get("stats", {})
    summary = {
        "recordedAt": stamp, "sourceCommit": source_commit, "sourceDirty": bool(source_status),
        "selectedStories": selected, "sharedAuthentication": args.shared,
        "registeredTests": count, "caseIds": sorted(actual_ids), "stats": stats,
        "runtime": "published OpenELIS 3.3.0 images; not a deployment of group Java changes",
        "imageLockSha256": hashlib.sha256(lock.read_bytes()).hexdigest(),
        "runtimeImages": running, "node": subprocess.check_output(["node", "--version"], text=True).strip(),
        "exitCode": completed.returncode,
    }
    executed = [test for spec in specs(report.get("suites", [])) for test in spec.get("tests", [])]
    actual_passes = sum(1 for test in executed if test.get("expectedStatus") == "passed"
                        and len(test.get("results", [])) == 1 and test["results"][0].get("status") == "passed")
    summary["actualPassedTests"] = actual_passes
    successful = (completed.returncode == 0 and actual_passes == count and stats.get("expected") == count
                  and stats.get("unexpected", 0) == 0 and stats.get("skipped", 0) == 0
                  and stats.get("flaky", 0) == 0)
    summary["verdict"] = "PASS" if successful else "FAIL"
    (out / "summary.json").write_text(json.dumps(summary, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(completed.stdout)
    if completed.stderr:
        print(completed.stderr, file=sys.stderr)
    print("VERDICT " + summary["verdict"] + "; artifacts: " + str(out))
    print("HTML: npm --prefix team/system run pw:report -- \"" + str(out / "html") + "\"")
    raise SystemExit(0 if successful else 1)


if __name__ == "__main__":
    main()
