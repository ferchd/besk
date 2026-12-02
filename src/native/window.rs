use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::{
    collections::{HashMap, VecDeque},
    sync::{mpsc, Arc, Mutex, OnceLock},
    thread,
    time::Duration,
};
use winit::{
    application::ApplicationHandler,
    dpi::{LogicalPosition, LogicalSize},
    event::WindowEvent,
    event_loop::{ActiveEventLoop, ControlFlow, EventLoop, EventLoopProxy},
    window::{Window, WindowId},
};

const LIMIT: usize = 64;
const EVENT_LIMIT: usize = 4096;
const MAX_SIZE: u32 = 16384;
type Outcome = Result<Value, String>;
type Events = Arc<Mutex<VecDeque<Event>>>;

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct Options {
    title: String,
    width: u32,
    height: u32,
    frame: bool,
    resizable: bool,
}

#[derive(Debug, Deserialize)]
#[serde(tag = "op", rename_all = "camelCase", deny_unknown_fields)]
enum Command {
    Create { options: Options },
    Show { id: u32 },
    Hide { id: u32 },
    Close { id: u32 },
    SetTitle { id: u32, title: String },
    SetSize { id: u32, width: u32, height: u32 },
    SetPosition { id: u32, x: i32, y: i32 },
    SetFrame { id: u32, enabled: bool },
    Center { id: u32 },
    Minimize { id: u32 },
    Maximize { id: u32 },
    Restore { id: u32 },
    GetSize { id: u32 },
    GetPosition { id: u32 },
    IsVisible { id: u32 },
    Shutdown,
}

#[derive(Serialize)]
struct Event {
    id: u32,
    kind: &'static str,
    data: Value,
}

struct Request {
    command: Command,
    reply: mpsc::SyncSender<Outcome>,
}

struct Runtime {
    proxy: EventLoopProxy<Request>,
    events: Events,
    failed: Mutex<bool>,
}

static RUNTIME: OnceLock<Result<Runtime, String>> = OnceLock::new();

fn dimensions(width: u32, height: u32) -> Result<(), String> {
    if (1..=MAX_SIZE).contains(&width) && (1..=MAX_SIZE).contains(&height) {
        Ok(())
    } else {
        Err("invalid window dimensions".into())
    }
}

fn title_valid(title: &str) -> Result<(), String> {
    if title.len() <= 4096 && !title.contains('\0') {
        Ok(())
    } else {
        Err("invalid window title".into())
    }
}

fn runtime() -> Result<&'static Runtime, String> {
    RUNTIME.get_or_init(start).as_ref().map_err(Clone::clone)
}

fn start() -> Result<Runtime, String> {
    let events = Arc::new(Mutex::new(VecDeque::new()));
    let thread_events = Arc::clone(&events);
    let (tx, rx) = mpsc::sync_channel(1);
    thread::Builder::new()
        .name("besk-ui".into())
        .spawn(move || {
            // A panic during initialization must not cross the Node-API boundary.
            let result = std::panic::catch_unwind(|| {
                let mut builder = EventLoop::<Request>::with_user_event();
                #[cfg(target_os = "windows")]
                {
                    use winit::platform::windows::EventLoopBuilderExtWindows;
                    builder.with_any_thread(true);
                }
                #[cfg(target_os = "linux")]
                {
                    use winit::platform::x11::EventLoopBuilderExtX11;
                    builder.with_x11().with_any_thread(true);
                }
                let event_loop = builder.build().map_err(|e| e.to_string())?;
                let proxy = event_loop.create_proxy();
                // A dropped receiver means the initializer timed out. Do not run an orphan loop.
                if tx.send(Ok(proxy)).is_err() {
                    return Ok::<(), String>(());
                }
                let mut host = Host::new(thread_events);
                event_loop.set_control_flow(ControlFlow::Wait);
                event_loop.run_app(&mut host).map_err(|e| e.to_string())
            });
            match result {
                Ok(Ok(())) => {}
                Ok(Err(error)) => {
                    let _ = tx.try_send(Err(error));
                }
                Err(_) => {
                    let _ = tx.try_send(Err("native UI thread panicked".into()));
                }
            }
        })
        .map_err(|e| e.to_string())?;
    let proxy = rx
        .recv_timeout(Duration::from_secs(10))
        .map_err(|e| format!("UI initialization: {e}"))??;
    Ok(Runtime {
        proxy,
        events,
        failed: Mutex::new(false),
    })
}

