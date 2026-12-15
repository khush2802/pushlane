const DEVICE_CODE_URL = "https://github.com/login/device/code";
const ACCESS_TOKEN_URL = "https://github.com/login/oauth/access_token";
const DEVICE_GRANT = "urn:ietf:params:oauth:grant-type:device_code";
const API_URL = "https://api.github.com";

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export async function requestDeviceCode({ clientId, scope, fetchFn = fetch }) {
  const res = await fetchFn(DEVICE_CODE_URL, {
    method: "POST",
    headers: { Accept: "application/json" },
    body: new URLSearchParams({ client_id: clientId, scope }),
  });

  if (!res.ok) {
    throw new Error(
      `GitHub returned HTTP ${res.status} when asking for a device code`,
    );
  }

  const data = await res.json();

  if (data.error) {
    throw new Error(
      `GitHub refused the device code request: ${data.error_description || data.error}`,
    );
  }

  return {
    deviceCode: data.device_code,
    userCode: data.user_code,
    verificationUri: data.verification_uri,
    expiresIn: data.expires_in,
    interval: data.interval,
  };
}

export async function pollForToken({
  clientId,
  deviceCode,
  interval,
  expiresIn,
  fetchFn = fetch,
  sleepFn = sleep,
}) {
  let waitSeconds = interval;
  const deadline = Date.now() + expiresIn * 1000;

  while (Date.now() < deadline) {
    await sleepFn(waitSeconds * 1000);

    const res = await fetchFn(ACCESS_TOKEN_URL, {
      method: "POST",
      headers: { Accept: "application/json" },
      body: new URLSearchParams({
        client_id: clientId,
        device_code: deviceCode,
        grant_type: DEVICE_GRANT,
      }),
    });

    if (!res.ok) {
      throw new Error(
        `GitHub returned HTTP ${res.status} while waiting for login`,
      );
    }

    const data = await res.json();

    if (data.access_token) {
      return data.access_token;
    }

    switch (data.error) {
      case "authorization_pending":
        break;
      case "slow_down":
        waitSeconds = data.interval ?? waitSeconds + 5;
        break;
      case "expired_token":
        throw new Error("The login code expired. Run pushlane login again.");
      case "access_denied":
        throw new Error("Login was cancelled on GitHub.");
      default:
        throw new Error(
          `GitHub login failed: ${data.error_description || data.error}`,
        );
    }
  }

  throw new Error("The login code expired. Run pushlane login again.");
}

export async function getUser({ token, fetchFn = fetch }) {
  const res = await fetchFn(`${API_URL}/user`, {
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${token}`,
      "X-GitHub-Api-Version": "2022-11-28",
      "User-Agent": "pushlane",
    },
  });

  if (res.status === 401) {
    throw new Error("GitHub rejected the token. Run pushlane login again.");
  }

  if (!res.ok) {
    throw new Error(
      `GitHub returned HTTP ${res.status} when checking the token`,
    );
  }

  const user = await res.json();

  const scopes = (res.headers.get("x-oauth-scopes") || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  return { login: user.login, scopes };
}
