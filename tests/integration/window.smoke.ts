import { Window } from "../../src/typescript/index.ts";
import assert from "node:assert/strict";

// Real desktop smoke test; no mocks, no browser, no headless fallback.
const first = Window.Create({ title: "Besk native smoke A", width: 640, height: 480 });
const second = Window.Create({
  title: "Besk native smoke B",
  width: 320,
  height: 240,
  frame: false,
});
let closed = 0;
first.On("close", () => {
  closed++;
});
second.On("close", () => {
  closed++;
});
try {
  first.Show().SetTitle("Besk native smoke renamed").SetSize(640, 480);
  second.Show().SetFrame(true);
  // Give the real window manager time to apply requests; do not block the JS loop.
  await new Promise<void>((resolve) => setTimeout(resolve, 500));
  assert.equal(first.IsVisible(), true);
  const size = first.GetSize();
  assert.ok(size.width > 0 && size.height > 0);
  first.Hide();
  await new Promise<void>((resolve) => setTimeout(resolve, 250));
  assert.equal(first.IsVisible(), false);
  first.Show();
  second.Close();
  first.Close();
  assert.equal(closed, 2);
  assert.throws(() => first.Show(), /closed/);
  console.log("Native smoke: two windows created, shown, hidden and closed.");
} finally {
  first.Close();
  second.Close();
}
