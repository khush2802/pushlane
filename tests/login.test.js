import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { login, logout } from "../src/commands/login.js";
import { saveSecrets, loadSecrets } from "../src/services/config.service.js";
import { fakeFetch, recordingSleep } from "./helpers.js";

let tempDir;

beforeEach(() => {
  tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "pushlane-login-"));
  process.env.PUSHLANE_HOME = tempDir;
});

afterEach(() => {
  delete process.env.PUSHLANE_HOME;
  fs.rmSync(tempDir, { recursive: true, force: true });
});

function githubReplies(scopes = "repo") {
  return [
    {
      body: {
        device_code: "dev123",
        user_code: "ABCD-1234",
        verification_uri: "https://github.com/login/device",
        expires_in: 900,
        interval: 5,
      },
    },
    { body: { access_token: "gho_test123" } },
    { body: { login: "khush2802" }, headers: { "x-oauth-scopes": scopes } },
  ];
}

test("login saves the token and keeps an existing webhook secret", async () => {
  const webhookSecret = "x".repeat(32);
  saveSecrets({ webhookSecret });
  const lines = [];

  await login({
    fetchFn: fakeFetch(githubReplies()),
    sleepFn: recordingSleep(),
    log: (line) => lines.push(line),
  });

  assert.deepEqual(loadSecrets(), {
    webhookSecret,
    githubToken: "gho_test123",
  });
  assert.match(lines[0], /ABCD-1234/);
  assert.match(lines.at(-1), /Logged in as khush2802/);
});

test("login refuses a token without the repo scope and saves nothing", async () => {
  await assert.rejects(
    login({
      fetchFn: fakeFetch(githubReplies("read:user")),
      sleepFn: recordingSleep(),
      log: () => {},
    }),
    /missing the "repo" scope/,
  );

  assert.deepEqual(loadSecrets(), {});
});

test("logout removes the token, and a second logout says not logged in", () => {
  saveSecrets({ githubToken: "gho_test123" });
  const lines = [];
  const log = (line) => lines.push(line);

  logout({ log });
  assert.equal(loadSecrets().githubToken, undefined);

  logout({ log });
  assert.equal(lines.at(-1), "You're not logged in.");
});
