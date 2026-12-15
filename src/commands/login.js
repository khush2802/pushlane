import {
  requestDeviceCode,
  pollForToken,
  getUser,
} from "../services/github.service.js";
import { getClientId, SCOPES } from "../config/github.js";
import { loadSecrets, saveSecrets } from "../services/config.service.js";

export async function login({
  fetchFn = fetch,
  sleepFn,
  log = console.log,
} = {}) {
  const clientId = getClientId();

  const device = await requestDeviceCode({ clientId, scope: SCOPES, fetchFn });

  log(
    `Open ${device.verificationUri} in your browser and enter the code: ${device.userCode}`,
  );
  log("Waiting for you to approve...");

  const token = await pollForToken({
    clientId,
    deviceCode: device.deviceCode,
    interval: device.interval,
    expiresIn: device.expiresIn,
    fetchFn,
    sleepFn,
  });

  const user = await getUser({ token, fetchFn });

  if (!user.scopes.includes("repo")) {
    throw new Error(
      `The token is missing the "repo" scope (got: ${user.scopes.join(", ") || "none"}). Run pushlane login again.`,
    );
  }

  const secrets = loadSecrets();
  secrets.githubToken = token;
  saveSecrets(secrets);

  log(`Logged in as ${user.login}. Token saved.`);
  return user;
}

export function logout({ log = console.log } = {}) {
  const secrets = loadSecrets();

  if (!secrets.githubToken) {
    log("You're not logged in.");
    return;
  }

  delete secrets.githubToken;
  saveSecrets(secrets);

  log("Logged out. The token was removed from this computer.");
  log(
    "To revoke it on GitHub too: Settings → Applications → Authorized OAuth Apps → pushlane → Revoke.",
  );
}
