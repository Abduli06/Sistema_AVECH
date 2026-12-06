# SPEC.md — Sistema Integral de Gestión de Atletas, Cédulas y Rosters (A.V.E.CH.)

**Versión:** 1.0.0  
**Estado:** Aprobado para desarrollo (Fase 1 — Módulo Administrador)  
**Stack:** Next.js (App Router + TypeScript) · Tailwind CSS + shadcn/ui · Supabase (PostgreSQL, Auth, Storage) · Vercel  

---

## 1. Propósito y Alcance del Sistema

Reemplazar la operación manual basada en libros de Excel con macros (`Captura`, `Cédula`, `Roster 2`, `BaseDatos`) por una aplicación web centralizada, multiplataforma y **100% responsive** (móvil, tablet y escritorio) para la Asociación de Voleibol del Estado de Chiapas (A.V.E.CH.).

El sistema garantiza integridad de datos mediante validación por **CURP**, control de afiliaciones **SIRED**, flujo de autorización de equipos por torneo y generación automática de documentos oficiales listos para impresión y firma física en mesa de anotación.

### Fuera de alcance en v1.0 (Fases futuras)
* Generación automática de roles de juego, brackets, estadísticas por set o tablas de posiciones.
* Códigos QR de verificación digital en los PDFs (la validación en cancha se mantiene mediante firma autógrafa y sello oficial).
* Logotipos dinámicos por torneo (en v1.0 los logotipos institucionales FMVB, A.V.E.CH. y CEAVCH son fijos).

---

## 2. Roles de Usuario y Matriz de Permisos

El sistema opera con **separación estricta de portales**: el Administrador trabaja exclusivamente en `/admin/*` y el Entrenador opera exclusivamente en `/entrenador/*` (sin cruces de navegación ni acceso compartido de pantallas entre portales).

### 2.1. Administrador (Directiva / Tesorería de la Asociación — `/admin/*`)
* Control total (CRUD) sobre catálogos: **Ligas**, **Clubes**, **Campeonatos/Torneos** y **Categorías/Ramas**.
* Gestión de cuentas de usuarios/entrenadores (activar, suspender, restablecer acceso).
* Edición sin restricciones de cualquier registro del padrón de atletas y cuerpo técnico (incluyendo corrección de CURP, nombres, fechas de nacimiento y folios SIRED).
* **Bandeja de Pendientes SIRED:** Vista dedicada de atletas registrados sin folio SIRED para captura rápida cuando el tesorero emita la credencial.
* **Aprobación de Equipos:** Revisar y aprobar/rechazar solicitudes de alta de equipos enviadas por entrenadores.
* **Control de Cierre de Torneo:** Interruptor global por torneo (`Abierto` / `Cerrado`) para habilitar o congelar modificaciones en las cédulas inscritas.
* **Control de Obligatoriedad SIRED por Torneo (`requiere_sired`):** Interruptor por torneo (activo por defecto) para distinguir torneos federados (donde el folio SIRED es obligatorio en cédula) de torneos promocionales/abiertos (donde se permite generar cédula sin folio SIRED).
* Importación masiva inicial desde el padrón histórico (`Sired general abdul 2026.xlsx`).
* **Padrón General (`/admin/padron`):** Centro único de administración sobre `public.personas` con cruce de lectura hacia `public.ligas` y `public.cedula_integrantes` (`public.equipos`), alta directa de **Nueva Persona**, edición rápida de datos maestros, gestión de **Fotografía Oficial** (recorte interactivo 1:1 + compresión WebP `<= 150 KB`), búsqueda libre por nombre/CURP/folio y exportación filtrada a `.xlsx`.

### 2.2. Entrenador / Delegado (Usuario operativo — `/entrenador/*`)
* Registro autónomo de cuenta (nombre completo, correo, teléfono, contraseña) y acceso exclusivo a sus equipos asignados o aprobados. Si un entrenador no cuenta aún con equipos asignados, no tiene acceso a consultar ni explorar el padrón general.
* **Solicitud de Equipo Nuevo:** Puede solicitar el alta de un equipo para un torneo activo; el equipo permanece en estado `PENDIENTE_APROBACION` hasta que el Administrador lo habilite.
* **Gestión de Cédula (CRUD limitado a sus equipos aprobados y en torneos abiertos):**
  * Incorporación ágil de atletas/oficiales mediante verificación por **CURP exacta de 18 caracteres** directamente dentro del armado de su cédula (respetando candados de doble participación y límite `max_refuerzos`).
  * Dar de alta atletas nuevos que no existan aún en el padrón (`folio_sired = NULL` -> `PENDIENTE_SIRED`).
  * Actualizar fotografía oficial (únicamente para integrantes inscritos en alguno de sus equipos) y asignar número de playera (dorsal) y rol en cancha.
