# Sistema de Gestión de Atletas, Cédulas y Rosters — A.V.E.CH.

Plataforma web responsive (*mobile-first*) para el control del padrón estatal de atletas, validación de afiliaciones **SIRED**, gestión de solicitudes de equipos por torneo y generación automática de **Cédulas Oficiales** y **Rosters de Juego** para la Asociación de Voleibol del Estado de Chiapas (A.V.E.CH.).

## Stack Tecnológico

* **Frontend & Backend:** Next.js (App Router + TypeScript), Tailwind CSS, shadcn/ui
* **Base de Datos & Autenticación:** Supabase (PostgreSQL 15+, Row Level Security, Supabase Auth)
* **Almacenamiento de Archivos:** Supabase Storage (`fotos-atletas` con compresión cliente en WebP)
* **Importación & Documentos:** SheetJS (`xlsx`) y generación de PDF oficial

## Arquitectura y Documentación

* [`docs/SPEC.md`](./docs/SPEC.md) — Especificación funcional, roles y reglas de negocio.
* [`docs/DATABASE.md`](./docs/DATABASE.md) — Diagrama Entidad-Relación, triggers de integridad y políticas RLS.
* [`supabase/migrations/`](./supabase/migrations/) — Migraciones SQL versionadas.

## Instalación y Desarrollo Local

1. Clonar el repositorio e instalar dependencias:
   ```bash
   npm install