import { test } from "node:test";
import assert from "node:assert/strict";
import { Window, WindowRuntime } from "../../src/typescript/window.ts";
import type { NativeBinding, NativeEvent } from "../../src/typescript/native.ts";

function fixture() {
  const calls: unknown[] = [];
  let events: NativeEvent[] = [];
  const fake: NativeBinding = {
    abiVersion: () => 1,
    dispatch: (raw) => {
      const command = JSON.parse(raw) as { op: string };
      calls.push(command);
      return command.op === "getSize" ? '{"width":800,"height":600}' : "null";
    },
    pollEvents: () => {
      const value = JSON.stringify(events);
      events = [];
      return value;
    },
  };
  return {
    runtime: new WindowRuntime(fake),
    calls,
    push: (event: NativeEvent) => events.push(event),
  };
}
test("validates options before loading the addon", () => {
  assert.throws(() => Window.Create({ width: 0 }), /width/);
  assert.throws(() => Window.Create({ title: "a\0b" }), /title/);
  assert.throws(() => Window.Create({ height: 1.5 }), /height/);
});
test("dispatch returns immediate results and encodes a command", () => {
  const { runtime, calls } = fixture();
  assert.equal(runtime.call({ op: "show", id: 1 }), null);
  assert.deepEqual(calls, [{ op: "show", id: 1 }]);
});
test("dispatches events by native ID and stops polling after detach", () => {
  const { runtime, push } = fixture();
  const received: NativeEvent[] = [];
  runtime.attach(1, (event) => received.push(event));
  runtime.attach(2, () => assert.fail("incorrect recipient"));
  push({ id: 1, kind: "resize", data: { width: 100, height: 200 } });
  runtime.drain();
  runtime.detach(1);
  runtime.detach(2);
  assert.equal(received.length, 1);
});
test("ignores events for a detached window", () => {
  const { runtime, push } = fixture();
  runtime.attach(1, () => assert.fail("detached window"));
  runtime.detach(1);
  push({ id: 1, kind: "close", data: null });
  runtime.drain();
});

test("Window methods return the same instance and getters return values without promises", () => {
  const { runtime, calls } = fixture();
  // Exercise the real wrapper against a fake transport, not the native layer.
  const window = Reflect.construct(Window, [runtime, 17]) as Window;
  try {
    assert.equal(window.SetTitle("Besk").SetSize(800, 600).SetFrame(false).Show(), window);
    assert.throws(() => window.SetSize(0, 600), /width/);
    assert.deepEqual(calls, [
      { op: "setTitle", id: 17, title: "Besk" },
      { op: "setSize", id: 17, width: 800, height: 600 },
      { op: "setFrame", id: 17, enabled: false },
      { op: "show", id: 17 },
    ]);
    assert.deepEqual(window.GetSize(), { width: 800, height: 600 });
  } finally {
    window.Close();
  }
});
test("close is terminal, emitted once, and detaches from native events", () => {
  const { runtime, calls, push } = fixture();
  const window = Reflect.construct(Window, [runtime, 18]) as Window;
  let closed = 0;
  window.On("close", () => {
    closed++;
  });
  push({ id: 18, kind: "close", data: null });
  runtime.drain();
  window.Close();
  assert.equal(closed, 1);
  assert.equal(calls.length, 0);
  assert.throws(() => window.Show(), /closed/);
});
