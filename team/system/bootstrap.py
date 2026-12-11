"""Prepare owned local System-Test accounts through the real application API."""

import argparse
import datetime
import http.cookiejar
import json
import os
from pathlib import Path
import secrets
import ssl
import urllib.error
import urllib.parse
import urllib.request

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[1]
LOCAL = HERE / ".local"
BASE = "https://localhost:18443"
API = "/api/OpenELIS-Global"


class Client:
    def __init__(self, certificate, username, password):
        self.opener = urllib.request.build_opener(
            urllib.request.ProxyHandler({}),
            urllib.request.HTTPSHandler(
                context=ssl.create_default_context(cafile=str(certificate))
            ),
            urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()),
        )
        self.csrf = ""
        self.request("/session")
        payload = urllib.parse.urlencode(
            {"loginName": username, "password": password}
        ).encode()
        self.request("/ValidateLogin?apiCall=true", payload, form=True)
        self.session = self.request("/session")
        if not self.session.get("authenticated"):
            raise RuntimeError(f"Login did not authenticate {username}")
        self.csrf = self.session.get("csrf", "")

    def request(self, path, data=None, form=False):
        headers = {}
        if data is not None:
            headers["X-CSRF-Token"] = self.csrf
            if form:
                headers["Content-Type"] = "application/x-www-form-urlencoded"
            else:
                headers["Content-Type"] = "application/json"
                data = json.dumps(data).encode()
        req = urllib.request.Request(BASE + API + path, data=data, headers=headers)
        try:
            with self.opener.open(req, timeout=60) as response:
                body = response.read()
                try:
                    return json.loads(body)
                except ValueError:
                    return {"httpStatus": response.status}
        except urllib.error.HTTPError as error:
            # Never print a request body or credentials in errors.
            raise RuntimeError(f"{path.split('?')[0]} returned HTTP {error.code}") from None


