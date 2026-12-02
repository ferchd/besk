#!/usr/bin/env bun
import { mkdirSync, writeFileSync, rmSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { loadNative } from "./native.ts";

const [command, name, ...rest] = process.argv.slice(2);
function create(project: string): void {
  if (!/^[a-z][a-z0-9-]{0,62}$/.test(project)) throw new Error("Use a lowercase project name with letters, digits and hyphens.");
  const directory = resolve(process.cwd(), project);
  const root = fileURLToPath(new URL("../../", import.meta.url));
  mkdirSync(directory); // Never overwrite an existing application.
  try {
    writeFileSync(resolve(directory, "package.json"), JSON.stringify({
      name: project, version: "0.1.0", private: true, type: "module", scripts: { dev: "bun run index.ts" },
      dependencies: { besk: `file:${root}` },
    }, null, 2) + "\n");
    writeFileSync(resolve(directory, "index.ts"), `import { Window } from "besk";\n\nWindow.Create({ title: ${JSON.stringify(project)} }).Show();\n`);
    writeFileSync(resolve(directory, ".gitignore"), "node_modules/\n");
  } catch (error) { rmSync(directory, { recursive: true, force: true }); throw error; }
  console.log(`Created ${project}. Run: cd ${project} && bun install && bun run dev`);
}
try {
  if (command === "create" && name && !rest.length) create(name);
  else if (command === "doctor" && !name) {
    console.log(`Platform: ${process.platform}/${process.arch}`);
    console.log(`Native ABI: ${loadNative().abiVersion()}`);
  } else {
    console.log("Besk 0.1.0\n  besk create <name>\n  besk doctor");
    if (command && command !== "--help") process.exitCode = 1;
  }
} catch (error) { console.error(error instanceof Error ? error.message : error); process.exitCode = 1; }
