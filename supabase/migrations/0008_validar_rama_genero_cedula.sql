-- ============================================================================
-- MIGRACIÓN 0008: VALIDACIÓN DE RAMA VS GÉNERO CURP EN `cedula_integrantes`
-- ============================================================================
-- Refuerza el trigger `validar_cedula_integrante()` (BEFORE INSERT OR UPDATE OR
-- DELETE ON public.cedula_integrantes) manteniendo todas las reglas vigentes de
-- la migración 0007 y agregando la validación de coherencia entre la rama de la
-- categoría (`public.categorias_torneo.rama`) y el género en la posición 11 de
-- la CURP (`public.personas.curp`) exclusivamente para roles de jugador
-- (`CAPITAN`, `LIBERO`, `JUGADOR`):
--   - VARONIL: solo permite género 'H'.
--   - FEMENIL: solo permite género 'M'.
--   - MIXTO: permite 'H' y 'M'.
--   - Cuerpo Técnico / Oficiales (`COACH`, `ASISTENTE`, `DELEGADO`,
--     `REPRESENTANTE`, `MEDICO`, `AUX_MEDICO`): sin restricción de género.

CREATE OR REPLACE FUNCTION public.validar_cedula_integrante()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_torneo_id UUID;
  v_edicion_abierta BOOLEAN;
  v_estado_equipo estado_equipo_t;
  v_entrenador_id UUID;
  v_equipo_liga_id UUID;
  v_rama_categoria rama_torneo_t;
  v_permite_doble BOOLEAN;
  v_cupo_max_cat SMALLINT;
  v_cupo_max INT;
  v_max_refuerzos SMALLINT;
  v_persona_curp VARCHAR(18);
  v_persona_liga_id UUID;
  v_genero_curp TEXT;
  v_conteo_jugadores INT;
  v_conteo_refuerzos INT;
  v_ya_inscrito BOOLEAN;
  v_es_admin BOOLEAN;
