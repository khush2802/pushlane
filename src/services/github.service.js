const DEVICE_CODE_URL = "https://github.com/login/device/code";
const ACCESS_TOKEN_URL = "https://github.com/login/oauth/access_token";
const DEVICE_GRANT = "urn:ietf:params:oauth:grant-type:device_code";
const API_URL = "https://api.github.com";

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function githubHeaders(token) {
  return {
    Accept: "application/vnd.github+json",
    Authorization: `Bearer ${token}`,
    "X-GitHub-Api-Version": "2022-11-28",
    "User-Agent": "pushlane",
  };
}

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
    headers: githubHeaders(token),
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

function nextPageUrl(linkHeader) {
  if (!linkHeader) return null;
  for (const part of linkHeader.split(",")) {
    const match = part.match(/<([^>]+)>;\s*rel="next"/);
    if (match) return match[1];
  }
  return null;
}

export async function listRepos({ token, fetchFn = fetch }) {
  const repos = [];
  let url = `${API_URL}/user/repos?per_page=100&sort=updated`;

  while (url) {
    const res = await fetchFn(url, { headers: githubHeaders(token) });

    if (res.status === 401) {
      throw new Error("GitHub rejected the token. Run pushlane login again.");
    }
    if (!res.ok) {
      throw new Error(`GitHub returned HTTP ${res.status} while listing repos`);
    }

    const page = await res.json();
    for (const r of page) {
      repos.push({
        fullName: r.full_name,
        private: r.private,
        defaultBranch: r.default_branch,
        canAdmin: Boolean(r.permissions?.admin),
      });
    }

    url = nextPageUrl(res.headers.get("link"));
  }

  return repos;
}
export async function createOrUpdateWebhook({
  token,
  repo,
  url,
  secret,
  fetchFn = fetch,
}) {
  const hooksUrl = `${API_URL}/repos/${repo}/hooks`;

  const listRes = await fetchFn(`${hooksUrl}?per_page=100`, {
    headers: githubHeaders(token),
  });

  if (listRes.status === 404) {
    throw new Error(
      `Can't manage webhooks on ${repo}. Check the repo name and that you're an admin of it.`,
    );
  }
  if (!listRes.ok) {
    throw new Error(
      `GitHub returned HTTP ${listRes.status} while listing webhooks`,
    );
  }

  const hooks = await listRes.json();
  const existing = hooks.find((h) => h.config?.url === url);

  const settings = {
    active: true,
    events: ["push"],
    config: { url, content_type: "json", secret, insecure_ssl: "0" },
  };

  const res = await fetchFn(
    existing ? `${hooksUrl}/${existing.id}` : hooksUrl,
    {
      method: existing ? "PATCH" : "POST",
      headers: { ...githubHeaders(token), "Content-Type": "application/json" },
      body: JSON.stringify(existing ? settings : { name: "web", ...settings }),
    },
  );

  if (res.status === 422) {
    const err = await res.json();
    throw new Error(
      `GitHub rejected the webhook: ${err.errors?.[0]?.message || err.message}`,
    );
  }
  if (!res.ok) {
    throw new Error(
      `GitHub returned HTTP ${res.status} while saving the webhook`,
    );
  }

  const hook = await res.json();
  return { id: hook.id, action: existing ? "updated" : "created" };
}
