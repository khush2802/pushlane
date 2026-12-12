import { readFileSync } from "node:fs";
import { Command } from "commander";
import { helloCommand } from "./commands/hello.js";
import { configShowCommand } from "./commands/config.js";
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

export async function run(argv) {
  await program.parseAsync(argv);
}

const configCmd = program
  .command("config")
  .description("View pushlane's settings");

configCmd
  .command("show")
  .description("Show settings, with secrets masked")
  .action(configShowCommand);
