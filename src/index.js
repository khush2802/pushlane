import { readFileSync } from "node:fs";
import { Command } from "commander";
import { helloCommand } from "./commands/hello.js";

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
