#!/usr/bin/env bun
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  writeFileSync,
  rmSync,
  readFileSync,
  existsSync,
} from "node:fs";
import { resolve } from "node:path";
import { tmpdir } from "node:os";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { loadNative } from "./native.ts";

const [command, name, ...rest] = process.argv.slice(2);
const root = fileURLToPath(new URL("../../", import.meta.url));

function packSdk(vendor: string): string {
  const binary = resolve(root, "besk_native.node");
  if (!existsSync(binary)) throw new Error("Build Besk first: bun run build:release");
  loadNative(); // Check current platform and ABI before creating an unusable package.
  const manifest = JSON.parse(readFileSync(resolve(root, "package.json"), "utf8")) as {
    version: string;
  };
  const filename = `besk-${manifest.version}.tgz`;
  const staging = mkdtempSync(resolve(tmpdir(), "besk-sdk-"));
  try {
    const sdk = resolve(staging, "src/typescript");
    mkdirSync(sdk, { recursive: true });
    // Only the public runtime and its implementation; no development dependencies,
    // lifecycle scripts, source checkout, Rust build output or tests in the consumer.
    for (const name of ["index.ts", "native.ts", "window.ts", "dialog.ts"]) {
      copyFileSync(resolve(root, "src/typescript", name), resolve(sdk, name));
    }
    copyFileSync(binary, resolve(staging, "besk_native.node"));
    writeFileSync(
      resolve(staging, "package.json"),
      JSON.stringify(
        {
          name: "besk",
          version: manifest.version,
          private: true,
          type: "module",
          exports: { ".": "./src/typescript/index.ts" },
          os: [process.platform],
          cpu: [process.arch],
          files: ["src/typescript", "besk_native.node"],
        },
        null,
        2,
      ) + "\n",
    );
    const result = spawnSync(
      process.execPath,
      ["pm", "pack", "--destination", vendor, "--ignore-scripts"],
      {
        cwd: staging,
        encoding: "utf8",
        timeout: 30000,
      },
    );
    if (result.status !== 0 || !existsSync(resolve(vendor, filename))) {
      throw new Error(
        `Could not package Besk: ${result.error ?? ""}\n${result.stdout}\n${result.stderr}`,
      );
    }
    return filename;
  } finally {
    rmSync(staging, { recursive: true, force: true });
  }
}

function create(project: string): void {
  if (!/^[a-z][a-z0-9-]{0,62}$/.test(project))
    throw new Error("Use a lowercase project name with letters, digits and hyphens.");
  const directory = resolve(process.cwd(), project);
  mkdirSync(directory); // Never overwrite an existing application.
  try {
    const vendor = resolve(directory, "vendor");
    mkdirSync(vendor);
    const filename = packSdk(vendor);
    writeFileSync(
      resolve(directory, "package.json"),
      JSON.stringify(
        {
          name: project,
          version: "0.1.0",
          private: true,
          type: "module",
          scripts: { dev: "bun run index.ts" },
          dependencies: { besk: `file:./vendor/${filename}` },
        },
        null,
        2,
      ) + "\n",
    );
    writeFileSync(
      resolve(directory, "index.ts"),
      `import { Window } from "besk";\n\nWindow.Create({ title: ${JSON.stringify(project)} }).Show();\n`,
    );
    writeFileSync(resolve(directory, ".gitignore"), "node_modules/\n");
  } catch (error) {
    rmSync(directory, { recursive: true, force: true });
    throw error;
  }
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
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
