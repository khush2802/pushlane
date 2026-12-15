import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { setup } from "../src/commands/setup.js";
import {
  saveSecrets,
  loadSecrets,
  loadConfig,
} from "../src/services/config.service.js";
import { fakeFetch } from "./helpers.js";

let tempDir;
beforeEach(() => {
  tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "pushlane-setup-"));
  process.env.PUSHLANE_HOME = tempDir;
});
afterEach(() => {
  delete process.env.PUSHLANE_HOME;
  fs.rmSync(tempDir, { recursive: true, force: true });
});

function fakePrompts() {
  const inputs = ["https://abc.ngrok-free.app", "/webhook", "main"];
  const selects = ["node", "none"];
  return {
    search: async () => "khush2802/my-blog",
    input: async () => inputs.shift(),
    number: async () => 3000,
    select: async () => selects.shift(),
  };
}

const reposReply = {
  body: [
    {
      full_name: "khush2802/my-blog",
      private: false,
      default_branch: "main",
      permissions: { admin: true },
    },
  ],
};

test("setup saves config, creates the webhook, and saves the same secret GitHub got", async () => {
  saveSecrets({ githubToken: "gho_test123" });
  const fetchFn = fakeFetch([
    reposReply,
    { body: [] },
    { status: 201, body: { id: 42 } },
  ]);

  const result = await setup({
    prompts: fakePrompts(),
    fetchFn,
    log: () => {},
  });

  assert.deepEqual(loadConfig(), {
    repo: "khush2802/my-blog",
    publicUrl: "https://abc.ngrok-free.app",
    port: 3000,
    route: "/webhook",
    branch: "main",
    preset: "node",
    alerts: "none",
  });
  const sentToGitHub = JSON.parse(fetchFn.calls[2].options.body);
  const saved = loadSecrets();
  assert.equal(saved.githubToken, "gho_test123");
  assert.equal(saved.webhookSecret, sentToGitHub.config.secret);
  assert.equal(sentToGitHub.config.url, "https://abc.ngrok-free.app/webhook");
  assert.equal(result.hook.action, "created");
});

test("setup refuses to run when not logged in", async () => {
  await assert.rejects(
    setup({ prompts: fakePrompts(), fetchFn: fakeFetch([]), log: () => {} }),
    /pushlane login/,
  );
});

test("setup keeps the old secret if GitHub rejects the webhook", async () => {
  const oldSecret = "o".repeat(64);
  saveSecrets({ githubToken: "gho_test123", webhookSecret: oldSecret });
  const fetchFn = fakeFetch([
    reposReply,
    { status: 404, body: { message: "Not Found" } },
  ]);

  await assert.rejects(
    setup({ prompts: fakePrompts(), fetchFn, log: () => {} }),
    /admin/,
  );

  assert.equal(loadSecrets().webhookSecret, oldSecret);
});
