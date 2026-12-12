import fs from "node:fs";
import { getConfigDir, getConfigPath, getSecretsPath } from "../utils/paths.js";
import { configSchema, secretsSchema } from "../config/schema.js";

function ensureConfigDir() {
  fs.mkdirSync(getConfigDir(), { recursive: true, mode: 0o700 });
}

export function saveConfig(config) {
  const valid = configSchema.parse(config);
  ensureConfigDir();
  fs.writeFileSync(getConfigPath(), JSON.stringify(valid, null, 2) + "\n");
  return valid;
}

export function loadConfig() {
  const file = getConfigPath();
  if (!fs.existsSync(file)) {
    return null;
  }
  const raw = JSON.parse(fs.readFileSync(file, "utf8"));
  return configSchema.parse(raw);
}
export function saveSecrets(secrets) {
  const valid = secretsSchema.parse(secrets);
  ensureConfigDir();
  const file = getSecretsPath();
  fs.writeFileSync(file, JSON.stringify(valid, null, 2) + "\n", {
    mode: 0o600,
  });
  fs.chmodSync(file, 0o600);
  return valid;
}

export function loadSecrets() {
  const file = getSecretsPath();
  if (!fs.existsSync(file)) {
    return {};
  }
  const raw = JSON.parse(fs.readFileSync(file, "utf8"));
  return secretsSchema.parse(raw);
}
