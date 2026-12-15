import { test } from "node:test";
import assert from "node:assert/strict";
import {
  requestDeviceCode,
  pollForToken,
  getUser,
  listRepos,
  createOrUpdateWebhook,
} from "../src/services/github.service.js";
import { fakeFetch, recordingSleep } from "./helpers.js";

const deviceReply = {
  body: {
    device_code: "dev123",
    user_code: "ABCD-1234",
    verification_uri: "https://github.com/login/device",
    expires_in: 900,
    interval: 5,
  },
};

test("requestDeviceCode sends client id and scope, returns camelCase fields", async () => {
  const fetchFn = fakeFetch([deviceReply]);

  const result = await requestDeviceCode({
    clientId: "client-1",
    scope: "repo",
    fetchFn,
  });

  const { url, options } = fetchFn.calls[0];
  assert.equal(url, "https://github.com/login/device/code");
  assert.equal(options.method, "POST");
  assert.equal(options.body.get("client_id"), "client-1");
  assert.equal(options.body.get("scope"), "repo");
  assert.deepEqual(result, {
    deviceCode: "dev123",
    userCode: "ABCD-1234",
    verificationUri: "https://github.com/login/device",
    expiresIn: 900,
    interval: 5,
  });
});

test("requestDeviceCode throws when GitHub returns an error inside a 200", async () => {
  const fetchFn = fakeFetch([
    {
      body: {
        error: "device_flow_disabled",
        error_description: "Device Flow must be enabled",
      },
    },
  ]);

  await assert.rejects(
    requestDeviceCode({ clientId: "client-1", scope: "repo", fetchFn }),
    /Device Flow must be enabled/,
  );
});

test("pollForToken waits through pending and slow_down, then returns the token", async () => {
  const fetchFn = fakeFetch([
    { body: { error: "authorization_pending" } },
    { body: { error: "slow_down", interval: 10 } },
    { body: { access_token: "gho_test123" } },
  ]);
  const sleepFn = recordingSleep();

  const token = await pollForToken({
    clientId: "client-1",
    deviceCode: "dev123",
    interval: 5,
    expiresIn: 900,
    fetchFn,
    sleepFn,
  });

  assert.equal(token, "gho_test123");
  assert.deepEqual(sleepFn.waits, [5000, 5000, 10000]);
  assert.equal(fetchFn.calls.length, 3);
  assert.equal(
    fetchFn.calls[0].options.body.get("grant_type"),
    "urn:ietf:params:oauth:grant-type:device_code",
  );
});

test("pollForToken stops when the user cancels", async () => {
  const fetchFn = fakeFetch([{ body: { error: "access_denied" } }]);

  await assert.rejects(
    pollForToken({
      clientId: "c",
      deviceCode: "d",
      interval: 5,
      expiresIn: 900,
      fetchFn,
      sleepFn: recordingSleep(),
    }),
    /cancelled/,
  );
});

test("pollForToken stops when the code expires", async () => {
  const fetchFn = fakeFetch([{ body: { error: "expired_token" } }]);

  await assert.rejects(
    pollForToken({
      clientId: "c",
      deviceCode: "d",
      interval: 5,
      expiresIn: 900,
      fetchFn,
      sleepFn: recordingSleep(),
    }),
    /expired/,
  );
});

test("getUser sends the token and returns login and scopes", async () => {
  const fetchFn = fakeFetch([
    {
      body: { login: "khush2802" },
      headers: { "x-oauth-scopes": "repo, read:org" },
    },
  ]);

  const user = await getUser({ token: "gho_test123", fetchFn });

  assert.equal(fetchFn.calls[0].url, "https://api.github.com/user");
  assert.equal(
    fetchFn.calls[0].options.headers.Authorization,
    "Bearer gho_test123",
  );
  assert.deepEqual(user, { login: "khush2802", scopes: ["repo", "read:org"] });
});

test("getUser throws a clear error for a bad token", async () => {
  const fetchFn = fakeFetch([
    { status: 401, body: { message: "Bad credentials" } },
  ]);

  await assert.rejects(
    getUser({ token: "gho_bad", fetchFn }),
    /rejected the token/,
  );
});

const repo = (name, admin = true) => ({
  full_name: `khush2802/${name}`,
  private: false,
  default_branch: "main",
  permissions: { admin },
});

test("listRepos follows the Link header across pages", async () => {
  const fetchFn = fakeFetch([
    {
      body: [repo("my-blog"), repo("pushlane")],
      headers: {
        link: '<https://api.github.com/user/repos?per_page=100&page=2>; rel="next", <https://api.github.com/user/repos?per_page=100&page=2>; rel="last"',
      },
    },
    { body: [repo("someone-elses", false)] },
  ]);

  const repos = await listRepos({ token: "gho_test123", fetchFn });

  assert.equal(fetchFn.calls.length, 2);
  assert.equal(
    fetchFn.calls[1].url,
    "https://api.github.com/user/repos?per_page=100&page=2",
  );
  assert.deepEqual(
    repos.map((r) => [r.fullName, r.canAdmin]),
    [
      ["khush2802/my-blog", true],
      ["khush2802/pushlane", true],
      ["khush2802/someone-elses", false],
    ],
  );
});

test("listRepos makes one request when there is no Link header", async () => {
  const fetchFn = fakeFetch([{ body: [repo("my-blog")] }]);

  const repos = await listRepos({ token: "gho_test123", fetchFn });

  assert.equal(fetchFn.calls.length, 1);
  assert.equal(repos.length, 1);
});

const hookArgs = {
  token: "gho_test123",
  repo: "khush2802/my-blog",
  url: "https://abc.ngrok-free.app/webhook",
  secret: "s".repeat(64),
};

test("createOrUpdateWebhook creates a hook when none matches the URL", async () => {
  const fetchFn = fakeFetch([
    { body: [{ id: 1, config: { url: "https://other-tool.example/hook" } }] },
    { status: 201, body: { id: 42 } },
  ]);

  const result = await createOrUpdateWebhook({ ...hookArgs, fetchFn });

  const { url, options } = fetchFn.calls[1];
  const sent = JSON.parse(options.body);
  assert.equal(url, "https://api.github.com/repos/khush2802/my-blog/hooks");
  assert.equal(options.method, "POST");
  assert.equal(sent.name, "web");
  assert.deepEqual(sent.events, ["push"]);
  assert.equal(sent.config.secret, hookArgs.secret);
  assert.deepEqual(result, { id: 42, action: "created" });
});

test("createOrUpdateWebhook updates the existing hook instead of duplicating", async () => {
  const fetchFn = fakeFetch([
    { body: [{ id: 7, config: { url: hookArgs.url } }] },
    { body: { id: 7 } },
  ]);

  const result = await createOrUpdateWebhook({ ...hookArgs, fetchFn });

  const { url, options } = fetchFn.calls[1];
  assert.equal(url, "https://api.github.com/repos/khush2802/my-blog/hooks/7");
  assert.equal(options.method, "PATCH");
  assert.equal(JSON.parse(options.body).name, undefined);
  assert.deepEqual(result, { id: 7, action: "updated" });
});

test("createOrUpdateWebhook explains a 404 as missing admin access", async () => {
  const fetchFn = fakeFetch([{ status: 404, body: { message: "Not Found" } }]);

  await assert.rejects(
    createOrUpdateWebhook({ ...hookArgs, fetchFn }),
    /admin/,
  );
});
