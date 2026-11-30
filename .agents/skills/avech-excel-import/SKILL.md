---
name: avech-excel-import
description: Reglas de mapeo, limpieza y validación para importar el padrón multi-pestaña SIRED en formato .xlsx hacia public.personas en Supabase.
---

# Skill: Importador Masivo SIRED (A.V.E.CH.)

## 1. Estructura del Libro Excel Real
- **Múltiples pestañas por Liga:** Cada hoja representa una liga (ej. `(18). MAPASTEPEC`, `(17). SALINEROS IXTAPA`). El importador debe leer todas las pestañas y permitir seleccionar cuáles procesar.
- **Fila de encabezados dinámica:** Los encabezados no están en la fila 1; buscar dinámicamente la fila que contiene la columna `Curp` / `CURP` (habitualmente fila 11) y leer registros a partir de la fila siguiente.

## 2. Mapeo de Columnas y Privacidad
- **Columnas permitidas:** `CURP`, `FOLIO SIR` (o `Folio SIRED`), `Nombre`, `Apellido Paterno`, `Apellido Materno`, `Género`, `Función`, `Liga`.
- **Columnas ignoradas (NO almacenar):** `No.`, `RFC de la Asociación`, `Función en el consejo`, `Escolaridad`, `Cursando`, `Direccion`, `Calle`, `CP`, `No. Exterior`, `No. Interior`, `Correo`, `Teléfono`, y rutas locales de fotos.

## 3. Reglas de Transformación y Validación (Zod)
- **CURP:** `trim().toUpperCase()`, longitud exacta de 18 caracteres cumpliendo el patrón oficial mexicano. Es la llave de conflicto (`ON CONFLICT (curp)`).
- **Fecha de nacimiento (`YYYY-MM-DD`):** Calcularla desde la CURP:
  - Dígitos 5–6 (`AA`), 7–8 (`MM`), 9–10 (`DD`).
  - Siglo según carácter 17 (índice 16): si es dígito (`0–9`) -> `19AA`; si es letra (`A–Z`) -> `20AA`.
- **Género:** Normalizar `MASCULINO` / `FEMENINO` (verificando coherencia con la posición 11 `H`/`M` de la CURP).
- **Rol / Función:** Mapear `DEPORTISTA` -> `JUGADOR`; `ENTRENADOR` -> `COACH`; conservar otros roles técnicos válidos (`ASISTENTE`, `DELEGADO`, `MEDICO`) según el enum de `public.personas`.
- **Folio SIRED:** Guardar como `TEXT` limpio (soporta folios simples como `15002` o compuestos como `15044/1502...`). Si la celda está vacía o contiene un consecutivo corto menor a 4 dígitos (ej. `1`, `2`, `15`), asignar `NULL` para enviarlo a la Bandeja de Pendientes SIRED.
- **Liga / Municipio:** Usar el texto de la columna `Liga` (o limpiar el prefijo numérico del nombre de la pestaña si viene vacío, ej. `(7). FENIX TONALA` -> `FENIX TONALA`) para llenar `liga_origen_texto` / `lugar_residencia` y vincular `liga_origen_id` si existe coincidencia en `public.ligas`.

## 4. Upsert Idempotente y Reporte
- Ejecutar `upsert` por lotes sobre `public.personas` usando `curp` como conflicto, sin sobrescribir `foto_path` si el atleta ya tiene foto cargada.
- Devolver siempre vista previa antes de guardar y reporte final con conteos de **Insertados**, **Actualizados** y **Filas con error** (pestaña, número de fila y motivo).
