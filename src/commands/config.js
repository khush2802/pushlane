import { loadConfig, loadSecrets } from "../services/config.service.js";
import { getConfigPath } from "../utils/paths.js";
import { mask } from "../utils/mask.js";

export function configShowCommand() {
  const config = loadConfig();
  const secrets = loadSecrets();

  if (!config) {
    console.log("No config yet. Run pushlane setup first.");
  } else {
    console.log(`Config (${getConfigPath()}):`);
    for (const [key, value] of Object.entries(config)) {
      console.log(`  ${key}: ${value}`);
    }
  }

  console.log("Secrets:");
  console.log(`  githubToken: ${mask(secrets.githubToken)}`);
  console.log(`  webhookSecret: ${mask(secrets.webhookSecret)}`);
}
