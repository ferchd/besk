# Validación de Besk 0.1.0

## Evidencia posterior en GitHub Actions

La ejecución [46871785782](https://github.com/ferchd/besk/actions/runs/46871785782) de main concluyó con éxito en Windows y Ubuntu: instalación Bun, tipos, ESLint, pruebas TypeScript y Rust, Clippy, build Release, ABI y smoke gráfico de dos ventanas. Los resultados históricos del entorno inicial aparecen abajo y no describen el estado actual. El nuevo conjunto de pruebas de ciclo de vida, consumidor y métricas aún requiere CI verde; no se han registrado resultados por anticipado.

## Evidencia histórica de la primera entrega

Entorno: Linux x86_64 de ejecución de ChatGPT, Node.js 22.16.0 y TypeScript 5.8.3 global. No hay Bun, Cargo, Rust, rustfmt, Clippy, ESLint, Prettier o acceso DNS al registro npm.

| Comprobación | Resultado |
|---|---|
| SDK con transporte simulado | 6/6 aprobadas con Node.js 22 y transformación de tipos |
| TypeScript estricto | Aprobado con tsc 5.8.3 y tipos Node locales (no tipos Bun del proyecto) |
| CLI create beekeeperstudio | Aprobado con Node.js; archivo creado y nombre correcto |
| CLI colisión y nombre inválido | Ambos rechazados correctamente |
| Instalación Bun y lockfiles | Pendiente |
| ESLint, Prettier, Husky | Configurados, no ejecutados |
| Rust check/format/clippy/tests | Pendientes |
| Native addon en Bun | Pendiente |
| Ventanas reales Windows/Linux | Pendientes |
| GitHub Actions | Configurado, no ejecutado |
| Instalador de aplicación | Fuera de este incremento |

Reproducción de pruebas aisladas en Node (no reemplaza Bun):

```
node --experimental-strip-types --experimental-transform-types --test tests/typescript/window.test.ts
```

No hay evidencia de compilación Rust o ejecución gráfica. No declarar que Window funciona hasta superar el smoke nativo. El diseño de winit y Node-API se contrastó con documentación pública, pero todavía debe verificarse la integración. La espera síncrona puede degradar la capacidad de respuesta; la cola de eventos por polling es provisional. No hay comparación de rendimiento con competidores.

## Reorganización de pruebas

- Suite TypeScript reejecutada desde `tests/typescript`: 6/6 aprobadas en Node.js 22.
- Chequeo estricto TypeScript con tipos Node locales: aprobado, incluyendo las nuevas rutas de pruebas.
- Las dos pruebas unitarias Rust conservan acceso a símbolos privados mediante un módulo externo condicionado a `cfg(test)`. Su compilación y el smoke nativo siguen pendientes por falta de Cargo y Bun.
- Los comandos públicos, los hooks y CI mantienen su interfaz; los scripts, las rutas de importación y las reglas de análisis incluyen `tests/`.

## PR #2: diagnóstico de integración del consumidor

La ejecución [46873037276](https://github.com/ferchd/besk/actions/runs/46873037276) aprobó en ambos sistemas tipos, linters, pruebas unitarias, compilación Release, ABI, smoke y ciclo de vida (incluidos eventos de SO y 100 ventanas). Falló la aplicación externa: Windows EBUSY al instalar la dependencia de carpeta local; Ubuntu comprobó visibilidad antes de que X11 aplicara Show(). Se sustituye la dependencia de carpeta por un tarball autocontenido del SDK para la plataforma actual y se espera hasta 5 s por visibilidad, sin cambiar la semántica pública de Show(). La nueva prueba verifica el hash del addon instalado y que no se resuelve al checkout. La corrección, las métricas y los lockfiles aún requieren evidencia de CI.
