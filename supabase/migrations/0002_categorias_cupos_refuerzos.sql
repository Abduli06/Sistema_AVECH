-- ============================================================================
-- MIGRACIÓN 0002: CUPOS DE JUGADORES Y REFUERZOS EN CATEGORÍAS DE TORNEO
-- ============================================================================
-- Agrega reglas configurables por categoría para cupo mínimo/máximo de jugadores
-- y máximo de refuerzos permitidos, manteniendo compatibilidad con 0001.

ALTER TABLE public.categorias_torneo
  ADD COLUMN IF NOT EXISTS cupo_min_jugadores SMALLINT NOT NULL DEFAULT 6,
  ADD COLUMN IF NOT EXISTS cupo_max_jugadores SMALLINT NOT NULL DEFAULT 14,
  ADD COLUMN IF NOT EXISTS max_refuerzos SMALLINT NOT NULL DEFAULT 0;

ALTER TABLE public.categorias_torneo
  DROP CONSTRAINT IF EXISTS chk_categorias_cupos_validos,
  DROP CONSTRAINT IF EXISTS chk_categorias_refuerzos_validos,
  DROP CONSTRAINT IF EXISTS chk_categorias_anios_validos;

ALTER TABLE public.categorias_torneo
  ADD CONSTRAINT chk_categorias_cupos_validos
    CHECK (cupo_min_jugadores >= 1 AND cupo_max_jugadores <= 20 AND cupo_min_jugadores <= cupo_max_jugadores),
  ADD CONSTRAINT chk_categorias_refuerzos_validos
    CHECK (max_refuerzos >= 0 AND max_refuerzos <= cupo_max_jugadores),
  ADD CONSTRAINT chk_categorias_anios_validos
    CHECK (
      anio_nacimiento_min IS NULL
      OR anio_nacimiento_max IS NULL
      OR anio_nacimiento_min <= anio_nacimiento_max
    );
