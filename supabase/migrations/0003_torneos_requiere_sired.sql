-- ============================================================================
-- MIGRACIÓN 0003: REGLA DE OBLIGATORIEDAD SIRED POR TORNEO
-- ============================================================================
-- Agrega la columna booleana `requiere_sired` en `public.torneos` (default TRUE)
-- para distinguir torneos federados (folio SIRED obligatorio para cédula)
-- de torneos promocionales/abiertos (permiten generar cédula sin folio SIRED).

ALTER TABLE public.torneos
  ADD COLUMN IF NOT EXISTS requiere_sired BOOLEAN NOT NULL DEFAULT TRUE;

COMMENT ON COLUMN public.torneos.requiere_sired IS
  'TRUE = Torneo federado (folio SIRED obligatorio en cédula); FALSE = Torneo promocional/abierto (permite cédula sin folio SIRED).';
