-- ============================================================================
-- MIGRACIÓN 0001: ESQUEMA INICIAL A.V.E.CH. (PRODUCCIÓN)
-- ============================================================================

-- 1. EXTENSIONES Y TIPOS ENUMERADOS
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TYPE rol_sistema_t AS ENUM ('ADMIN', 'ENTRENADOR');
CREATE TYPE estado_usuario_t AS ENUM ('ACTIVO', 'SUSPENDIDO');
CREATE TYPE rama_torneo_t AS ENUM ('VARONIL', 'FEMENIL', 'MIXTO');
CREATE TYPE estado_equipo_t AS ENUM ('PENDIENTE_APROBACION', 'APROBADO', 'RECHAZADO');
CREATE TYPE rol_cedula_t AS ENUM (
  'CAPITAN',
  'LIBERO',
  'JUGADOR',
  'COACH',
  'ASISTENTE',
  'DELEGADO',
  'REPRESENTANTE',
  'MEDICO',
  'AUX_MEDICO'
);

-- 2. TABLA DE PERFILES DE USUARIO (VINCULADA A SUPABASE AUTH)
CREATE TABLE public.perfiles_usuario (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  nombre_completo TEXT NOT NULL,
  correo TEXT NOT NULL UNIQUE,
  telefono TEXT,
  rol rol_sistema_t NOT NULL DEFAULT 'ENTRENADOR',
  estado estado_usuario_t NOT NULL DEFAULT 'ACTIVO',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Función auxiliar para verificar si el usuario actual es ADMIN
CREATE OR REPLACE FUNCTION public.es_admin()
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
STABLE
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.perfiles_usuario
    WHERE id = auth.uid() AND rol = 'ADMIN' AND estado = 'ACTIVO'
  );
$$;

-- 3. CATÁLOGOS BASE (LIGAS, CLUBES, TORNEOS Y CATEGORÍAS)
CREATE TABLE public.ligas (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nombre TEXT NOT NULL UNIQUE,
  municipio TEXT,
  presidente_nombre TEXT,
  activa BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE public.clubes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nombre TEXT NOT NULL,
  liga_id UUID REFERENCES public.ligas(id) ON DELETE SET NULL,
  ciudad TEXT,
  activo BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (nombre, liga_id)
);

CREATE TABLE public.torneos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nombre TEXT NOT NULL,
  sede TEXT,
  fecha_inicio DATE NOT NULL,
  fecha_fin DATE,
  edicion_abierta BOOLEAN NOT NULL DEFAULT TRUE, -- Interruptor Admin (Abierto/Cerrado)
  activo BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE public.categorias_torneo (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  torneo_id UUID NOT NULL REFERENCES public.torneos(id) ON DELETE CASCADE,
  nombre TEXT NOT NULL, -- Ej: Infantil Mayor, Juvenil Menor, Libre
  rama rama_torneo_t NOT NULL,
  anio_nacimiento_min INT,
  anio_nacimiento_max INT,
  permite_doble_participacion BOOLEAN NOT NULL DEFAULT FALSE, -- TRUE solo si es Libre autorizada
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (torneo_id, nombre, rama)
);

-- 4. PADRÓN MAESTRO DE ATLETAS Y CUERPO TÉCNICO (LLAVE ÚNICA: CURP)
CREATE TABLE public.personas (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  curp VARCHAR(18) NOT NULL UNIQUE CHECK (
    curp ~ '^[A-Z]{4}[0-9]{6}[HM][A-Z]{5}[0-9A-Z]{2}$'
  ),
  nombres TEXT NOT NULL,
  apellido_paterno TEXT NOT NULL,
  apellido_materno TEXT,
  fecha_nacimiento DATE NOT NULL,
  folio_sired TEXT UNIQUE, -- NULL = aparece en Bandeja de Pendientes SIRED del Admin
  liga_origen_id UUID REFERENCES public.ligas(id) ON DELETE SET NULL,
  liga_origen_texto TEXT, -- Respaldo de texto migrado del Excel
  lugar_residencia TEXT,
  foto_path TEXT, -- Ruta relativa en bucket 'fotos-atletas' (NULL si no tiene)
  creado_por UUID REFERENCES public.perfiles_usuario(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_personas_curp ON public.personas(curp);
CREATE INDEX idx_personas_sin_sired ON public.personas(id) WHERE folio_sired IS NULL;

-- 5. EQUIPOS INSCRITOS POR TORNEO Y CATEGORÍA
CREATE TABLE public.equipos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nombre TEXT NOT NULL,
  torneo_id UUID NOT NULL REFERENCES public.torneos(id) ON DELETE CASCADE,
  categoria_id UUID NOT NULL REFERENCES public.categorias_torneo(id) ON DELETE RESTRICT,
  liga_id UUID REFERENCES public.ligas(id) ON DELETE SET NULL,
  club_id UUID REFERENCES public.clubes(id) ON DELETE SET NULL,
  entrenador_id UUID NOT NULL REFERENCES public.perfiles_usuario(id) ON DELETE RESTRICT,
  uniforme_playera_1 TEXT,
  uniforme_playera_2 TEXT,
  uniforme_short TEXT,
  estado estado_equipo_t NOT NULL DEFAULT 'PENDIENTE_APROBACION',
  motivo_rechazo TEXT,
  aprobado_por UUID REFERENCES public.perfiles_usuario(id) ON DELETE SET NULL,
  aprobado_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (torneo_id, categoria_id, nombre)
);

CREATE INDEX idx_equipos_entrenador ON public.equipos(entrenador_id);
CREATE INDEX idx_equipos_estado ON public.equipos(estado);

-- 6. INTEGRANTES DE CÉDULA (JUGADORES Y OFICIALES POR EQUIPO)
CREATE TABLE public.cedula_integrantes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  equipo_id UUID NOT NULL REFERENCES public.equipos(id) ON DELETE CASCADE,
  persona_id UUID NOT NULL REFERENCES public.personas(id) ON DELETE RESTRICT,
  rol_en_equipo rol_cedula_t NOT NULL DEFAULT 'JUGADOR',
  numero_playera SMALLINT CHECK (numero_playera BETWEEN 1 AND 99),
  orden_lista SMALLINT NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (equipo_id, persona_id),
  UNIQUE (equipo_id, numero_playera)
);

