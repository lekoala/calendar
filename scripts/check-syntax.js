/**
 * Syntax gate: every shipped source entry and every demo script must parse.
 *
 * File discovery is glob-based on purpose: the demo scripts are classic
 * scripts sharing one scope per page, and enumerating them by hand in
 * `package.json` meant a newly added demo file silently escaped the gate.
 * Each file is checked with `node --check` in its own process.
 */
import { execFileSync } from "node:child_process";
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));

/** @type {string[]} */
const files = ["src/calendar-view.js", "src/index.js", "src/define.js"];
for (const name of readdirSync(join(root, "demo"))
  .filter((name) => name.endsWith(".js"))
  .sort()) {
  files.push(join("demo", name));
}

for (const file of files) {
  // `node` by name, not `process.execPath`: this script runs under bun,
  // whose binary does not understand `--check` the way node does.
  execFileSync("node", ["--check", join(root, file)], { stdio: "inherit" });
}
console.log(`syntax ok: ${files.length} files`);
