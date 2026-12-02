# Validación de Besk 0.1.0 — incremento A

## Evidencia vigente

- [PR #2, ejecución 46874027835](https://github.com/ferchd/besk/actions/runs/46874027835): ambos jobs aprobados.
- [main, ejecución 46874825844](https://github.com/ferchd/besk/actions/runs/46874825844): commit `c66f6281acacd833a97d3616ba31ddd85903f96477d26fb2e0af88bdd500da65`, ambos jobs aprobados el 2026-12-02.
- Bun 1.3.3, rustc 1.100.1, x64. 6 pruebas TypeScript y 2 Rust aprobadas por plataforma. Clippy con -D warnings, ESLint y tipos estrictos aprobados.
- Build Release, ABI 1, dos ventanas, eventos resize/move/close del SO, eliminación de listeners, 100 ciclos, cierre externo y reentrancia aprobados. El consumidor generado instaló el tarball y ejecutó su propia copia del addon.

## Línea base de rendimiento de main

| Métrica | Windows | Ubuntu/X11 |
|---|---:|---:|
| Primera creación + Show (ms) | 36.833 | 15.859 |
| RSS antes del addon (MiB) | 113.63 | 50.06 |
| RSS ventana visible (MiB) | 141.76 | 56.86 |
| RSS tras reposo (MiB) | 141.50 | 56.86 |
| CPU en reposo (% de un núcleo) | 0.751 | 0.722 |
| GetSize p50 (ms) | 0.03880 | 0.04043 |
| GetSize p95 (ms) | 0.06600 | 0.07289 |

Windows: AMD EPYC 9V45, 4 vCPU, 17174360064 bytes RAM, OS 10.0.26100. Ubuntu: Intel Xeon 6975P-C, 4 vCPU, 16463376384 bytes RAM, kernel 7.0.0-1018-aws, Xvfb/Openbox. 200 muestras GetSize por proceso; reposo de aproximadamente 2 s. RSS del proceso completo de Bun, no del addon aislado. Primera creación + Show mide la llamada después de iniciar Bun, no tiempo de proceso a primer frame. Muestras de CI virtualizadas, sin umbral ni comparación con competidores.

## Lockfiles y reproducibilidad

Los lockfiles provienen de los artefactos del PR #2, Windows 15599454891 y Linux 15600051968. Se verificó el SHA-256 de ambos ZIP contra la API y la igualdad byte a byte de cada lockfile.

- bun.lock SHA-256: 1e761e3cd0e674b9f60328ef889aad5ad5e842f20014d493807ff7ebe55862b2
- Cargo.lock SHA-256: dd9799f701d83c603da1d75cd75202ac7a281052b488037e30543a7499239934

CI pasa a bun install --frozen-lockfile y Cargo a --locked. Rust se fija a 1.100.1, observado en main. El nuevo CI debe confirmar estos cambios. El parche de formato se generó con Prettier y rustfmt en [CI 46875704234](https://github.com/ferchd/besk/actions/runs/46875704234); el ZIP 15600338081 fue verificado contra su SHA-256 80c3202baadd1db8b2397d0525426796b1b531e4de684c96ae0efe9354bf893d. Se aplicó cada hunk contra su contexto original en diez archivos. CI ahora exige bun run format:check sobre el código versionado. Confirmación del nuevo commit pendiente.

## Revisión de recursos y errores

- Hilo UI dedicado, handles Rust, espera acotada: las llamadas pueden bloquear hasta el timeout.
- Close idempotente, listeners descartados al cerrar, eventos obsoletos descartados por Rust. Cierre externo, repetido, apertura desde listener y 100 ciclos comprobados. No demuestra ausencia de fugas a largo plazo.
- Polling de 32 ms provisional; no se ha medido latencia de eventos p95 ni recuperación tras pánico. OnceLock no permite reiniciar runtime tras fallo; reiniciar proceso es la recuperación. macOS y Wayland nativo fuera de A.
- No se prueba primer frame, todos los cambios de estado ni geometría exacta en todos los gestores. Prueba física pendiente; formato aplicado, comprobación CI pendiente.

## Verificación manual pendiente

En Windows 10/11 x64 y una sesión Linux X11 real: compilar con bun install --frozen-lockfile y bun run build:release, generar app con besk create native-reference, instalar y ejecutar. Mover/redimensionar con ratón, minimizar/restaurar/maximizar, cerrar con botón del sistema y comprobar salida natural. Registrar commit, SO, hardware, fecha, resultado y anomalías. Probar adicionalmente SetFrame(false) y cierre programático, sin exigir barra personalizada. No declarar aprobado sin evidencia real.

### Evidencia manual parcial — 2026-12-02

El mantenedor ejecutó la aplicación native-reference en un escritorio Windows y confirmó que la ventana abre y se puede redimensionar. Durante un redimensionado rápido se observan regiones rectangulares negras y blancas en el área cliente (captura aportada en la conversación de desarrollo). Registrado como defecto visual no bloqueante [#4](https://github.com/ferchd/besk/issues/4), causa aún no demostrada. No se confirma si desaparece al terminar de redimensionar. No se han confirmado los demás pasos manuales, revisión física Linux ni commit exacto de la prueba. No se declara la puerta A cerrada.

### Formato multiplataforma

CI 46876073434 pasó en Ubuntu, pero Windows reportó diez archivos TypeScript con diferencias Prettier, incluidos archivos que ya estaban formateados. La política anterior permitía conversión CRLF en checkout. Se fija LF mediante .gitattributes y endOfLine en Prettier; se mantiene el control de formato obligatorio. La corrección debe verificarse en CI.

## Historial

La entrega inicial solo ejecutó pruebas simuladas del SDK; PR #1 corrigió checkout SHA-256; PR #2 corrigió empaquetado local y visibilidad asíncrona del SO. Las ejecuciones anteriores fallidas permanecen en GitHub.

## Cierre automatizado de A

[main 46892029395](https://github.com/ferchd/besk/actions/runs/46892029395) aprobó Windows y Ubuntu con formato canónico, lockfiles y pruebas nativas. La prueba física sigue parcial (#4). El mantenedor indicó continuar mediante PR encadenados, cada uno con CI verde antes del siguiente; las fusiones y validación física se harán conjuntamente. No se considera completada la validación física.