-- ============================================================================
-- 7. TRIGGERS DE REGLAS DE NEGOCIO E INTEGRIDAD EN BASE DE DATOS
-- ============================================================================

-- A) Validar cupo máximo (14 jugadores), duplicidad en torneo y cierre de torneo
CREATE OR REPLACE FUNCTION public.validar_cedula_integrante()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_torneo_id UUID;
  v_edicion_abierta BOOLEAN;
  v_estado_equipo estado_equipo_t;
  v_permite_doble BOOLEAN;
  v_conteo_jugadores INT;
  v_ya_inscrito BOOLEAN;
BEGIN
  SELECT e.torneo_id, t.edicion_abierta, e.estado, c.permite_doble_participacion
  INTO v_torneo_id, v_edicion_abierta, v_estado_equipo, v_permite_doble
  FROM public.equipos e
  JOIN public.torneos t ON t.id = e.torneo_id
  JOIN public.categorias_torneo c ON c.id = e.categoria_id
  WHERE e.id = COALESCE(NEW.equipo_id, OLD.equipo_id);

  -- Si no es ADMIN, exigir que el equipo esté APROBADO y el torneo ABIERTO
  IF NOT public.es_admin() THEN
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

  -- Validar máximo 14 atletas en cancha por equipo
  IF NEW.rol_en_equipo IN ('CAPITAN', 'LIBERO', 'JUGADOR') THEN
    IF NEW.numero_playera IS NULL THEN
      RAISE EXCEPTION 'Todo jugador debe tener un número de playera asignado.';
    END IF;

    SELECT COUNT(*) INTO v_conteo_jugadores
    FROM public.cedula_integrantes
    WHERE equipo_id = NEW.equipo_id
      AND rol_en_equipo IN ('CAPITAN', 'LIBERO', 'JUGADOR')
      AND id <> COALESCE(NEW.id, '00000000-0000-0000-0000-000000000000'::UUID);

    IF v_conteo_jugadores >= 14 THEN
      RAISE EXCEPTION 'Un equipo no puede registrar más de 14 jugadores en cédula.';
    END IF;

    -- Validar que el atleta no juegue en otro equipo del mismo torneo (salvo categoría Libre autorizada)
    IF NOT v_permite_doble THEN
      SELECT EXISTS (
        SELECT 1
        FROM public.cedula_integrantes ci
        JOIN public.equipos eq ON eq.id = ci.equipo_id
        JOIN public.categorias_torneo cat ON cat.id = eq.categoria_id
        WHERE ci.persona_id = NEW.persona_id
          AND eq.torneo_id = v_torneo_id
          AND eq.id <> NEW.equipo_id
          AND ci.rol_en_equipo IN ('CAPITAN', 'LIBERO', 'JUGADOR')
          AND cat.permite_doble_participacion = FALSE
      ) INTO v_ya_inscrito;

      IF v_ya_inscrito THEN
        RAISE EXCEPTION 'El jugador ya está registrado en otro equipo dentro de este mismo torneo.';
      END IF;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_validar_cedula_integrante
BEFORE INSERT OR UPDATE OR DELETE ON public.cedula_integrantes
FOR EACH ROW EXECUTE FUNCTION public.validar_cedula_integrante();

-- B) Proteger datos oficiales en `personas`: Entrenadores solo pueden actualizar `foto_path`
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
       OR COALESCE(NEW.lugar_residencia, '') <> COALESCE(OLD.lugar_residencia, '') THEN
      RAISE EXCEPTION 'Solo el Administrador puede modificar datos oficiales del padrón. Los entrenadores solo pueden actualizar la fotografía.';
    END IF;
  END IF;
  NEW.updated_at := NOW();
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_proteger_datos_oficiales_persona
BEFORE UPDATE ON public.personas
FOR EACH ROW EXECUTE FUNCTION public.proteger_datos_oficiales_persona();

