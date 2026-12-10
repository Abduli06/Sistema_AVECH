-- ============================================================================
-- MIGRACIÓN 0006: ENDURECIMIENTO DE RLS E INTEGRIDAD EN `public.equipos`
-- ============================================================================
-- Garantiza en PostgreSQL que:
-- 1. Toda categoría asignada a un equipo pertenezca realmente al torneo elegido.
-- 2. Un ENTRENADOR activo solo pueda solicitar equipos propios en torneos
--    activos con `edicion_abierta = TRUE` y siempre en estado
--    `PENDIENTE_APROBACION` (sin campos de aprobación/rechazo).
-- 3. Un ENTRENADOR nunca pueda auto-aprobarse ni alterar estado, motivo de
--    rechazo, aprobador, entrenador, torneo o categoría en un UPDATE.
-- 4. `updated_at` se actualice automáticamente en cada modificación.

CREATE OR REPLACE FUNCTION public.proteger_integridad_equipo()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  -- 1. Integridad compuesta: la categoría debe pertenecer al torneo seleccionado
  IF NOT EXISTS (
    SELECT 1
    FROM public.categorias_torneo c
    WHERE c.id = NEW.categoria_id
      AND c.torneo_id = NEW.torneo_id
  ) THEN
    RAISE EXCEPTION 'La categoría seleccionada no pertenece al torneo indicado.';
  END IF;

  -- 2. Reglas estrictas para usuarios no administradores (ENTRENADOR)
  IF NOT public.es_admin() THEN
    IF NOT EXISTS (
      SELECT 1
      FROM public.perfiles_usuario p
      WHERE p.id = auth.uid()
        AND p.rol = 'ENTRENADOR'
        AND p.estado = 'ACTIVO'
    ) THEN
      RAISE EXCEPTION 'Solo un entrenador activo puede gestionar solicitudes de equipo.';
    END IF;

    IF TG_OP = 'INSERT' THEN
      IF NEW.entrenador_id <> auth.uid() THEN
        RAISE EXCEPTION 'No puedes registrar equipos a nombre de otro entrenador.';
      END IF;

      IF NEW.estado <> 'PENDIENTE_APROBACION'
         OR NEW.aprobado_por IS NOT NULL
         OR NEW.aprobado_at IS NOT NULL
         OR NEW.motivo_rechazo IS NOT NULL THEN
        RAISE EXCEPTION 'Toda solicitud de equipo debe enviarse en estado PENDIENTE_APROBACION.';
      END IF;

      IF NOT EXISTS (
        SELECT 1
        FROM public.torneos t
        WHERE t.id = NEW.torneo_id
          AND t.activo = TRUE
          AND t.edicion_abierta = TRUE
      ) THEN
        RAISE EXCEPTION 'El torneo seleccionado no está abierto para nuevas solicitudes de equipo.';
      END IF;
    ELSIF TG_OP = 'UPDATE' THEN
      IF NEW.estado <> OLD.estado
         OR COALESCE(NEW.motivo_rechazo, '') <> COALESCE(OLD.motivo_rechazo, '')
         OR NEW.aprobado_por IS DISTINCT FROM OLD.aprobado_por
         OR NEW.aprobado_at IS DISTINCT FROM OLD.aprobado_at
         OR NEW.entrenador_id <> OLD.entrenador_id
         OR NEW.torneo_id <> OLD.torneo_id
         OR NEW.categoria_id <> OLD.categoria_id THEN
        RAISE EXCEPTION 'Solo el Administrador puede aprobar, rechazar o cambiar la adscripción de un equipo.';
      END IF;
    END IF;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    NEW.updated_at := NOW();
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_proteger_integridad_equipo ON public.equipos;
CREATE TRIGGER trg_proteger_integridad_equipo
BEFORE INSERT OR UPDATE ON public.equipos
FOR EACH ROW EXECUTE FUNCTION public.proteger_integridad_equipo();

-- Endurecimiento de políticas RLS en `public.equipos`
DROP POLICY IF EXISTS "Entrenador solicita equipo nuevo" ON public.equipos;
CREATE POLICY "Entrenador solicita equipo nuevo" ON public.equipos
  FOR INSERT TO authenticated
  WITH CHECK (
    public.es_admin()
    OR (
      entrenador_id = auth.uid()
      AND estado = 'PENDIENTE_APROBACION'
      AND aprobado_por IS NULL
      AND aprobado_at IS NULL
      AND motivo_rechazo IS NULL
      AND EXISTS (
        SELECT 1
        FROM public.perfiles_usuario p
        WHERE p.id = auth.uid()
          AND p.rol = 'ENTRENADOR'
          AND p.estado = 'ACTIVO'
      )
      AND EXISTS (
        SELECT 1
        FROM public.torneos t
        WHERE t.id = torneo_id
          AND t.activo = TRUE
          AND t.edicion_abierta = TRUE
      )
      AND EXISTS (
        SELECT 1
        FROM public.categorias_torneo c
        WHERE c.id = categoria_id
          AND c.torneo_id = torneo_id
      )
    )
  );

DROP POLICY IF EXISTS "Editar equipo propio o admin" ON public.equipos;
CREATE POLICY "Editar equipo propio o admin" ON public.equipos
  FOR UPDATE TO authenticated
  USING (
    public.es_admin()
    OR (
      entrenador_id = auth.uid()
      AND EXISTS (
        SELECT 1
        FROM public.perfiles_usuario p
        WHERE p.id = auth.uid()
          AND p.rol = 'ENTRENADOR'
          AND p.estado = 'ACTIVO'
      )
    )
  )
  WITH CHECK (
    public.es_admin()
    OR (
      entrenador_id = auth.uid()
      AND EXISTS (
        SELECT 1
        FROM public.perfiles_usuario p
        WHERE p.id = auth.uid()
          AND p.rol = 'ENTRENADOR'
          AND p.estado = 'ACTIVO'
      )
    )
  );
