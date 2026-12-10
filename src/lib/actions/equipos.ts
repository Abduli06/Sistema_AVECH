"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUserProfile } from "@/lib/supabase/auth";
import type { RamaTorneo } from "@/lib/actions/torneos";

export type EstadoEquipo = "PENDIENTE_APROBACION" | "APROBADO" | "RECHAZADO";

export interface EquipoTorneoResumen {
  id: string;
  nombre: string;
  sede: string | null;
  fecha_inicio: string;
  edicion_abierta: boolean;
  requiere_sired: boolean;
  activo: boolean;
}

export interface EquipoCategoriaResumen {
  id: string;
  nombre: string;
  rama: RamaTorneo;
}

export interface EquipoLigaResumen {
  id: string;
  nombre: string;
}

export interface EquipoClubResumen {
  id: string;
  nombre: string;
  liga_id: string | null;
}

export interface EquipoEntrenadorResumen {
  id: string;
  nombre_completo: string;
  correo: string;
  telefono: string | null;
}

export interface EquipoEntrenadorView {
  id: string;
  nombre: string;
  torneo_id: string;
  categoria_id: string;
  liga_id: string | null;
  club_id: string | null;
  entrenador_id: string;
  uniforme_playera_1: string | null;
  uniforme_playera_2: string | null;
  uniforme_short: string | null;
  estado: EstadoEquipo;
  motivo_rechazo: string | null;
  aprobado_por: string | null;
  aprobado_at: string | null;
  created_at: string;
  updated_at: string;
  torneo: EquipoTorneoResumen | null;
  categoria: EquipoCategoriaResumen | null;
  liga: EquipoLigaResumen | null;
  club: EquipoClubResumen | null;
}

export interface EquipoAdminView extends EquipoEntrenadorView {
  entrenador: EquipoEntrenadorResumen | null;
  aprobador: { id: string; nombre_completo: string } | null;
}

export interface EquipoActionResult<T = undefined> {
  ok: boolean;
  data?: T;
  error?: string;
}

const optionalUuidSchema = z
  .string()
  .trim()
  .optional()
  .nullable()
  .transform((val) => (val && val.length > 0 ? val : null))
  .refine(
    (val) =>
      val === null ||
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        val
      ),
    "Identificador seleccionado inválido."
  );

const optionalUniformeSchema = z
  .string()
  .trim()
  .max(60, "El color de uniforme no puede exceder 60 caracteres.")
  .optional()
  .nullable()
  .transform((val) => (val && val.length > 0 ? val : null));

const solicitarEquipoSchema = z.object({
  nombre: z
    .string()
    .trim()
    .min(2, "El nombre del equipo debe tener al menos 2 caracteres.")
    .max(120, "El nombre del equipo no puede exceder 120 caracteres."),
  torneo_id: z.string().uuid("Selecciona un torneo válido."),
  categoria_id: z.string().uuid("Selecciona una categoría válida."),
  liga_id: optionalUuidSchema,
  club_id: optionalUuidSchema,
  uniforme_playera_1: optionalUniformeSchema,
  uniforme_playera_2: optionalUniformeSchema,
  uniforme_short: optionalUniformeSchema,
});

const actualizarEstadoEquipoSchema = z.object({
  id: z.string().uuid("Identificador de equipo inválido."),
  estado: z.enum(["PENDIENTE_APROBACION", "APROBADO", "RECHAZADO"], {
    error: "Estado de equipo inválido.",
  }),
  motivo_rechazo: z
    .string()
    .trim()
    .max(300, "El motivo de rechazo no puede exceder 300 caracteres.")
    .optional()
    .nullable()
    .transform((val) => (val && val.length > 0 ? val : null)),
});

function pickRelation<T>(value: T | T[] | null | undefined): T | null {
  if (!value) return null;
  return Array.isArray(value) ? (value[0] ?? null) : value;
}

function traducirErrorEquipo(error: {
  code?: string;
  message?: string;
  details?: string;
}): string {
  const code = error.code ?? "";
  const msg = `${error.message ?? ""} ${error.details ?? ""}`.toLowerCase();

  if (code === "23505" && msg.includes("equipos")) {
    return "Ya existe un equipo registrado con ese mismo nombre en esta categoría y torneo.";
  }
  if (code === "23503") {
    return "Alguno de los catálogos seleccionados (torneo, categoría, liga o club) ya no es válido.";
  }
  if (code === "42501") {
    return "No tienes permisos para realizar esta acción según las políticas de seguridad.";
  }
  if (error.message && error.message.trim().length > 0) {
    return error.message;
  }

  return "Ocurrió un error al guardar la información del equipo.";
}

