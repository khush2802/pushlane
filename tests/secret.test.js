import { test } from "node:test";
import assert from "node:assert/strict";
import { generateWebhookSecret } from "../src/utils/secret.js";
import { secretsSchema } from "../src/config/schema.js";

test("webhook secret is 64 hex characters", () => {
  const secret = generateWebhookSecret();
  assert.match(secret, /^[0-9a-f]{64}$/);
});

test("two secrets are never the same", () => {
  assert.notEqual(generateWebhookSecret(), generateWebhookSecret());
});

test("a generated secret passes the secrets schema", () => {
  const webhookSecret = generateWebhookSecret();
  assert.deepEqual(secretsSchema.parse({ webhookSecret }), { webhookSecret });
});
