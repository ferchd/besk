import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { Dialog, Window } from "../../src/typescript/index.ts";

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

async function dismiss(title: string, key: string): Promise<void> {
  const deadline = performance.now() + 15000;
  do {
    if (process.platform === "linux") {
      const result = spawnSync("xdotool", ["search", "--onlyvisible", "--name", `^${title}$`], {
        encoding: "utf8",
      });
      const id = result.stdout.trim().split("\n")[0];
      if (result.status === 0 && id) {
        const action = spawnSync("xdotool", ["windowactivate", "--sync", id, "key", key], {
          timeout: 5000,
        });
        assert.equal(action.status, 0);
        return;
      }
    } else {
      const result = spawnSync(
        "powershell.exe",
        [
          "-NoProfile",
          "-NonInteractive",
          "-Command",
          "$w = New-Object -ComObject WScript.Shell; if (-not $w.AppActivate($env:BESK_DIALOG_TITLE)) { exit 2 }; $w.SendKeys($env:BESK_DIALOG_KEY)",
        ],
        {
          timeout: 5000,
          env: {
            ...process.env,
            BESK_DIALOG_TITLE: title,
            BESK_DIALOG_KEY: key === "Escape" ? "{ESC}" : "{ENTER}",
          },
        },
      );
      if (result.status === 0) return;
    }
    await sleep(100);
  } while (performance.now() < deadline);
  assert.fail(`Native dialog not found: ${title}`);
}

const window = Window.Create({ title: "Besk dialog host" }).Show();
try {
  await assert.rejects(Dialog.OpenFile({ title: "" }), /title/i);
  for (const [kind, open] of [
    ["file", (title: string) => Dialog.OpenFile({ title })],
    ["files", (title: string) => Dialog.OpenFiles({ title })],
    ["folder", (title: string) => Dialog.OpenDirectory({ title })],
    ["save", (title: string) => Dialog.SaveFile({ title, defaultName: "test.txt" })],
  ] as const) {
    const title = `Besk dialog ${kind} ${process.pid}`;
    const pending = open(title);
    const rejection = assert.rejects(Dialog.OpenFile(), /already active/i);
    const driver = dismiss(title, "Escape");
    await rejection;
    // The Bun loop and Window remain usable while the native dialog is open.
    assert.ok(window.GetSize().width > 0);
    const [result] = await Promise.all([pending, driver]);
    assert.equal(result, null);
  }
  const title = `Besk message ${process.pid}`;
  await Promise.all([Dialog.Message({ title, message: "100% native" }), dismiss(title, "Return")]);
  console.log("Native Dialog: validation, concurrency, four cancellations and message passed.");
} finally {
  window.Close();
}