pub fn dispatch(message: &str) -> Result<String, String> {
    if message.len() > 65536 {
        return Err("command too large".into());
    }
    let command: Command = serde_json::from_str(message).map_err(|e| e.to_string())?;
    let host = runtime()?;
    let mut failed = host.failed.lock().map_err(|_| "native state poisoned")?;
    if *failed {
        return Err("native runtime unavailable; restart application".into());
    }
    let (reply, receive) = mpsc::sync_channel(1);
    if host.proxy.send_event(Request { command, reply }).is_err() {
        *failed = true;
        return Err("native UI event loop stopped".into());
    }
    let result = match receive.recv_timeout(Duration::from_secs(2)) {
        Ok(value) => value?,
        Err(error) => {
            *failed = true;
            // A timed-out operation can still have executed. Fail closed, never retry implicitly.
            let (reply, _) = mpsc::sync_channel(1);
            let _ = host.proxy.send_event(Request {
                command: Command::Shutdown,
                reply,
            });
            return Err(format!(
                "native operation outcome uncertain: {error}; restart application"
            ));
        }
    };
    serde_json::to_string(&result).map_err(|e| e.to_string())
}

pub fn poll_events() -> Result<String, String> {
    let host = runtime()?;
    let mut events = host.events.lock().map_err(|_| "event queue poisoned")?;
    let batch: Vec<_> = events.drain(..).collect();
    serde_json::to_string(&batch).map_err(|e| e.to_string())
}

struct Host {
    next_id: u32,
    windows: HashMap<u32, Window>,
    ids: HashMap<WindowId, u32>,
    events: Events,
}

impl Host {
    fn new(events: Events) -> Self {
        Self {
            next_id: 1,
            windows: HashMap::new(),
            ids: HashMap::new(),
            events,
        }
    }

    fn emit(&self, id: u32, kind: &'static str, data: Value) {
        if let Ok(mut queue) = self.events.lock() {
            // Coalesce adjacent state changes and preserve close events under pressure.
            if let Some(last) = queue.back_mut() {
                if last.id == id && last.kind == kind && matches!(kind, "resize" | "move") {
                    last.data = data;
                    return;
                }
            }
            if queue.len() >= EVENT_LIMIT {
                if let Some(index) = queue.iter().position(|event| event.kind != "close") {
                    queue.remove(index);
                } else if kind != "close" {
                    return;
                }
            }
            queue.push_back(Event { id, kind, data });
        }
    }

    fn remove(&mut self, id: u32, notify: bool) -> Outcome {
        let Some(window) = self.windows.remove(&id) else {
            if id > 0 && id < self.next_id {
                return Ok(Value::Null);
            }
            return Err("unknown window".into());
        };
        self.ids.remove(&window.id());
        drop(window);
        if notify {
            self.emit(id, "close", Value::Null);
        }
        Ok(Value::Null)
    }

    fn window(&self, id: u32) -> Result<&Window, String> {
        self.windows
            .get(&id)
            .ok_or_else(|| "window is closed or unknown".into())
    }

