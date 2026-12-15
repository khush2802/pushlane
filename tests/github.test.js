import { test } from "node:test";
import assert from "node:assert/strict";
import {
  requestDeviceCode,
  pollForToken,
  getUser,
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
