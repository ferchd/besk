import assert from "node:assert/strict";
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";

const directory = mkdtempSync(resolve(tmpdir(), "besk-app-"));
const cli = fileURLToPath(new URL("../../src/typescript/cli.ts", import.meta.url));
const binary = fileURLToPath(new URL("../../besk_native.node", import.meta.url));
const digest = (path: string) => createHash("sha256").update(readFileSync(path)).digest("hex");
function run(args: string[], cwd: string): void {
  const result = spawnSync(process.execPath, args, {
    cwd,
    encoding: "utf8",
    timeout: 120000,
    env: { ...process.env, HUSKY: "0" },
  });
  assert.equal(
    result.status,
    0,
    `${args.join(" ")} failed: ${result.error ?? ""}\n${result.stdout}\n${result.stderr}`,
  );
  console.log(result.stdout.trim());
}
try {
  run([cli, "create", "native-reference"], directory);
  const app = resolve(directory, "native-reference");
  assert.ok(existsSync(resolve(app, "vendor/besk-0.1.0.tgz")));
  run(["install"], app);
  const installed = resolve(app, "node_modules/besk");
  const installedBinary = resolve(installed, "besk_native.node");
  assert.ok(existsSync(installedBinary), "Installed package must contain its native binary");
  assert.notEqual(
    realpathSync(installedBinary),
    realpathSync(binary),
    "Consumer must not resolve to the development checkout",
  );
  assert.equal(
    digest(installedBinary),
    digest(binary),
    "Packaged native binary differs from build",
  );
  assert.ok(!existsSync(resolve(installed, "tests")), "Tests must not ship in the runtime package");
  writeFileSync(
    resolve(app, "index.ts"),
    `import { Window } from "besk";
const window = Window.Create({ title: "Besk external consumer" });
try {
  window.Show();
  const deadline = performance.now() + 5000;
  while (!window.IsVisible() && performance.now() < deadline) {
    await new Promise<void>((resolve) => setTimeout(resolve, 25));
  }
  if (!window.IsVisible()) throw new Error("Window manager did not show the window");
  if (window.GetSize().width <= 0) throw new Error("Invalid native size");
} finally {
  window.Close();
}
console.log("External package native smoke passed.");
`,
  );
  run(["run", "dev"], app);
} finally {
  rmSync(directory, { recursive: true, force: true });
}
