/**
 * Install gate: node_modules must match bun.lock.
 *
 * The committed dist bundles third-party code (temporal-polyfill) from
 * node_modules, so building after a lockfile change without reinstalling
 * produces artifacts that differ from what CI builds with
 * `bun install --frozen-lockfile`. This gate compares every package
 * resolved in bun.lock with the version installed on disk and fails before
 * any artifact is regenerated.
 *
 * Platform-specific packages (those declaring `os`, `cpu` or `libc`) are
 * only checked when present, since the package manager skips them on other
 * platforms.
 */

import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dirname, "..");
// bun.lock is JSON with trailing commas; no lock value contains `,}` or `,]`.
const lock = JSON.parse(readFileSync(join(root, "bun.lock"), "utf8").replace(/,(\s*[}\]])/g, "$1"));

/**
 * Splits a lock key into its chain of package names: `a/@s/b` is the
 * package `@s/b` nested under `a`.
 * @param {string} key
 */
function packageChain(key) {
  const segments = key.split("/");
  const names = [];
  for (let i = 0; i < segments.length; i++) {
    names.push(segments[i].startsWith("@") ? `${segments[i]}/${segments[++i]}` : segments[i]);
  }
  return names;
}

const problems = [];
let checked = 0;

for (const [key, entry] of Object.entries(lock.packages ?? {})) {
  const [resolution, , meta = {}] = entry;
  const at = resolution.lastIndexOf("@");
  if (at <= 0) continue;
  const expected = resolution.slice(at + 1);
  // Workspace, link and file resolutions have no registry version to compare.
  if (/^(workspace|link|file):/.test(expected)) continue;

  const dir = join(root, ...packageChain(key).flatMap((name) => ["node_modules", name]));
  const manifest = join(dir, "package.json");
  if (!existsSync(manifest)) {
    if (!(meta.os || meta.cpu || meta.libc)) problems.push(`missing  ${key}@${expected}`);
    continue;
  }
  const installed = JSON.parse(readFileSync(manifest, "utf8")).version;
  if (installed !== expected) problems.push(`stale    ${key}: installed ${installed}, locked ${expected}`);
  checked++;
}

if (problems.length) {
  console.error("node_modules does not match bun.lock:");
  for (const line of problems.sort()) console.error(`  ${line}`);
  console.error("Run `bun install` before building or verifying.");
  process.exit(1);
}

console.log(`node_modules matches bun.lock (${checked} packages)`);