BEGIN
  v_es_admin := public.es_admin();

  SELECT
    e.torneo_id,
    t.edicion_abierta,
    e.estado,
    e.entrenador_id,
    e.liga_id,
    c.rama,
    c.permite_doble_participacion,
    c.cupo_max_jugadores,
    c.max_refuerzos
  INTO
    v_torneo_id,
    v_edicion_abierta,
    v_estado_equipo,
    v_entrenador_id,
    v_equipo_liga_id,
    v_rama_categoria,
    v_permite_doble,
    v_cupo_max_cat,
    v_max_refuerzos
  FROM public.equipos e
  JOIN public.torneos t ON t.id = e.torneo_id
  JOIN public.categorias_torneo c ON c.id = e.categoria_id
  WHERE e.id = COALESCE(NEW.equipo_id, OLD.equipo_id);

  IF v_torneo_id IS NULL THEN
    RAISE EXCEPTION 'El equipo indicado no existe o no cuenta con torneo/categoría válidos.';
  END IF;

  -- Si no es ADMIN, exigir entrenador activo dueño del equipo, equipo APROBADO y torneo ABIERTO
  IF NOT v_es_admin THEN
    IF NOT EXISTS (
      SELECT 1
      FROM public.perfiles_usuario p
      WHERE p.id = auth.uid()
        AND p.rol = 'ENTRENADOR'
        AND p.estado = 'ACTIVO'
    ) THEN
      RAISE EXCEPTION 'Solo un entrenador activo puede gestionar la cédula de su equipo.';
    END IF;

    IF v_entrenador_id <> auth.uid() THEN
      RAISE EXCEPTION 'No tienes permiso para modificar la cédula de un equipo que no te pertenece.';
    END IF;

    IF v_estado_equipo <> 'APROBADO' THEN
      RAISE EXCEPTION 'El equipo aún no ha sido aprobado por el Administrador.';
    END IF;

    IF NOT v_edicion_abierta THEN
      RAISE EXCEPTION 'La edición de cédulas para este torneo ha sido cerrada.';
    END IF;
  END IF;

  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;

  -- Reglas diferenciadas: Jugadores de cancha vs Cuerpo Técnico / Oficiales
  IF NEW.rol_en_equipo IN ('CAPITAN', 'LIBERO', 'JUGADOR') THEN
    -- Consultar CURP y liga de origen de la persona
    SELECT p.curp, p.liga_origen_id
    INTO v_persona_curp, v_persona_liga_id
    FROM public.personas p
    WHERE p.id = NEW.persona_id;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'La persona seleccionada no existe en el padrón oficial.';
    END IF;

    -- Validar coherencia entre la rama de la categoría y el género en posición 11 de la CURP
    v_genero_curp := UPPER(SUBSTRING(TRIM(COALESCE(v_persona_curp, '')) FROM 11 FOR 1));

    IF v_rama_categoria = 'VARONIL' THEN
      IF v_genero_curp = 'M' THEN
        RAISE EXCEPTION 'No se puede inscribir una jugadora en una categoría Varonil.';
      ELSIF v_genero_curp IS DISTINCT FROM 'H' THEN
        RAISE EXCEPTION 'No se pudo validar el género en la CURP del jugador para la categoría Varonil.';
      END IF;
    ELSIF v_rama_categoria = 'FEMENIL' THEN
      IF v_genero_curp = 'H' THEN
        RAISE EXCEPTION 'No se puede inscribir un jugador en una categoría Femenil.';
      ELSIF v_genero_curp IS DISTINCT FROM 'M' THEN
        RAISE EXCEPTION 'No se pudo validar el género en la CURP de la jugadora para la categoría Femenil.';
      END IF;
    ELSIF v_rama_categoria = 'MIXTO' THEN
      IF v_genero_curp NOT IN ('H', 'M') THEN
        RAISE EXCEPTION 'No se pudo validar el género en la CURP del jugador para la categoría Mixto.';
      END IF;
    END IF;

    IF NEW.numero_playera IS NULL THEN
      RAISE EXCEPTION 'Todo jugador debe tener un número de playera asignado.';
    END IF;

    IF NEW.numero_playera < 1 OR NEW.numero_playera > 99 THEN
      RAISE EXCEPTION 'El número de playera debe estar entre 1 y 99.';
    END IF;

    -- Cupo máximo respetando configuración de categoría y tope oficial de 14 jugadores
    v_cupo_max := LEAST(COALESCE(v_cupo_max_cat, 14), 14);

    SELECT COUNT(*)
    INTO v_conteo_jugadores
    FROM public.cedula_integrantes
    WHERE equipo_id = NEW.equipo_id
      AND rol_en_equipo IN ('CAPITAN', 'LIBERO', 'JUGADOR')
      AND id <> COALESCE(NEW.id, '00000000-0000-0000-0000-000000000000'::UUID);

    IF v_conteo_jugadores >= v_cupo_max THEN
      RAISE EXCEPTION 'Un equipo no puede registrar más de % jugadores en esta categoría.', v_cupo_max;
    END IF;

    -- Validar que el atleta no juegue en otro equipo del mismo torneo (salvo categoría con doble participación)
    IF NOT COALESCE(v_permite_doble, FALSE) THEN
      SELECT EXISTS (
        SELECT 1
        FROM public.cedula_integrantes ci
        JOIN public.equipos eq ON eq.id = ci.equipo_id
        JOIN public.categorias_torneo cat ON cat.id = eq.categoria_id
        WHERE ci.persona_id = NEW.persona_id
          AND eq.torneo_id = v_torneo_id
          AND eq.id <> NEW.equipo_id
          AND eq.estado <> 'RECHAZADO'
          AND ci.rol_en_equipo IN ('CAPITAN', 'LIBERO', 'JUGADOR')
          AND cat.permite_doble_participacion = FALSE
      ) INTO v_ya_inscrito;

      IF v_ya_inscrito THEN
        RAISE EXCEPTION 'El jugador ya está registrado en otro equipo dentro de este mismo torneo.';
      END IF;
    END IF;

    -- Validar límite de refuerzos (jugadores de otra liga de origen cuando ambos tienen liga asignada)
    IF v_equipo_liga_id IS NOT NULL
       AND v_persona_liga_id IS NOT NULL
       AND v_persona_liga_id <> v_equipo_liga_id THEN
      SELECT COUNT(*)
      INTO v_conteo_refuerzos
      FROM public.cedula_integrantes ci
      JOIN public.personas p ON p.id = ci.persona_id
      WHERE ci.equipo_id = NEW.equipo_id
        AND ci.rol_en_equipo IN ('CAPITAN', 'LIBERO', 'JUGADOR')
        AND ci.id <> COALESCE(NEW.id, '00000000-0000-0000-0000-000000000000'::UUID)
        AND p.liga_origen_id IS NOT NULL
        AND p.liga_origen_id <> v_equipo_liga_id;

      IF v_conteo_refuerzos >= COALESCE(v_max_refuerzos, 0) THEN
        IF COALESCE(v_max_refuerzos, 0) = 0 THEN
          RAISE EXCEPTION 'Esta categoría no permite refuerzos de otra liga (el jugador pertenece a otra liga de origen).';
        ELSE
          RAISE EXCEPTION 'Se alcanzó el límite máximo de % refuerzo(s) de otra liga permitidos para esta categoría.', v_max_refuerzos;
        END IF;
      END IF;
    END IF;
  ELSE
    -- Cuerpo Técnico / Oficiales nunca ocupan número de playera ni tienen restricción de género
    NEW.numero_playera := NULL;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_validar_cedula_integrante ON public.cedula_integrantes;
CREATE TRIGGER trg_validar_cedula_integrante
BEFORE INSERT OR UPDATE OR DELETE ON public.cedula_integrantes
FOR EACH ROW EXECUTE FUNCTION public.validar_cedula_integrante();
