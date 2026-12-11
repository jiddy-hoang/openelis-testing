"""Prepare the small System runner and private accounts on the local test stack."""

import argparse
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[1]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--runtime-root", type=Path, default=REPO,
                        help="Checkout that owns the running team/local.py stack")
    parser.add_argument("--cache-root", type=Path,
                        help="Optional disk with space for Chromium, temporary files and reports")
    parser.add_argument("--skip-install", action="store_true", help="Reuse already installed npm packages and browser")
    args = parser.parse_args()
    previous_file = HERE / ".local/runtime.json"
    previous = json.loads(previous_file.read_text(encoding="utf-8")) if previous_file.exists() else {}
    cache = (args.cache_root or Path(previous.get("browserPath", str(HERE / ".local/cache/browsers"))).parent).resolve()
    settings = {
        "runtimeRoot": str(args.runtime_root.resolve()),
        "browserPath": str(cache / "browsers"),
        "temporaryPath": str(cache / "tmp"),
        "artifactRoot": str(cache / "artifacts"),
    }
    certificate = args.runtime_root.resolve() / "team/runtime/.local/tls/localhost.crt"
    if not certificate.exists():
        raise SystemExit("Start the System stack first: python team/local.py up; python team/local.py check")
    for key in ("browserPath", "temporaryPath", "artifactRoot"):
        Path(settings[key]).mkdir(parents=True, exist_ok=True)
    previous_file.parent.mkdir(parents=True, exist_ok=True)
    previous_file.write_text(json.dumps(settings, indent=2) + "\n", encoding="utf-8")
    env = dict(os.environ, PLAYWRIGHT_BROWSERS_PATH=settings["browserPath"],
               PLAYWRIGHT_SKIP_BROWSER_GC="1", TEMP=settings["temporaryPath"], TMP=settings["temporaryPath"])
    npm = shutil.which("npm")
    node = shutil.which("node")
    if not npm or not node:
        raise SystemExit("Install Node.js >=20 with npm before setup")
    version = subprocess.check_output([node, "--version"], text=True).strip()
    if int(version.lstrip("v").split(".")[0]) < 20:
        raise SystemExit("Node.js >=20 required; found " + version)
    if not args.skip_install:
        subprocess.run([npm, "ci", "--ignore-scripts", "--no-audit", "--no-fund"], cwd=HERE, env=env, check=True)
        subprocess.run([npm, "run", "pw:install"], cwd=HERE, env=env, check=True)
    subprocess.run([sys.executable, str(HERE / "bootstrap.py"), "--runtime-root", str(args.runtime_root.resolve())],
                   cwd=REPO, env=env, check=True)
    print("System runner prepared. Next: python team/system/run.py --shared")
    print("US03 example: python team/system/run.py --story US03")
    print("Other stories: members write their assigned scripts before running them.")


if __name__ == "__main__":
    main()
