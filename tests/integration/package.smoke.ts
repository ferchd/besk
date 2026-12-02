import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const directory = mkdtempSync(resolve(tmpdir(), "besk-app-"));
const cli = fileURLToPath(new URL("../../src/typescript/cli.ts", import.meta.url));
function run(args: string[], cwd: string): void {
  const result = spawnSync(process.execPath, args, { cwd, encoding: "utf8", timeout: 120000, env: { ...process.env, HUSKY: "0" } });
  assert.equal(result.status, 0, `${args.join(" ")} failed: ${result.error ?? ""}\n${result.stdout}\n${result.stderr}`);
  console.log(result.stdout.trim());
}
try {
  run([cli, "create", "native-reference"], directory);
  const app = resolve(directory, "native-reference");
  run(["install"], app);
  // Use the package export from a consumer outside the Besk repository.
  // Keep the generated package.json and dev command; close the window to test natural exit.
  writeFileSync(resolve(app, "index.ts"), `import { Window } from "besk";
const window = Window.Create({ title: "Besk external consumer" }).Show();
if (!window.IsVisible()) throw new Error("Window not visible");
window.Close();
console.log("External package native smoke passed.");
`);
  run(["run", "dev"], app);
} finally {
  rmSync(directory, { recursive: true, force: true });
}
