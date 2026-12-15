#!/usr/bin/env node
import { run } from "../src/index.js";

run(process.argv).catch((err) => {
  if (err.name === "ExitPromptError") {
    console.error("Cancelled.");
    process.exitCode = 130;
    return;
  }
  console.error(`Error: ${err.message}`);
  process.exitCode = 1;
});
