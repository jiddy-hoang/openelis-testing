import { execFileSync } from "node:child_process";
// Fixture setup/readback only, pinned local stack.
export function query(input: string) {
  return execFileSync(
    "docker",
    [
      "exec",
      "-i",
      "openelis-team-330-db.openelis.org-1",
      "psql",
      "-X",
      "-qAt",
      "-v",
      "ON_ERROR_STOP=1",
      "-U",
      "clinlims",
      "-d",
      "clinlims",
    ],
    {
      input: "SET search_path TO clinlims;\n" + input,
      encoding: "utf8",
      timeout: 15000,
    },
  ).trim();
}
