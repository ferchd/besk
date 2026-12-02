# Besk — 0.1.0 (en desarrollo)

Besk es una biblioteca de escritorio para Bun y TypeScript. Rust proporciona las operaciones nativas; no hay Electron, Tauri, servidor HTTP, proceso auxiliar ni código de cliente SQL en esta iteración. La versión sigue siendo 0.1.0: **no es una release estable; integración Window básica verificada en CI**.

## Primer incremento: Window

```ts
import { Window } from "besk";

const window = Window.Create({ title: "Besk Studio", width: 1000, height: 700 });
window.SetFrame(false).Center().Show();
window.On("resize", ({ width, height }) => console.log(width, height));
window.On("close", () => console.log("Closed"));
```

Los métodos de Window no devuelven promesas. No se necesita `Application.Run()` ni un loop JS explícito. Una ventana creada empieza oculta; `Show()` la muestra. Mientras existan ventanas, el SDK conserva el proceso activo. Al cerrar la última, la aplicación puede terminar si no tiene otro trabajo pendiente. No se garantiza que el gestor de ventanas aplique inmediatamente el tamaño, posición o visibilidad solicitados.

## Requisitos y arranque

- Windows 10/11 x64: Bun 1.3.3, Rust estable MSVC, Visual Studio Build Tools con Desktop development with C++ y Windows SDK.
- Linux x64: Bun 1.3.3, Rust estable, compilador C y sesión X11 (XWayland puede servir, sin validación). Ubuntu: `sudo apt-get install build-essential pkg-config libx11-dev libxi-dev libxrandr-dev libxkbcommon-dev libxkbcommon-x11-dev libxcursor-dev libxinerama-dev`.
- Node.js 22 para las herramientas de desarrollo que dependen de Node (ESLint/lint-staged); no es el runtime objetivo de la aplicación.
- macOS y Wayland nativo no están soportados en esta iteración. No simular una ventana en plataformas no soportadas.

```sh
git init                      # únicamente si la carpeta no es ya un repo
bun install --frozen-lockfile
bun run format                # normaliza Rust y TS con herramientas instaladas
bun run check
bun run build
bun run smoke:native           # requiere escritorio real o Xvfb + window manager
bun link
```

En Windows, ejecutar desde una terminal con Rust y MSVC disponibles. En Linux CI se usa Xvfb con Openbox. `bun run build` genera `besk_native.node` para la plataforma actual, no un instalador ni un ejecutable autónomo. El archivo se crea desde el cdylib de Cargo. Los binarios no se distribuyen con esta entrega. La raíz debe ser escribible.

## Crear un proyecto de aplicación

En una carpeta distinta de Besk:

```sh
besk create beekeeperstudio
cd beekeeperstudio
bun install
bun run dev
```

El generador crea una aplicación genérica de una ventana, no un clon SQL. Para este incremento Besk debe estar compilado antes de ejecutar `create`. El generador empaqueta una copia local del SDK y del addon nativo en `vendor/besk-0.1.0.tgz` y declara una dependencia `file:` relativa al archivo. La app no depende de la ruta del checkout ni instala las dependencias de desarrollo de Besk. El paquete corresponde al sistema operativo y arquitectura donde se generó; no es todavía un mecanismo de distribución multiplataforma. `besk doctor` carga el addon y comprueba su ABI; no crea ventanas. No se ofrece empaquetado de aplicaciones todavía. En la máquina local se puede ejecutar el generador sin link mediante `bun /ruta/besk/src/typescript/cli.ts create nombre`.

## API Window

| Método | Retorno | Semántica |
|---|---|---|
| `Create(options?)` | Window | Crea ventana nativa oculta; defaults 800×600, marco nativo y redimensionable |
| `Show()`, `Hide()` | this | Solicita visibilidad |
| `SetTitle(title)` | this | Actualiza título |
| `SetSize(width,height)` | this | Solicita tamaño interior en unidades lógicas |
| `SetPosition(x,y)` | this | Solicita posición exterior en unidades lógicas |
| `SetFrame(enabled)` | this | Habilita/deshabilita decoraciones del SO; no implementa barra personalizada |
| `Center()` | this | Centra en el monitor (área total, no work area) |
| `Minimize()`, `Maximize()`, `Restore()` | this | Solicita estado al gestor de ventanas |
| `GetSize()`, `GetPosition()` | Size, Position | Consulta estado nativo, no caché JS |
| `IsVisible()` | boolean | Consulta visibilidad, o error si el backend no la soporta |
| `On(event,handler)`, `Off(event,handler)` | this | Registra/elimina listeners |
| `Close()` | void | Destruye la ventana, idempotente |