-- C) Crear perfil automáticamente al registrarse un usuario en Supabase Auth
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  INSERT INTO public.perfiles_usuario (id, nombre_completo, correo, telefono, rol)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'nombre_completo', 'Usuario Nuevo'),
    NEW.email,
    NEW.raw_user_meta_data->>'telefono',
    'ENTRENADOR'
  );
  RETURN NEW;
END;
$$;

CREATE TRIGGER on_auth_user_created
AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ============================================================================
-- 8. ROW LEVEL SECURITY (RLS)
-- ============================================================================

ALTER TABLE public.perfiles_usuario ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ligas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.clubes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.torneos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categorias_torneo ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.personas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.equipos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cedula_integrantes ENABLE ROW LEVEL SECURITY;

-- Perfiles
CREATE POLICY "Lectura perfil propio o admin" ON public.perfiles_usuario
  FOR SELECT USING (id = auth.uid() OR public.es_admin());
CREATE POLICY "Admin gestiona perfiles" ON public.perfiles_usuario
  FOR ALL USING (public.es_admin());

-- Catálogos (Ligas, Clubes, Torneos, Categorías): Lectura autenticada, escritura solo Admin
CREATE POLICY "Lectura catalogos autenticados" ON public.ligas
  FOR SELECT TO authenticated USING (TRUE);
CREATE POLICY "Admin gestiona ligas" ON public.ligas
  FOR ALL USING (public.es_admin());

CREATE POLICY "Lectura clubes autenticados" ON public.clubes
  FOR SELECT TO authenticated USING (TRUE);
CREATE POLICY "Admin gestiona clubes" ON public.clubes
  FOR ALL USING (public.es_admin());

CREATE POLICY "Lectura torneos autenticados" ON public.torneos
  FOR SELECT TO authenticated USING (TRUE);
CREATE POLICY "Admin gestiona torneos" ON public.torneos
  FOR ALL USING (public.es_admin());

CREATE POLICY "Lectura categorias autenticados" ON public.categorias_torneo
  FOR SELECT TO authenticated USING (TRUE);
CREATE POLICY "Admin gestiona categorias" ON public.categorias_torneo
  FOR ALL USING (public.es_admin());

-- Personas (Padrón): Lectura e inserción autenticada; update protegido por trigger
CREATE POLICY "Lectura padron autenticados" ON public.personas
  FOR SELECT TO authenticated USING (TRUE);
CREATE POLICY "Insertar nueva persona autenticados" ON public.personas
  FOR INSERT TO authenticated WITH CHECK (TRUE);
CREATE POLICY "Actualizar foto o admin en personas" ON public.personas
  FOR UPDATE TO authenticated USING (TRUE);
CREATE POLICY "Admin elimina personas" ON public.personas
  FOR DELETE USING (public.es_admin());

-- Equipos: Entrenador ve/solicita los suyos; Admin controla todo
CREATE POLICY "Ver equipos propios o admin" ON public.equipos
  FOR SELECT USING (entrenador_id = auth.uid() OR public.es_admin());
CREATE POLICY "Entrenador solicita equipo nuevo" ON public.equipos
  FOR INSERT WITH CHECK (
    (entrenador_id = auth.uid() AND estado = 'PENDIENTE_APROBACION')
    OR public.es_admin()
  );
CREATE POLICY "Editar equipo propio o admin" ON public.equipos
  FOR UPDATE USING (entrenador_id = auth.uid() OR public.es_admin());
CREATE POLICY "Admin elimina equipos" ON public.equipos
  FOR DELETE USING (public.es_admin());

-- Cédula Integrantes: Acceso vinculado al dueño del equipo o Admin
CREATE POLICY "Ver cedula de equipo propio o admin" ON public.cedula_integrantes
  FOR SELECT USING (
    public.es_admin() OR EXISTS (
      SELECT 1 FROM public.equipos e WHERE e.id = equipo_id AND e.entrenador_id = auth.uid()
    )
  );
CREATE POLICY "Gestionar cedula de equipo propio o admin" ON public.cedula_integrantes
  FOR ALL USING (
    public.es_admin() OR EXISTS (
      SELECT 1 FROM public.equipos e WHERE e.id = equipo_id AND e.entrenador_id = auth.uid()
    )
  );

-- ============================================================================
-- 9. STORAGE BUCKET PARA FOTOGRAFÍAS DE ATLETAS
-- ============================================================================
INSERT INTO storage.buckets (id, name, public)
VALUES ('fotos-atletas', 'fotos-atletas', TRUE)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "Lectura publica fotos atletas" ON storage.objects
  FOR SELECT USING (bucket_id = 'fotos-atletas');

CREATE POLICY "Usuarios autenticados suben fotos" ON storage.objects
  FOR INSERT TO authenticated WITH CHECK (bucket_id = 'fotos-atletas');

CREATE POLICY "Usuarios autenticados actualizan fotos" ON storage.objects
  FOR UPDATE TO authenticated USING (bucket_id = 'fotos-atletas');