import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { Window } from "../../src/typescript/index.ts";

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
async function eventually(check: () => boolean, description: string): Promise<void> {
  const deadline = performance.now() + 5000;
  do {
    if (check()) return;
    await sleep(50);
  } while (performance.now() < deadline);
  assert.fail(description);
}

const title = `Besk lifecycle ${process.pid}`;
const window = Window.Create({ title, width: 480, height: 320 });
let closes = 0;
let removed = 0;
const resized: { width: number; height: number }[] = [];
const moved: { x: number; y: number }[] = [];
const removedListener = () => {
  removed++;
};
try {
  window.On("close", () => {
    closes++;
  });
  window.On("resize", (size) => resized.push(size));
  window.On("move", (position) => moved.push(position));
  window.On("resize", removedListener).Off("resize", removedListener);
  assert.equal(window.IsVisible(), false);
  window.Show();
  await eventually(() => window.IsVisible(), "Window never became visible");
  window.SetSize(680, 420);
  await eventually(
    () =>
      resized.some((size) => Math.abs(size.width - 680) <= 2 && Math.abs(size.height - 420) <= 2),
    "OS resize event not delivered",
  );
  assert.equal(removed, 0);
  window.SetPosition(120, 100);
  await eventually(() => moved.length > 0, "OS move event not delivered");
  const position = window.GetPosition();
  assert.ok(Number.isFinite(position.x) && Number.isFinite(position.y));
  window.SetFrame(false).SetFrame(true).Center();
  window.Maximize();
  await sleep(150);
  window.Minimize();
  await sleep(150);
  window.Restore().Show();
  await eventually(() => window.IsVisible(), "Restored window never became visible");

  // Send a genuine window-manager close request from another process.
  // No SDK Close() or test-only native command triggers this event.
  let result: ReturnType<typeof spawnSync>;
  if (process.platform === "linux") {
    result = spawnSync("wmctrl", ["-F", "-c", title], { encoding: "utf8", timeout: 5000 });
  } else {
    result = spawnSync(
      "powershell.exe",
      [
        "-NoProfile",
        "-NonInteractive",
        "-Command",
        "$p = Get-Process -Id $env:BESK_TEST_PID; if ($p.MainWindowTitle -ne $env:BESK_TEST_TITLE) { exit 2 }; if (-not $p.CloseMainWindow()) { exit 3 }",
      ],
      {
        encoding: "utf8",
        timeout: 10000,
        env: { ...process.env, BESK_TEST_PID: String(process.pid), BESK_TEST_TITLE: title },
      },
    );
  }
  assert.equal(
    result.status,
    0,
    `OS close request failed: ${String(result.stderr)} ${String(result.error ?? "")}`,
  );
  await eventually(() => closes === 1, "Native close event was not delivered");
  window.Close();
  assert.equal(closes, 1);
  assert.throws(() => window.GetSize(), /closed/);
} finally {
  window.Close();
}

// Sequential cycles exceed the 64-live-window cap. Each cycle must release its handle.
for (let index = 0; index < 100; index++) {
  const next = Window.Create({ title: `Besk cycle ${index}`, width: 320, height: 240 });
  let closed = 0;
  next.On("close", () => {
    closed++;
  });
  try {
    next.Show();
    assert.ok(next.GetSize().width > 0);
  } finally {
    next.Close();
  }
  next.Close();
  assert.equal(closed, 1);
  assert.throws(() => next.Show(), /closed/);
  if (index % 10 === 0) await sleep(20);
}

// Reentrant user callback: opening a replacement during close must retain its lifecycle.
const first = Window.Create();
let replacement: Window | undefined;
first.On("close", () => {
  replacement = Window.Create().Show();
});
first.Close();
assert.ok(replacement);
replacement.Close();
console.log(
  "Native lifecycle: OS resize/move/close, listener removal, 100 cycles and reentrant close passed.",
);
// No process.exit(): CI must observe natural exit.