/**
 * Permite a un ENTRENADOR activo solicitar el registro de un nuevo equipo.
 * Siempre fuerza `entrenador_id = auth.uid()` y `estado = 'PENDIENTE_APROBACION'` en servidor.
 */
export async function solicitarEquipoAction(
  input: z.input<typeof solicitarEquipoSchema>
): Promise<EquipoActionResult<EquipoEntrenadorView>> {
  const { user, perfil } = await getCurrentUserProfile();
  if (
    !user ||
    !perfil ||
    perfil.estado !== "ACTIVO" ||
    perfil.rol !== "ENTRENADOR"
  ) {
    return {
      ok: false,
      error:
        "Acceso denegado. Solo un Entrenador activo puede solicitar equipos.",
    };
  }

  const parsed = solicitarEquipoSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error:
        parsed.error.issues[0]?.message ??
        "Revisa los datos de la solicitud del equipo.",
    };
  }

  const supabase = await createClient();

  // 1. Validar torneo activo y con edición abierta
  const { data: torneo, error: torneoError } = await supabase
    .from("torneos")
    .select(
      "id, nombre, sede, fecha_inicio, edicion_abierta, requiere_sired, activo"
    )
    .eq("id", parsed.data.torneo_id)
    .maybeSingle<EquipoTorneoResumen>();

  if (torneoError || !torneo) {
    return {
      ok: false,
      error: "El torneo seleccionado no existe o no está disponible.",
    };
  }

  if (!torneo.activo || !torneo.edicion_abierta) {
    return {
      ok: false,
      error:
        "Este torneo está cerrado o inactivo y ya no acepta nuevas solicitudes de equipo.",
    };
  }

  // 2. Validar que la categoría pertenezca al torneo seleccionado
  const { data: categoria, error: categoriaError } = await supabase
    .from("categorias_torneo")
    .select("id, torneo_id, nombre, rama")
    .eq("id", parsed.data.categoria_id)
    .maybeSingle<EquipoCategoriaResumen & { torneo_id: string }>();

  if (categoriaError || !categoria || categoria.torneo_id !== torneo.id) {
    return {
      ok: false,
      error: "La categoría seleccionada no pertenece al torneo elegido.",
    };
  }

  // 3. Validar liga y club si fueron seleccionados
  let ligaIdFinal = parsed.data.liga_id;
  const clubIdFinal = parsed.data.club_id;

  if (ligaIdFinal) {
    const { data: liga } = await supabase
      .from("ligas")
      .select("id, activa")
      .eq("id", ligaIdFinal)
      .maybeSingle<{ id: string; activa: boolean }>();

    if (!liga || !liga.activa) {
      return {
        ok: false,
        error: "La liga seleccionada no está activa.",
      };
    }
  }

  if (clubIdFinal) {
    const { data: club } = await supabase
      .from("clubes")
      .select("id, liga_id, activo")
      .eq("id", clubIdFinal)
      .maybeSingle<{ id: string; liga_id: string | null; activo: boolean }>();

    if (!club || !club.activo) {
      return {
        ok: false,
        error: "El club seleccionado no está activo.",
      };
    }

    if (ligaIdFinal && club.liga_id && club.liga_id !== ligaIdFinal) {
      return {
        ok: false,
        error: "El club seleccionado no pertenece a la liga elegida.",
      };
    }

    if (!ligaIdFinal && club.liga_id) {
      ligaIdFinal = club.liga_id;
    }
  }

  // 4. Insertar solicitud forzando entrenador_id y estado en servidor
  const { data, error } = await supabase
    .from("equipos")
    .insert({
      nombre: parsed.data.nombre,
      torneo_id: torneo.id,
      categoria_id: categoria.id,
      liga_id: ligaIdFinal,
      club_id: clubIdFinal,
      entrenador_id: perfil.id,
      uniforme_playera_1: parsed.data.uniforme_playera_1,
      uniforme_playera_2: parsed.data.uniforme_playera_2,
      uniforme_short: parsed.data.uniforme_short,
      estado: "PENDIENTE_APROBACION",
      motivo_rechazo: null,
      aprobado_por: null,
      aprobado_at: null,
    })
    .select(
      `
      id,
      nombre,
      torneo_id,
      categoria_id,
      liga_id,
      club_id,
      entrenador_id,
      uniforme_playera_1,
      uniforme_playera_2,
      uniforme_short,
      estado,
      motivo_rechazo,
      aprobado_por,
      aprobado_at,
      created_at,
      updated_at,
      torneo:torneos ( id, nombre, sede, fecha_inicio, edicion_abierta, requiere_sired, activo ),
      categoria:categorias_torneo ( id, nombre, rama ),
      liga:ligas ( id, nombre ),
      club:clubes ( id, nombre, liga_id )
    `
    )
    .single();

  if (error || !data) {
    return {
      ok: false,
      error: traducirErrorEquipo(error ?? {}),
    };
  }

  const normalized: EquipoEntrenadorView = {
    id: data.id,
    nombre: data.nombre,
    torneo_id: data.torneo_id,
    categoria_id: data.categoria_id,
    liga_id: data.liga_id,
    club_id: data.club_id,
    entrenador_id: data.entrenador_id,
    uniforme_playera_1: data.uniforme_playera_1,
    uniforme_playera_2: data.uniforme_playera_2,
    uniforme_short: data.uniforme_short,
    estado: data.estado as EstadoEquipo,
    motivo_rechazo: data.motivo_rechazo,
    aprobado_por: data.aprobado_por,
    aprobado_at: data.aprobado_at,
    created_at: data.created_at,
    updated_at: data.updated_at,
    torneo: pickRelation(
      data.torneo as EquipoTorneoResumen | EquipoTorneoResumen[] | null
    ),
    categoria: pickRelation(
      data.categoria as EquipoCategoriaResumen | EquipoCategoriaResumen[] | null
    ),
    liga: pickRelation(
      data.liga as EquipoLigaResumen | EquipoLigaResumen[] | null
    ),
    club: pickRelation(
      data.club as EquipoClubResumen | EquipoClubResumen[] | null
    ),
  };

  revalidatePath("/entrenador");
  revalidatePath("/entrenador/equipos");
  revalidatePath("/admin");
  revalidatePath("/admin/equipos");

  return { ok: true, data: normalized };
}