* **Generación de Documentos:** Descargar e imprimir la **Cédula Oficial** (2 páginas) y el **Roster Oficial** de sus equipos habilitados.

---

## 3. Reglas de Negocio Críticas

### 3.1. Unicidad, Gobernanza y Privacidad del Padrón — Modelo A (CURP y SIRED)
1. **Llave única natural:** La `CURP` (18 caracteres alfanuméricos en mayúsculas, validada por expresión regular oficial) identifica de forma única a cada persona en el sistema. No se permiten registros duplicados.
2. **Privacidad del Padrón (Modelo A):**
   * **Sin buscador abierto para Entrenadores:** La exploración del directorio general y la búsqueda libre por nombre están restringidas estrictamente al rol `ADMIN` en servidor.
   * **Incorporación ágil por CURP exacta:** Dentro del armado de cédulas de sus equipos aprobados (respetando doble participación y `max_refuerzos`), el `ENTRENADOR` únicamente puede verificar personas mediante una **CURP exacta de 18 caracteres** normalizada a mayúsculas.
   * **Permiso de fotografía vinculado al equipo:** Las Server Actions de subida/eliminación de fotografía exigen en servidor que, para rol `ENTRENADOR`, el `persona_id` esté inscrito en al menos un equipo donde `equipos.entrenador_id = auth.uid()` (vía `cedula_integrantes`). El `ADMIN` conserva permiso completo desde `/admin/padron`.
3. **Protección de datos oficiales (Solo lectura para Entrenadores):**
   * Si al capturar una CURP exacta la persona **ya existe** en el padrón, el sistema autocompleta sus datos (`Nombre(s)`, `Apellido Paterno`, `Apellido Materno`, `Fecha de Nacimiento`, `Folio SIRED`, `Lugar de Residencia`).
   * Para el **Entrenador**, todos estos campos son **estrictamente de solo lectura**; únicamente puede incorporar a la persona a su cédula con número de playera/rol y, una vez inscrita en alguno de sus equipos, actualizar su fotografía oficial.
   * Solo el **Administrador** puede modificar datos biográficos o corregir una CURP capturada con error.
4. **Flujo para Atletas sin SIRED:**
   * Si un entrenador registra a un integrante nuevo que aún no cuenta con credencial SIRED, el sistema permite guardarlo con `folio_sired = NULL` y estado `PENDIENTE_SIRED`.
   * El atleta queda visible automáticamente en el módulo **"Pendientes de SIRED"** del Administrador/Tesorero para su posterior captura y seguimiento de pago.

### 3.2. Reglas de Inscripción, Equipos y Elegibilidad por Torneo
1. **Alta de equipos:** Ningún entrenador puede llenar una cédula sin que el equipo haya sido aprobado previamente por el Administrador (`estado = APROBADO`).
2. **Candado de duplicidad por torneo:**
   * Un mismo jugador (`persona_id`) **no puede estar inscrito en dos equipos distintos dentro del mismo torneo**, salvo que la categoría tenga marcada explícitamente la bandera `permite_doble_participacion = true` (aplicable únicamente cuando el torneo abra categoría Libre y lo autorice la asociación).
3. **Composición de la Cédula Oficial (regla FMVB / A.V.E.CH.):**
   * **Atletas:** Mínimo 6, máximo **14 jugadores** por equipo (`CAPITÁN`, `LÍBERO`, `JUGADOR`). Números de playera únicos dentro del mismo equipo.
   * **Cuerpo Técnico / Oficiales:** Espacios dedicados para `COACH` (Entrenador - ET), `ASISTENTE` (Auxiliar - AE), `DELEGADO`, `REPRESENTANTE`, `MÉDICO` y `AUX. MÉDICO`.
4. **Cierre / Congelamiento de Torneo:**
   * Mientras `torneo.edicion_abierta = true`, los entrenadores pueden agregar, quitar o editar integrantes y dorsales en sus equipos aprobados.
   * Cuando el Administrador cambia `torneo.edicion_abierta = false`, todas las cédulas de ese torneo pasan a **solo lectura** para entrenadores (manteniendo habilitada la descarga de PDFs). Solo el Administrador conserva permisos de edición excepcional.
5. **Obligatoriedad de Folio SIRED por Torneo (`requiere_sired`):**
   * En torneos federados (`torneo.requiere_sired = true`, valor por defecto), todo atleta debe contar con folio SIRED válido para completar y emitir la cédula oficial.
   * En torneos promocionales o abiertos (`torneo.requiere_sired = false`), el sistema permite armar y generar la cédula oficial incluso con atletas cuyo `folio_sired` sea `NULL`.

