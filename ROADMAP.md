# Besk 0.1.0 — alcance y orden

Objetivo final: competir con Electron, Tauri, BunElectron y, para casos adecuados, Flutter. No se afirma ninguna superioridad sin mediciones equivalentes. No habrá código de Beekeeper Studio en Besk.

## Reglas de ingeniería

- Un único `src/` con `native/` (Rust) y `typescript/` (SDK/CLI), exclusivamente código de producción.
- Pruebas fuera de `src/`: `tests/native`, `tests/typescript` y `tests/integration`.
- API sync-first para operaciones breves; promesas donde el resultado es genuinamente futuro.
- Cero Rust obligatorio para el usuario del framework; cero configuración obligatoria para ventanas básicas.
- No ocultar bloqueos; no inventar datos de estado ni implementar APIs ficticias.
- No añadir dependencias, abstracciones o funcionalidades anticipadamente.
- Validar el incremento anterior antes de comenzar el siguiente; mantener versión 0.1.0 durante su desarrollo.

## Incrementos

| Incremento | Alcance | Estado |
|---|---|---|
| A | Window: crear/mostrar/ocultar, tamaño/posición, marco, estados, múltiples ventanas, eventos, cierre | CI verde con lockfiles y formato; validación física parcial |
| B | Dialog: selector de archivos/carpetas, guardar y confirmaciones | implementación inicial; CI pendiente |
| C | WebView: HTML local, navegación y marco personalizado con zonas drag y botones | pendiente |
| D | Panel: superficies hijas, composición y layout; validar necesidad frente a DOM | pendiente |
| E | Puente seguro renderer-Bun, eventos, aislamiento y permisos | pendiente |
| F | CLI dev/build/package, distribución y pruebas de instalación limpia | pendiente; create y doctor son anticipos mínimos |
| G | Aplicación SQL externa inspirada en Beekeeper Studio | pendiente |

No añadir CEF, WebGPU, plugins, compatibilidad Electron, auto-update, runtime compartido ni motor gráfico propio hasta justificarlo.

## Puerta del incremento A

1. Instalar dependencias reales, versionar lockfiles, aplicar format y obtener check verde.
2. Compilar `besk_native.node` para Windows y Linux X11.
3. Ejecutar smoke nativo bajo Bun y probar el cierre manual, los eventos y un ciclo repetido de 100 ventanas.
4. Validar CPU en reposo, memoria de proceso completa, arranque y latencia p50/p95 de llamadas. Registrar SO, hardware y versiones.
5. Revisar reentrancia, event loop, recursos, cierre y errores nativos. Resolver macOS en un incremento propio, sin fingir soporte.

## Aplicación de referencia

`besk create beekeeperstudio` genera un proyecto genérico. El repositorio de la app contendrá conexiones SQL, editor, exploración de tablas, grilla y demás UI. El framework solo aporta primitivas de escritorio.

## Evidencia y puerta del incremento A

Referencia: [main 46874825844](https://github.com/ferchd/besk/actions/runs/46874825844), commit `c66f6281`, 2026-12-02. Windows y Ubuntu/X11 verdes.

| Criterio | Estado |
|---|---|
| Instalación real, lint, tipos y unit tests | Verificado en main |
| Lockfiles Bun y Cargo | Recuperados de CI; ambos sistemas generaron bytes idénticos; incorporados, nuevo CI congelado pendiente |
| Formato integral | Parche generado por Prettier y rustfmt aplicado; CI exige formato canónico, confirmación pendiente |
| Build Windows y Linux, ABI, smoke | Verificado |
| Eventos, cierre externo, 100 ciclos, reentrancia, consumidor | Verificado |
| CPU, RSS, primera creación y Show, latencia p50/p95 | Registrado en VALIDATION.md; no es arranque completo ni primer frame |
| Revisión de errores y recursos | Revisada; limitaciones documentadas |
| Cierre manual en escritorio físico | Windows: apertura y redimensionado comprobados por el mantenedor, con defecto visual no bloqueante [#4](https://github.com/ferchd/besk/issues/4); resto de comprobaciones y Linux físico pendientes |

No confundir cierre externo automatizado con interacción humana en un escritorio físico. El mantenedor autoriza encadenar incrementos tras CI verde, sin fusionarlos; las validaciones físicas se completarán conjuntamente después. No declarar una comprobación física aprobada sin evidencia. macOS y Wayland nativo no son objetivos de A.
