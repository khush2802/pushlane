#!/usr/bin/env node
import { run } from "../src/index.js";

run(process.argv).catch((err) => {
  console.error(`Error: ${err.message}`);
  process.exitCode = 1;
});
