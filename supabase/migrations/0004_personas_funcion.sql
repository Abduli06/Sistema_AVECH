-- ============================================================================
-- MIGRACIÓN 0004: FUNCIÓN EN PADRÓN MAESTRO (public.personas)
-- ============================================================================
-- Agrega la columna `funcion` usando el ENUM oficial `rol_cedula_t` para
-- registrar el rol principal (JUGADOR, COACH, ASISTENTE, etc.) en el padrón
-- SIRED y refuerza el trigger de protección de datos oficiales ante entrenadores.

ALTER TABLE public.personas
  ADD COLUMN IF NOT EXISTS funcion rol_cedula_t NOT NULL DEFAULT 'JUGADOR';

CREATE INDEX IF NOT EXISTS idx_personas_funcion ON public.personas(funcion);

CREATE OR REPLACE FUNCTION public.proteger_datos_oficiales_persona()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF NOT public.es_admin() THEN
    IF NEW.curp <> OLD.curp
       OR NEW.nombres <> OLD.nombres
       OR NEW.apellido_paterno <> OLD.apellido_paterno
       OR COALESCE(NEW.apellido_materno, '') <> COALESCE(OLD.apellido_materno, '')
       OR NEW.fecha_nacimiento <> OLD.fecha_nacimiento
       OR COALESCE(NEW.folio_sired, '') <> COALESCE(OLD.folio_sired, '')
       OR COALESCE(NEW.lugar_residencia, '') <> COALESCE(OLD.lugar_residencia, '')
       OR NEW.funcion <> OLD.funcion
       OR COALESCE(NEW.liga_origen_id::TEXT, '') <> COALESCE(OLD.liga_origen_id::TEXT, '') THEN
      RAISE EXCEPTION 'Solo el Administrador puede modificar datos oficiales del padrón. Los entrenadores solo pueden actualizar la fotografía.';
    END IF;
  END IF;
  NEW.updated_at := NOW();
  RETURN NEW;
END;
$$;
