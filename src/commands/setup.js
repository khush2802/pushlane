import { search, input, number, select } from "@inquirer/prompts";
import {
  listRepos,
  createOrUpdateWebhook,
} from "../services/github.service.js";
import {
  loadConfig,
  saveConfig,
  loadSecrets,
  saveSecrets,
} from "../services/config.service.js";
import { generateWebhookSecret } from "../utils/secret.js";

const realPrompts = { search, input, number, select };

export async function setup({
  prompts = realPrompts,
  fetchFn = fetch,
  log = console.log,
} = {}) {
  const secrets = loadSecrets();
  if (!secrets.githubToken) {
    throw new Error("You're not logged in. Run pushlane login first.");
  }
  const token = secrets.githubToken;
  const previous = loadConfig() ?? {};

  log("Loading your repos...");
  const repos = (await listRepos({ token, fetchFn })).filter((r) => r.canAdmin);
  if (repos.length === 0) {
    throw new Error(
      "No repos found where you're an admin, so no webhook can be created.",
    );
  }

  const repo = await prompts.search({
    message: "Which repo should pushlane deploy?",
    source: (term = "") =>
      repos
        .filter((r) => r.fullName.toLowerCase().includes(term.toLowerCase()))
        .map((r) => ({
          name: r.private ? `${r.fullName} (private)` : r.fullName,
          value: r.fullName,
        })),
  });
  const defaultBranch = repos.find((r) => r.fullName === repo).defaultBranch;

  const publicUrl = await prompts.input({
    message: "Public URL GitHub can reach:",
    default: previous.publicUrl,
    validate: (v) =>
      /^https?:\/\/[^\s/]+$/.test(v) ||
      'Like "https://abc.ngrok-free.app" (no path, no trailing slash)',
  });
  const port = await prompts.number({
    message: "Port pushlane serve listens on:",
    default: previous.port ?? 3000,
    min: 1,
    max: 65535,
    required: true,
  });
  const route = await prompts.input({
    message: "Webhook route:",
    default: previous.route ?? "/webhook",
    validate: (v) => v.startsWith("/") || 'Route must start with "/"',
  });
  const branch = await prompts.input({
    message: "Branch to deploy:",
    default: previous.branch ?? defaultBranch,
  });
  const preset = await prompts.select({
    message: "How is the app built?",
    choices: [
      { name: "Node.js", value: "node" },
      { name: "Python", value: "python" },
      { name: "Go", value: "go" },
      { name: "Docker", value: "docker" },
    ],
    default: previous.preset,
  });
  const alerts = await prompts.select({
    message: "Deploy alerts:",
    choices: [
      { name: "None", value: "none" },
      { name: "Discord", value: "discord" },
      { name: "Email", value: "email" },
      { name: "Both", value: "both" },
    ],
    default: previous.alerts ?? "none",
  });

  const config = saveConfig({
    repo,
    publicUrl,
    port,
    route,
    branch,
    preset,
    alerts,
  });

  const webhookUrl = `${config.publicUrl}${config.route}`;
  const webhookSecret = generateWebhookSecret();
  const hook = await createOrUpdateWebhook({
    token,
    repo,
    url: webhookUrl,
    secret: webhookSecret,
    fetchFn,
  });

  saveSecrets({ ...secrets, webhookSecret });

  log(
    `Webhook ${hook.action}: ${webhookUrl} → push events on ${config.branch}`,
  );
  if (hook.action === "updated") {
    log(
      "⚠ The webhook secret was rotated. If pushlane serve runs on another machine, run setup there instead.",
    );
  }
  log("Setup done. Next: run pushlane serve on this machine.");
  return { config, hook };
}
