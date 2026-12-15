import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  saveConfig,
  loadConfig,
  saveSecrets,
  loadSecrets,
} from "../src/services/config.service.js";
import { mask } from "../src/utils/mask.js";

let tempDir;

beforeEach(() => {
  tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "pushlane-test-"));
  process.env.PUSHLANE_HOME = tempDir;
});

afterEach(() => {
  delete process.env.PUSHLANE_HOME;
  fs.rmSync(tempDir, { recursive: true, force: true });
});

const goodConfig = {
  repo: "khush2802/my-blog",
  publicUrl: "http://1.2.3.4:3000",
  port: 3000,
  route: "/webhook",
  preset: "node",
};

test("loadConfig returns null when there is no config yet", () => {
  assert.equal(loadConfig(), null);
});

test("saveConfig then loadConfig gives the same data back", () => {
  saveConfig(goodConfig);
  assert.deepEqual(loadConfig(), {
    ...goodConfig,
    alerts: "none",
    branch: "main",
  });
});

test("a bad port is rejected and nothing is saved", () => {
  assert.throws(() => saveConfig({ ...goodConfig, port: "abc" }));
  assert.equal(loadConfig(), null);
});

test("a repo without an owner is rejected", () => {
  assert.throws(() => saveConfig({ ...goodConfig, repo: "my-blog" }));
});

test("loadSecrets returns an empty object when there are no secrets", () => {
  assert.deepEqual(loadSecrets(), {});
});

test("the secrets file is readable only by its owner", () => {
  saveSecrets({ githubToken: "gho_abcdefghijklmnop" });
  const file = path.join(tempDir, "secrets.json");
  const mode = fs.statSync(file).mode & 0o777;
  assert.equal(mode, 0o600);
});

test("a short webhook secret is rejected", () => {
  assert.throws(() => saveSecrets({ webhookSecret: "too-short" }));
});

test("mask hides secrets properly", () => {
  assert.equal(mask(undefined), "(not set)");
  assert.equal(mask("short"), "********");
  assert.equal(mask("gho_abcdefghijklmnop"), "gho_********");
});


test("a public URL with a path or trailing slash is rejected", () => {
  assert.throws(() =>
    saveConfig({ ...goodConfig, publicUrl: "https://abc.ngrok-free.app/" }),
  );
  assert.throws(() =>
    saveConfig({
      ...goodConfig,
      publicUrl: "https://abc.ngrok-free.app/webhook",
    }),
  );
  assert.throws(() =>
    saveConfig({ ...goodConfig, publicUrl: "abc.ngrok-free.app" }),
  );
});
