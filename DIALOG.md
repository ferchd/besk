# Dialog — incremento B (0.1.0)

API: OpenFile, OpenFiles, OpenDirectory, SaveFile, Message, Confirm. Las selecciones devuelven rutas Unicode o null al cancelar; Confirm devuelve true únicamente para Yes. SaveFile elige una ruta, no escribe archivos. Windows y Linux GTK3; no macOS/Wayland nativo. Los diálogos son independientes (sin parent ni modalidad ligada a Window en esta iteración).

Rust utiliza rfd 0.18.0 y Node-API AsyncTask para ejecutar operaciones bloqueantes fuera del hilo JS. Se admite un diálogo activo; solicitudes concurrentes se rechazan. Los errores de validación se rechazan como promesas. RFD puede devolver cancelación ante algunos fallos del backend; no se afirma distinción exhaustiva. ABI 2 exige recompilar el addon; versión pública permanece 0.1.0.

```ts
import { Dialog } from "besk";

const path = await Dialog.OpenFile({
  title: "Open database",
  filters: [{ name: "SQLite", extensions: ["db", "sqlite"] }],
});
```

Pruebas: validación Rust, cancelaciones reales y mensaje mediante automatización del escritorio en CI; confirmaciones positivas, selección real de rutas, interacción física y modalidad con ventana propietaria pendientes. No cerrar B hasta ampliar evidencia y aplicar lockfile/formato definitivos. GTK3 se requiere en Linux para compilar y ejecutar Dialog.