    fn execute(&mut self, event_loop: &ActiveEventLoop, command: Command) -> Outcome {
        match command {
            Command::Create { options } => {
                dimensions(options.width, options.height)?;
                title_valid(&options.title)?;
                if self.windows.len() >= LIMIT {
                    return Err("window limit reached".into());
                }
                let id = self.next_id;
                self.next_id = id.checked_add(1).ok_or("window ID exhausted")?;
                let attrs = Window::default_attributes()
                    .with_title(options.title)
                    .with_inner_size(LogicalSize::new(options.width, options.height))
                    .with_decorations(options.frame)
                    .with_resizable(options.resizable)
                    .with_visible(false);
                let window = event_loop.create_window(attrs).map_err(|e| e.to_string())?;
                self.ids.insert(window.id(), id);
                self.windows.insert(id, window);
                return Ok(json!(id));
            }
            Command::Close { id } => {
                let result = self.remove(id, false)?;
                // JS completes explicit Close synchronously. No queued event for this
                // ID can reach a live listener, including a racing OS close request.
                if let Ok(mut queue) = self.events.lock() {
                    queue.retain(|event| event.id != id);
                }
                return Ok(result);
            }
            Command::Show { id } => self.window(id)?.set_visible(true),
            Command::Hide { id } => self.window(id)?.set_visible(false),
            Command::SetTitle { id, title } => {
                title_valid(&title)?;
                self.window(id)?.set_title(&title);
            }
            Command::SetSize { id, width, height } => {
                dimensions(width, height)?;
                let _ = self
                    .window(id)?
                    .request_inner_size(LogicalSize::new(width, height));
            }
            Command::SetPosition { id, x, y } => self
                .window(id)?
                .set_outer_position(LogicalPosition::new(x, y)),
            Command::SetFrame { id, enabled } => self.window(id)?.set_decorations(enabled),
            Command::Center { id } => {
                let window = self.window(id)?;
                let monitor = window
                    .current_monitor()
                    .or_else(|| event_loop.primary_monitor())
                    .ok_or("no monitor available")?;
                let origin = monitor.position();
                let area = monitor.size();
                let size = window.outer_size();
                let x = i64::from(origin.x) + (i64::from(area.width) - i64::from(size.width)) / 2;
                let y = i64::from(origin.y) + (i64::from(area.height) - i64::from(size.height)) / 2;
                window.set_outer_position(winit::dpi::PhysicalPosition::new(
                    x.clamp(i64::from(i32::MIN), i64::from(i32::MAX)) as i32,
                    y.clamp(i64::from(i32::MIN), i64::from(i32::MAX)) as i32,
                ));
            }
            Command::Minimize { id } => self.window(id)?.set_minimized(true),
            Command::Maximize { id } => self.window(id)?.set_maximized(true),
            Command::Restore { id } => {
                let window = self.window(id)?;
                window.set_minimized(false);
                window.set_maximized(false);
            }
            Command::GetSize { id } => {
                let w = self.window(id)?;
                let size = w.inner_size().to_logical::<f64>(w.scale_factor());
                return Ok(json!({"width":size.width,"height":size.height}));
            }
            Command::GetPosition { id } => {
                let w = self.window(id)?;
                let position = w
                    .outer_position()
                    .map_err(|e| e.to_string())?
                    .to_logical::<f64>(w.scale_factor());
                return Ok(json!({"x":position.x,"y":position.y}));
            }
            Command::IsVisible { id } => {
                return self
                    .window(id)?
                    .is_visible()
                    .map(|visible| json!(visible))
                    .ok_or_else(|| "visibility not supported".into())
            }
            Command::Shutdown => {
                self.windows.clear();
                self.ids.clear();
                event_loop.exit();
            }
        }
        Ok(Value::Null)
    }
}

impl ApplicationHandler<Request> for Host {
    fn resumed(&mut self, _event_loop: &ActiveEventLoop) {}

    fn user_event(&mut self, event_loop: &ActiveEventLoop, request: Request) {
        let result = self.execute(event_loop, request.command);
        let _ = request.reply.send(result);
    }

    fn window_event(
        &mut self,
        _event_loop: &ActiveEventLoop,
        native_id: WindowId,
        event: WindowEvent,
    ) {
        let Some(&id) = self.ids.get(&native_id) else {
            return;
        };
        let Some(window) = self.windows.get(&id) else {
            return;
        };
        match event {
            WindowEvent::CloseRequested | WindowEvent::Destroyed => {
                let _ = self.remove(id, true);
            }
            WindowEvent::Resized(size) => {
                let size = size.to_logical::<f64>(window.scale_factor());
                self.emit(
                    id,
                    "resize",
                    json!({"width":size.width,"height":size.height}),
                );
            }
            WindowEvent::Moved(position) => {
                let position = position.to_logical::<f64>(window.scale_factor());
                self.emit(id, "move", json!({"x":position.x,"y":position.y}));
            }
            WindowEvent::Focused(focused) => {
                self.emit(id, if focused { "focus" } else { "blur" }, Value::Null)
            }
            _ => {}
        }
    }
}

#[cfg(test)]
#[path = "../../tests/native/window.rs"]
mod tests;