export interface EstadoEquipoActualizado {
  id: string;
  estado: EstadoEquipo;
  motivo_rechazo: string | null;
  aprobado_por: string | null;
  aprobado_at: string | null;
  updated_at: string;
  aprobador: { id: string; nombre_completo: string } | null;
}

/**
 * Permite exclusivamente a un ADMIN activo aprobar, rechazar o revertir el estado de un equipo.
 */
export async function actualizarEstadoEquipoAction(
  input: z.input<typeof actualizarEstadoEquipoSchema>
): Promise<EquipoActionResult<EstadoEquipoActualizado>> {
  const { user, perfil } = await getCurrentUserProfile();
  if (
    !user ||
    !perfil ||
    perfil.estado !== "ACTIVO" ||
    perfil.rol !== "ADMIN"
  ) {
    return {
      ok: false,
      error:
        "Acceso denegado. Solo un Administrador activo puede aprobar o rechazar equipos.",
    };
  }

  const parsed = actualizarEstadoEquipoSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error:
        parsed.error.issues[0]?.message ??
        "Datos inválidos para actualizar el estado del equipo.",
    };
  }

  const supabase = await createClient();

  const updatePayload: {
    estado: EstadoEquipo;
    motivo_rechazo: string | null;
    aprobado_por: string | null;
    aprobado_at: string | null;
  } =
    parsed.data.estado === "APROBADO"
      ? {
          estado: "APROBADO",
          motivo_rechazo: null,
          aprobado_por: perfil.id,
          aprobado_at: new Date().toISOString(),
        }
      : parsed.data.estado === "RECHAZADO"
        ? {
            estado: "RECHAZADO",
            motivo_rechazo: parsed.data.motivo_rechazo,
            aprobado_por: null,
            aprobado_at: null,
          }
        : {
            estado: "PENDIENTE_APROBACION",
            motivo_rechazo: null,
            aprobado_por: null,
            aprobado_at: null,
          };

  const { data, error } = await supabase
    .from("equipos")
    .update(updatePayload)
    .eq("id", parsed.data.id)
    .select(
      "id, estado, motivo_rechazo, aprobado_por, aprobado_at, updated_at"
    )
    .single<{
      id: string;
      estado: EstadoEquipo;
      motivo_rechazo: string | null;
      aprobado_por: string | null;
      aprobado_at: string | null;
      updated_at: string;
    }>();

  if (error || !data) {
    return {
      ok: false,
      error: traducirErrorEquipo(error ?? {}),
    };
  }

  revalidatePath("/admin/equipos");
  revalidatePath("/admin");
  revalidatePath("/entrenador");
  revalidatePath("/entrenador/equipos");

  return {
    ok: true,
    data: {
      ...data,
      aprobador:
        data.estado === "APROBADO"
          ? { id: perfil.id, nombre_completo: perfil.nombre_completo }
          : null,
    },
  };
}