---

## 4. Requerimientos Técnicos y de Producción

### 4.1. Interfaz Responsive y Optimización Móvil en Cancha
* Diseño *mobile-first* probado en resoluciones desde `360px` (teléfonos) hasta `1440px+` (laptops).
* **Compresión de fotografías en cliente (Browser):** Antes de enviar cualquier imagen a Supabase Storage, el navegador redimensionará y comprimirá la foto a formato `.webp` o `.jpg` (máx. `600x600 px`, peso objetivo `< 150 KB`) para evitar consumo excesivo de datos móviles en gimnasio y proteger la cuota gratuita de Storage.
* Las rutas locales heredadas del Excel (ej. `C:\Users\...`) se descartarán durante la migración, marcando esos registros como `sin_foto` para que entrenadores o administradores suban la imagen limpia.

### 4.2. Salidas Oficiales en PDF
El sistema generará dos documentos PDF con diseño fiel a los formatos vigentes de la asociación:
1. **Cédula de Inscripción Oficial (2 páginas tamaño carta):**
   * Encabezado con Campeonato, Fecha, Equipo, Rama (Varonil/Femenil), Categoría, Liga participante y colores de uniforme (playera/short).
   * Tabla de hasta 14 jugadores con fotografía incrustada, Nombre completo, Fecha de nacimiento, CURP, Ciudad, No. Playera, Folio SIRED y Rol.
   * Sección de oficiales (Médico, Aux. Médico, Delegado, Representante, Coach, Asistente) y bloque inferior para **Firma Presidente de Liga** y **Sello**.
2. **Roster Oficial de Juego (1 página para mesa de anotación):**
   * Logotipos institucionales fijos (`FMVB`, `A.V.E.CH.`, `CEAVCH`), nombre del equipo, colores de playera (1o. y 2o.), listado numerado del 1 al 14 y bloque de Oficiales (`ET` y `AE`).

### 4.3. Seguridad y Control de Acceso (Supabase RLS)
* **Row Level Security (RLS)** habilitado en todas las tablas de PostgreSQL.
* Políticas estrictas verificando `auth.uid()` y el rol almacenado en `perfiles_usuario`:
  * Los entrenadores solo pueden leer/escribir filas vinculadas a `equipos.entrenador_id = auth.uid()`.
  * Ninguna validación crítica depende únicamente del frontend; las restricciones de unicidad, cierre de torneo y permisos de edición se hacen cumplir en base de datos y Server Actions.
  * **Recuperación de contraseña segura (PKCE):** Flujo mediante código de un solo uso (`/auth/callback`) con lista blanca estricta de rutas internas (bloqueo de *Open Redirect*), mensajes neutros anti-enumeración de correos y validación de estado `ACTIVO` en `perfiles_usuario` antes de permitir el cambio de clave.

---

## 5. Plan de Construcción Incremental (Sprints)

| Sprint | Enfoque | Entregables principales |
| :--- | :--- | :--- |
| **Sprint 1 (Actual)** | **Cimientos y Módulo Administrador** | Esquema SQL + migraciones, RLS, importador del Excel `Sired general abdul 2026.xlsx`, CRUD de Ligas, Clubes, Torneos (con interruptor Abierto/Cerrado) y Bandeja de Pendientes SIRED. |
| **Sprint 2** | **Padrón Maestro y Gestión de Fotos** | Buscador rápido por CURP, ficha completa de atleta/oficial, compresión automática de imagen en cliente y subida a Supabase Storage. |
| **Sprint 3** | **Módulo Entrenador y Solicitudes** | Registro de entrenadores, flujo de solicitud de equipo nuevo -> aprobación del Admin, y armado interactivo de Cédula (validando cupo de 14 jugadores y no duplicidad en torneo). |
| **Sprint 4** | **Generación de PDFs y Despliegue Prod** | Plantillas PDF exactas de **Cédula** y **Roster Oficial**, pruebas *responsive* en móvil/tablet y despliegue final en Vercel + Supabase Producción. |

---

## 6. Convenciones de Repositorio en GitHub

* **Ramas:**
  * `main`: Código estable listo para producción.
  * `dev`: Rama de integración donde se prueban módulos completos antes de pasar a `main`.
  * `feature/<modulo>`: Ramas cortas por funcionalidad (ej. `feature/admin-torneos`, `feature/importador-excel`).
* **Estructura base:**
  ```text
  ├── .agents/skills/        # Reglas reutilizables para Antigravity
  ├── docs/                  # SPEC.md, DATABASE.md, ARCHITECTURE.md
  ├── supabase/migrations/   # Esquema SQL y políticas RLS versionadas
  └── src/                   # Aplicación Next.js (App Router + TypeScript)