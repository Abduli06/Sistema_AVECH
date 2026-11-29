---
name: avech-architecture
description: Reglas de arquitectura Next.js + Supabase, seguridad RLS y flujo de negocio para el sistema A.V.E.CH. Úsala siempre que crees tablas, Server Actions, rutas protegidas o lógica de roles.
---

# Reglas de Arquitectura y Seguridad (A.V.E.CH.)

1. **Stack obligatorio:** Next.js (App Router) con TypeScript estricto, Tailwind CSS, shadcn/ui y `@supabase/ssr`.
2. **Fuente de verdad:** Consulta siempre `docs/SPEC.md` y `docs/DATABASE.md` antes de crear consultas o formularios. No inventes columnas ni estados fuera de los `ENUM` definidos en `supabase/migrations/0001_initial_schema.sql`.
3. **Seguridad y Roles:**
   - Toda mutación debe ejecutarse mediante **Next.js Server Actions** validando sesión activa y rol en `public.perfiles_usuario`.
   - Nunca confíes solo en ocultar botones en el frontend; maneja y muestra en español las excepciones lanzadas por los triggers de PostgreSQL (ej. torneo cerrado, límite de 14 jugadores, jugador duplicado en torneo).
4. **Regla de Oro sobre Padrón (`personas`):**
   - Para usuarios `ENTRENADOR`, los campos biográficos (`curp`, `nombres`, `apellido_paterno`, `apellido_materno`, `fecha_nacimiento`, `folio_sired`, `lugar_residencia`) son **solo lectura** si la CURP ya existe en BD. Solo pueden actualizar `foto_path`.
   - Si se registra un atleta nuevo sin `folio_sired`, guárdalo con `folio_sired: null` para que aparezca en la bandeja de pendientes del Administrador.
