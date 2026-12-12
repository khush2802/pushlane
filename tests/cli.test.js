import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const cli = fileURLToPath(new URL("../bin/cli.js", import.meta.url));
const pkg = JSON.parse(
  readFileSync(new URL("../package.json", import.meta.url), "utf8"),
);

function runCli(args) {
  return execFileSync(process.execPath, [cli, ...args], {
    encoding: "utf8",
  }).trim();
}

test("hello without a name", () => {
  assert.equal(runCli(["hello"]), "Hello!");
});

test("hello with a name", () => {
  assert.equal(
    runCli(["hello", "--name", "Khush"]),
    "Hello, Khush!",
  );
});

test("--version matches package.json", () => {
  assert.equal(runCli(["--version"]), pkg.version);
});

test("--help lists the hello command", () => {
  assert.match(runCli(["--help"]), /hello/);
});
