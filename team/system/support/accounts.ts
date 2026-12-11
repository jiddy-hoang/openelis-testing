import fs from "node:fs";
import path from "node:path";

export type Profile = {
  username: string;
  password: string;
  systemUserId: string;
  expectedGlobalRoles: string[];
  expectedLabRoles: Record<string, string[]>;
};

export function accounts(): {
  baseURL: string;
  profiles: Record<string, Profile>;
} {
  const file = path.resolve(__dirname, "../.local/accounts.json");
  if (!fs.existsSync(file))
    throw new Error(
      "Run python team/system/bootstrap.py before the System suite",
    );
  return JSON.parse(fs.readFileSync(file, "utf8"));
}

export function account(key: string): Profile {
  const profile = accounts().profiles[key];
  if (!profile || !profile.systemUserId)
    throw new Error(`Profile ${key} has not been prepared and verified`);
  return profile;
}
