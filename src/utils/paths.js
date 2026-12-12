import os from "node:os";
import path from "node:path";

export function getConfigDir() {
  if (process.env.PUSHLANE_HOME) return process.env.PUSHLANE_HOME;
  const base =
    process.env.XDG_CONFIG_HOME || path.join(os.homedir(), ".config");
  return path.join(base, "pushlane");
}

export function getConfigPath() {
  return path.join(getConfigDir(), "config.json");
}

export function getSecretsPath() {
  return path.join(getConfigDir(), "secrets.json");
}
