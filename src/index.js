import { readFileSync } from "node:fs";
import { Command } from "commander";
import { helloCommand } from "./commands/hello.js";
import { configShowCommand } from "./commands/config.js";
import { login, logout } from "./commands/login.js";
import { setup } from "./commands/setup.js";

const pkg = JSON.parse(
  readFileSync(new URL("../package.json", import.meta.url), "utf8"),
);

const program = new Command();

program.name("pushlane").description(pkg.description).version(pkg.version);

program
  .command("hello")
  .description("Say hello to check the CLI works")
  .option("-n, --name <name>", "who to greet")
  .action(helloCommand);

program
  .command("login")
  .description("Log in to GitHub (gives you a code to enter in your browser)")
  .action(() => login());

program
  .command("logout")
  .description("Remove the saved GitHub token from this computer")
  .action(() => logout());

program
  .command("setup")
  .description("Pick a repo, save settings and create the GitHub webhook")
  .action(() => setup());

const configCmd = program
  .command("config")
  .description("View pushlane's settings");

configCmd
  .command("show")
  .description("Show settings, with secrets masked")
  .action(configShowCommand);

export async function run(argv) {
  await program.parseAsync(argv);
}
