import { loadNative, type NativeBinding, type NativeEvent } from "./native.ts";

export interface Size {
  width: number;
  height: number;
}
export interface Position {
  x: number;
  y: number;
}
export interface WindowOptions {
  title?: string;
  width?: number;
  height?: number;
  frame?: boolean;
  resizable?: boolean;
}
export interface WindowEvents {
  resize: Size;
  move: Position;
  focus: undefined;
  blur: undefined;
  close: undefined;
}
type Handler = (value: never) => void;
type EventKind = keyof WindowEvents;

function integer(value: number, min: number, max: number, name: string): number {
  if (!Number.isInteger(value) || value < min || value > max)
    throw new RangeError(`Invalid ${name}`);
  return value;
}
function validateTitle(title: string): string {
  if (typeof title !== "string" || title.includes("\0") || Buffer.byteLength(title) > 4096) {
    throw new TypeError("Invalid window title");
  }
  return title;
}
function bool(value: boolean, name: string): boolean {
  if (typeof value !== "boolean") throw new TypeError(`Invalid ${name}`);
  return value;
}
function options(input: WindowOptions): Required<WindowOptions> {
  return {
    title: validateTitle(input.title ?? "Besk"),
    width: integer(input.width ?? 800, 1, 16384, "width"),
    height: integer(input.height ?? 600, 1, 16384, "height"),
    frame: bool(input.frame ?? true, "frame"),
    resizable: bool(input.resizable ?? true, "resizable"),
  };
}

// Kept internal to the package; dependency injection is for isolated SDK tests.
export class WindowRuntime {
  private readonly windows = new Map<number, (event: NativeEvent) => void>();
  private timer: ReturnType<typeof setInterval> | undefined;
  private failure: Error | undefined;
  constructor(private readonly native: NativeBinding) {}

  call<T>(message: Record<string, unknown>): T {
    if (this.failure) throw this.failure;
    return JSON.parse(this.native.dispatch(JSON.stringify(message))) as T;
  }
  attach(id: number, receive: (event: NativeEvent) => void): void {
    this.windows.set(id, receive);
    this.timer ??= setInterval(() => this.drain(), 32);
  }
  detach(id: number): void {
    this.windows.delete(id);
    if (!this.windows.size && this.timer) {
      clearInterval(this.timer);
      this.timer = undefined;
    }
  }
  drain(): void {
    let events: NativeEvent[];
    try {
      events = JSON.parse(this.native.pollEvents()) as NativeEvent[];
    } catch (error) {
      this.failure = new Error("Besk event delivery failed", { cause: error });
      if (this.timer) clearInterval(this.timer);
      this.timer = undefined;
      this.windows.clear();
      try {
        this.native.dispatch('{"op":"shutdown"}');
      } catch {
        /* native loop may already be gone */
      }
      throw this.failure;
    }
    for (const event of events) this.windows.get(event.id)?.(event);
  }
  shutdown(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = undefined;
    this.windows.clear();
    try {
      this.native.dispatch('{"op":"shutdown"}');
    } catch {
      /* exiting */
    }
  }
}

let runtime: WindowRuntime | undefined;
function getRuntime(): WindowRuntime {
  if (!runtime) {
    runtime = new WindowRuntime(loadNative());
    process.once("exit", () => runtime?.shutdown());
  }
  return runtime;
}

export class Window {
  private closed = false;
  private readonly listeners = new Map<EventKind, Set<Handler>>();
  private constructor(
    private readonly runtime: WindowRuntime,
    private readonly id: number,
  ) {
    runtime.attach(id, (event) => this.receive(event));
  }

  static Create(input: WindowOptions = {}): Window {
    const normalized = options(input);
    const host = getRuntime();
    const id = host.call<number>({ op: "create", options: normalized });
    return new Window(host, id);
  }

  private call<T>(op: string, args: Record<string, unknown> = {}): T {
    if (this.closed) throw new Error("Window is closed");
    return this.runtime.call<T>({ op, id: this.id, ...args });
  }
  private change(op: string, args?: Record<string, unknown>): this {
    this.call<null>(op, args);
    return this;
  }
  private receive(event: NativeEvent): void {
    if (this.closed) return;
    if (event.kind === "close") this.finish();
    else this.emit(event.kind, event.data);
  }
  private emit(kind: EventKind, data: unknown): void {
    for (const listener of [...(this.listeners.get(kind) ?? [])]) {
      try {
        listener((data ?? undefined) as never);
      } catch (error) {
        queueMicrotask(() => {
          throw error;
        });
      }
    }
  }
  private finish(): void {
    if (this.closed) return;
    this.closed = true;
    this.runtime.detach(this.id);
    this.emit("close", undefined);
    this.listeners.clear();
  }

  Show(): this {
    return this.change("show");
  }
  Hide(): this {
    return this.change("hide");
  }
  Close(): void {
    if (this.closed) return;
    // Native close is idempotent even when the OS has already closed the window.
    this.call<null>("close");
    this.finish();
  }
  SetTitle(title: string): this {
    return this.change("setTitle", { title: validateTitle(title) });
  }
  SetSize(width: number, height: number): this {
    return this.change("setSize", {
      width: integer(width, 1, 16384, "width"),
      height: integer(height, 1, 16384, "height"),
    });
  }
  SetPosition(x: number, y: number): this {
    return this.change("setPosition", {
      x: integer(x, -2147483648, 2147483647, "x"),
      y: integer(y, -2147483648, 2147483647, "y"),
    });
  }
  SetFrame(enabled: boolean): this {
    return this.change("setFrame", { enabled: bool(enabled, "frame") });
  }
  Center(): this {
    return this.change("center");
  }
  Minimize(): this {
    return this.change("minimize");
  }
  Maximize(): this {
    return this.change("maximize");
  }
  Restore(): this {
    return this.change("restore");
  }
  GetSize(): Size {
    return this.call<Size>("getSize");
  }
  GetPosition(): Position {
    return this.call<Position>("getPosition");
  }
  IsVisible(): boolean {
    return this.call<boolean>("isVisible");
  }
  On<E extends EventKind>(event: E, handler: (value: WindowEvents[E]) => void): this {
    if (this.closed) throw new Error("Window is closed");
    if (typeof handler !== "function") throw new TypeError("Expected event listener");
    let handlers = this.listeners.get(event);
    if (!handlers) {
      handlers = new Set();
      this.listeners.set(event, handlers);
    }
    handlers.add(handler as Handler);
    return this;
  }
  Off<E extends EventKind>(event: E, handler: (value: WindowEvents[E]) => void): this {
    this.listeners.get(event)?.delete(handler as Handler);
    return this;
  }
}
