import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { isMainThread } from "node:worker_threads";

export interface NativeBinding {
  abiVersion(): number;
  dispatch(message: string): string;
  pollEvents(): string;
  openDialog?(message: string): Promise<string>;
}

export interface NativeEvent {
  id: number;
  kind: "resize" | "move" | "focus" | "blur" | "close";
  data: unknown;
}

let binding: NativeBinding | undefined;
export function loadNative(): NativeBinding {
  if (!isMainThread) throw new Error("Besk Window must be used from the main JavaScript thread.");
  if (binding) return binding;
  if (process.platform !== "win32" && process.platform !== "linux") {
    throw new Error("Besk 0.1.0: Windows and Linux/X11 are the initial targets.");
  }
  const require = createRequire(import.meta.url);
  const path = fileURLToPath(new URL("../../besk_native.node", import.meta.url));
  const addon = require(path) as NativeBinding;
  if (addon.abiVersion() !== 2 || typeof addon.openDialog !== "function")
    throw new Error("Besk native ABI mismatch; rebuild the addon.");
  binding = addon;
  return binding;
}
