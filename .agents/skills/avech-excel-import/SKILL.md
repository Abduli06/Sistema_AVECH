---
name: avech-excel-import
description: Reglas para parsear, limpiar e importar el archivo histórico Sired general abdul 2026.xlsx hacia PostgreSQL sin duplicar registros ni romper rutas de fotos.
---

# Reglas de Importación Masiva desde Excel SIRED

1. **Librería:** Usa `xlsx` (SheetJS) en el servidor o un parser validado con `zod` antes de hacer `upsert` en `public.personas`.
2. **Mapeo de columnas del Excel (`BaseDatos` / `Sired general`):**
   - `CURP` -> `curp.trim().toUpperCase()` (descartar filas sin CURP válida de 18 caracteres y reportarlas en un resumen de errores descargable/visible).
   - `Rol` -> Ignorar como campo fijo en `personas` (en el sistema el rol `JUGADOR`/`COACH` pertenece a la cédula del equipo, no a la persona global).
   - `Nombre(s)`, `Apellido paterno`, `Apellido materno` -> Normalizar espacios dobles y mayúsculas limpias.
   - `Fecha de nacimiento` -> Convertir fechas seriales de Excel o formato `DD/MM/YYYY` a `YYYY-MM-DD`.
   - `Liga` -> Guardar texto limpio en `liga_origen_texto` y vincular `liga_origen_id` si coincide con una liga existente.
   - `Folio SIRED` -> Convertir a `TEXT` limpio; si está vacío o es `"0"` / `"PENDIENTE"`, guardar como `NULL`.
   - `Lugar de residencia` -> Guardar en `lugar_residencia`.
   - `Foto en celda` / `RutaFoto` -> **Ignorar completamente** rutas locales tipo `C:\Users\...`; dejar `foto_path = NULL`.
3. **Idempotencia:** Usa `ON CONFLICT (curp) DO UPDATE` actualizando únicamente campos faltantes o `folio_sired` si el Excel trae un folio válido y la BD tenía `NULL`. Mostrar al final un reporte exacto: `Insertados`, `Actualizados`, `Omitidos con error`.