Eventos: `resize`, `move`, `focus`, `blur`, `close`. `close` notifica una destrucción, no es cancelable. Los cambios OS son asíncronos; no se garantiza recibir cada evento intermedio. Los métodos sobre ventanas cerradas lanzan error salvo `Close()` y `Off()`. Máximo 64 ventanas simultáneas; tamaño 1–16384 unidades lógicas; título hasta 4096 bytes. Solo hilo JS principal. No hay soporte de llamadas desde Workers.

## Arquitectura

```
Bun / TypeScript Window
       | Node-API (napi-rs), comando pequeño
       v
Rust: dispatch -> EventLoopProxy -> hilo UI winit
       | respuesta síncrona acotada
       v
Window nativa Windows / X11
```

La UI corre en un hilo Rust dedicado (winit permite any_thread en Windows/X11). El addon vive en el proceso de Bun. La primera creación puede esperar hasta 10 s por inicialización; cada comando posterior hasta 2 s por confirmación del hilo UI. No se trata de una API no bloqueante: una operación lenta bloquea temporalmente el hilo JS. Si expira un comando, su resultado puede ser incierto; el runtime queda inutilizable y solicita el cierre del loop. No se reintenta. Se usa JSON interno para comandos simples, no IPC de procesos ni RPC de aplicación. La cola de eventos se consulta cada 32 ms solo cuando hay ventanas; los eventos de movimiento y resize adyacentes se pueden combinar. Esta solución es experimental y debe medirse; el siguiente paso es estudiar notificaciones push de Node-API y reducir costes de serialización. macOS requiere una estrategia distinta por restricciones del hilo principal.

## Organización de pruebas

```text
src/
  native/                     # Rust de producción
  typescript/                 # SDK y CLI de producción
tests/
  native/window.rs            # pruebas unitarias Rust (acceso a símbolos privados)
  typescript/window.test.ts   # pruebas unitarias del SDK
  integration/window.smoke.ts # prueba de integración gráfica real
```

Las pruebas Rust se enlazan exclusivamente con `#[cfg(test)]` desde el módulo correspondiente; no se incluyen en el binario de producción. Las pruebas TypeScript están fuera de los archivos distribuidos por `package.json`. El smoke gráfico se ejecuta por separado, no en la suite unitaria. ESLint, Prettier y TypeScript revisan también las pruebas; Cargo, Clippy y Rustfmt incluyen el módulo de pruebas Rust. Los comandos de Husky y CI se conservan.

## Calidad y desarrollo

| Comando | Propósito |
|---|---|
| `bun run typecheck` | TypeScript estricto |
| `bun run lint` | ESLint + typescript-eslint |
| `bun run format` | Prettier y rustfmt |
| `bun run format:check` | Validación de formato |
| `bun run lint:rust` | Clippy, advertencias tratadas como errores |
| `bun run test` | Pruebas SDK aisladas |
| `bun run test:rust` | Pruebas Rust |
| `bun run smoke:native` | Dos ventanas nativas con ciclo de vida real |
| `bun run check` | Tipos, linters y unit tests |

Husky configura pre-commit (lint-staged, tipos y rustfmt) y pre-push (check). GitHub Actions define la matriz Windows/Linux, compila el addon y ejecuta la prueba gráfica. El workflow de main [46871785782](https://github.com/ferchd/besk/actions/runs/46871785782) aprobó el smoke básico en Windows y Linux/X11. Los lockfiles generados en CI se incorporan al repositorio y se exige instalación congelada. Rust se fija a 1.100.1; los cambios están sujetos al nuevo CI. El formateo canónico se aplicó desde un parche generado por las herramientas reales de CI; el workflow exige format:check. No se han instalado node_modules ni crates en este entorno.

Ver [ROADMAP.md](ROADMAP.md) y [VALIDATION.md](VALIDATION.md). Licencia del proyecto aún no definida; no se presupone permiso de redistribución.

### Verificación ampliada del incremento A

- `bun run test:native:lifecycle`: eventos nativos, cierre solicitado externamente, 100 ciclos y reentrancia. Linux requiere `wmctrl` y un gestor de ventanas X11.
- `bun run test:native:package`: genera e instala una app externa mediante un tarball local `file:` y usa el export público `besk` para abrir y cerrar una ventana.
- `bun run metrics:native`: genera `window-metrics.json` con latencia p50/p95 de GetSize, tiempo de primera creación + Show (no arranque completo ni primer frame), RSS y CPU del proceso Bun en reposo. No establece umbrales ni compara competidores.

Los nuevos checks se deben verificar en CI antes de cerrar el incremento A. El cierre externo automatizado no reemplaza una prueba manual en un escritorio físico.
