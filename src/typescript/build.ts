import { copyFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../../", import.meta.url));
const release = process.argv.includes("--release");
const target = resolve(root, "target");
const result = spawnSync(
  "cargo",
  ["build", "--locked", "--lib", ...(release ? ["--release"] : [])],
  {
    cwd: root,
    stdio: "inherit",
    env: { ...process.env, CARGO_TARGET_DIR: target },
  },
);
if (result.error) throw result.error;
if (result.status !== 0) process.exit(result.status ?? 1);
const library =
  process.platform === "win32"
    ? "besk_native.dll"
    : process.platform === "darwin"
      ? "libbesk_native.dylib"
      : "libbesk_native.so";
const source = resolve(target, release ? "release" : "debug", library);
if (!existsSync(source)) throw new Error(`Missing native library: ${source}`);
copyFileSync(source, resolve(root, "besk_native.node"));
console.log("Native addon built. Run bun run smoke:native to verify it.");