def save(path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = path.with_suffix(".tmp")
    temporary.write_text(json.dumps(value, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    temporary.replace(path)


def list_users(client):
    result = []
    offset = 1
    while True:
        page = client.request(f"/rest/SearchUnifiedSystemUserMenu?search=N&startingRecNo={offset}")
        rows = page.get("menuList", [])
        result.extend(rows)
        if not rows or len(result) >= int(page.get("totalRecordCount", len(result))):
            break
        offset += len(rows)
    return {user["loginName"]: user for user in result}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--runtime-root", type=Path, default=REPO)
    args = parser.parse_args()
    certificate = args.runtime_root.resolve() / "team/runtime/.local/tls/localhost.crt"
    if not certificate.is_file():
        raise SystemExit("Run python team/local.py up and check first; or provide --runtime-root <running-checkout>.")

    LOCAL.mkdir(parents=True, exist_ok=True)
    profiles = json.loads((HERE / "profiles.json").read_text(encoding="utf-8"))
    private_file = LOCAL / "accounts.json"
    manifest = json.loads(private_file.read_text(encoding="utf-8")) if private_file.exists() else {
        "version": 1, "baseURL": BASE, "profiles": {}
    }
    if manifest.get("baseURL") != BASE:
        raise SystemExit("Refusing to reuse account credentials for a different application URL")
    admin = Client(certificate, os.environ.get("ST_ADMIN_USER", "admin"), os.environ.get("ST_ADMIN_PASSWORD", "adminADMIN!"))
    if "Global Administrator" not in admin.session.get("roles", []):
        raise SystemExit("Bootstrap requires the local administrator, not a business-role account")
    form = admin.request("/rest/UnifiedSystemUser")
    role_ids = {role["roleName"].strip(): role["roleId"] for role in form["globalRoles"] + form["labUnitRoles"]}
    sections = {section["value"]: section["id"] for section in form["testSections"]}
    users = list_users(admin)
    report = []
    for key, profile in profiles.items():
        login = profile["login"]
        owned = manifest["profiles"].get(key)
        existing = users.get(login)
        if existing and owned and owned.get("pendingCreation"):
            recovered = Client(certificate, login, owned["password"]).session
            if str(recovered["userId"]) != str(existing["systemUserId"]):
                raise SystemExit(f"Pending account identity mismatch for {login}")
            owned["combinedUserID"] = existing["combinedUserID"]
        if existing and (not owned or owned.get("combinedUserID") != existing["combinedUserID"]):
            raise SystemExit(f"Refusing to change existing unowned account {login}. Restore its .local/accounts.json or use a separate test DB.")
        password = owned["password"] if owned else "Aa9!" + secrets.token_hex(9)
        payload = {
            "systemUserId": existing["systemUserId"] if existing else "",
            "loginUserId": existing["loginUserId"] if existing else "",
            "userLoginName": login, "userPassword": password, "confirmPassword": password,
            "userFirstName": "System", "userLastName": "Test " + key.replace("_", " ").title(),
            "expirationDate": form["expirationDate"], "timeout": "120",
            "accountLocked": "N", "accountDisabled": "N", "accountActive": "Y",
            "selectedRoles": [role_ids[name] for name in profile["global"]],
            "selectedTestSectionLabUnits": {
                sections[lab]: [role_ids[name] for name in names] for lab, names in profile["labs"].items()
            },
            "selectedLabUnitRoles": [], "testSectionId": "",
            "allowCopyUserRoles": "N", "systemUserIdToCopy": "",
        }
        if existing:
            previous = admin.request("/rest/UnifiedSystemUser?ID=" + existing["combinedUserID"])
            payload["systemUserLastupdated"] = previous.get("systemUserLastupdated")
        if not existing:
            manifest["profiles"][key] = {
                "username": login, "password": password, "pendingCreation": True,
                "confirmedAbsentAt": datetime.datetime.now(datetime.timezone.utc).isoformat(),
            }
            save(private_file, manifest)
        response = admin.request("/rest/UnifiedSystemUser", payload)
        users = list_users(admin)
        created = users.get(login)
        if not created or not str(response.get("forward", "")).startswith("redirect:"):
            raise RuntimeError(
                f"Application did not save account {login}: forward={response.get('forward')}; "
                f"listed={sorted(users)}. Inspect server validation, not credentials."
            )
        manifest["profiles"][key] = {
            "username": login, "password": password,
            "combinedUserID": created["combinedUserID"],
            "systemUserId": created["systemUserId"],
            "expectedGlobalRoles": profile["global"], "expectedLabRoles": profile["labs"],
        }
        # Persist immediately so a later interruption never turns an owned account into an unowned one.
        save(private_file, manifest)
        verified = Client(certificate, login, password).session
        expected_roles = set(profile["global"]) | {name for names in profile["labs"].values() for name in names}
        actual_roles = set(verified.get("roles", []))
        if actual_roles != expected_roles:
            raise RuntimeError(f"Role mismatch for {login}: expected {sorted(expected_roles)}, got {sorted(actual_roles)}")
        actual_labs = {lab: sorted(names) for lab, names in verified.get("userLabRolesMap", {}).items()}
        if actual_labs != {lab: sorted(names) for lab, names in profile["labs"].items()}:
            raise RuntimeError(f"Lab-unit scope mismatch for {login}")
        report.append({"profile": key, "username": login, "userId": verified["userId"], "roles": sorted(actual_roles), "labRoles": actual_labs, "authenticated": True})
        print(f"ACCOUNT_READY {key}: verified real login and exact roles", flush=True)

    manifest["runtimeRoot"] = str(args.runtime_root.resolve())
    save(private_file, manifest)
    save(LOCAL / "bootstrap-report.json", {
        "recordedAt": datetime.datetime.now(datetime.timezone.utc).isoformat(),
        "baseURL": BASE, "tlsVerified": True, "profiles": report,
        "scope": "Account preparation only; no business User Story verdict implied",
    })
    print(f"READY {len(report)} profiles; passwords only in ignored .local/accounts.json")


if __name__ == "__main__":
    main()
