"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUserProfile } from "@/lib/supabase/auth";
import {
  esRolJugadorCedula,
  extraerGeneroDesdeCurp,
  ROLES_CEDULA,
  validarGeneroParaRamaCategoria,
  type RolCedula,
} from "@/lib/personas/curp";
import type { PersonaFicha } from "@/lib/actions/personas";
import type { RamaTorneo } from "@/lib/actions/torneos";
import type { EstadoEquipo } from "@/lib/actions/equipos";

export interface CedulaEquipoContext {
  id: string;
  nombre: string;
  estado: EstadoEquipo;
  torneo_id: string;
  categoria_id: string;
  liga_id: string | null;
  club_id: string | null;
  uniforme_playera_1: string | null;
  uniforme_playera_2: string | null;
  uniforme_short: string | null;
  torneo: {
    id: string;
    nombre: string;
    sede: string | null;
    fecha_inicio: string;
    fecha_fin: string | null;
    edicion_abierta: boolean;
    requiere_sired: boolean;
    activo: boolean;
  };
  categoria: {
    id: string;
    nombre: string;
    rama: RamaTorneo;
    anio_nacimiento_min: number | null;
    anio_nacimiento_max: number | null;
    cupo_min_jugadores: number;
    cupo_max_jugadores: number;
    max_refuerzos: number;
    permite_doble_participacion: boolean;
  };
  liga: { id: string; nombre: string } | null;
  club: { id: string; nombre: string } | null;
}

export interface IntegranteCedulaView {
  id: string;
  equipo_id: string;
  persona_id: string;
  rol_en_equipo: RolCedula;
  numero_playera: number | null;
  orden_lista: number;
  created_at: string;
  persona: PersonaFicha;
}

export interface CedulaActionResult<T = undefined> {
  ok: boolean;
  data?: T;
  error?: string;
}

const MAX_JUGADORES_OFICIAL = 14;

function esRolJugador(rol: RolCedula): boolean {
  return esRolJugadorCedula(rol);
}

function pickRelation<T>(value: T | T[] | null | undefined): T | null {
  if (!value) return null;
  return Array.isArray(value) ? (value[0] ?? null) : value;
}

const numeroPlayeraSchema = z
  .union([z.number(), z.string(), z.null(), z.undefined()])
  .transform((val) => {
    if (val === null || val === undefined || val === "") return null;
    const parsed =
      typeof val === "number" ? val : Number.parseInt(val.trim(), 10);
    return Number.isNaN(parsed) ? Number.NaN : parsed;
  })
  .refine(
    (val) => val === null || (Number.isInteger(val) && val >= 1 && val <= 99),
    "El número de playera debe ser un número entero entre 1 y 99."
  );

function validarRolYNumeroPlayera(
  data: { rol_en_equipo: RolCedula; numero_playera: number | null },
  ctx: z.RefinementCtx
) {
  if (esRolJugador(data.rol_en_equipo) && data.numero_playera === null) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["numero_playera"],
      message:
        "Todo jugador (Capitán, Líbero o Jugador) debe tener un número de playera entre 1 y 99.",
    });
  }
}

const agregarIntegranteCedulaSchema = z
  .object({
    equipo_id: z.string().uuid("Identificador de equipo inválido."),
    persona_id: z.string().uuid("Identificador de persona inválido."),
    rol_en_equipo: z.enum(ROLES_CEDULA, {
      message: "Selecciona un rol válido del catálogo oficial.",
    }),
    numero_playera: numeroPlayeraSchema,
  })
  .superRefine(validarRolYNumeroPlayera);

const actualizarIntegranteCedulaSchema = z
  .object({
    integrante_id: z.string().uuid("Identificador de integrante inválido."),
    equipo_id: z.string().uuid("Identificador de equipo inválido."),
    rol_en_equipo: z.enum(ROLES_CEDULA, {
      message: "Selecciona un rol válido del catálogo oficial.",
    }),
    numero_playera: numeroPlayeraSchema,
  })
  .superRefine(validarRolYNumeroPlayera);

const eliminarIntegranteCedulaSchema = z.object({
  integrante_id: z.string().uuid("Identificador de integrante inválido."),
  equipo_id: z.string().uuid("Identificador de equipo inválido."),
});

interface PersonaJoinRow {
  id: string;
  curp: string;
  nombres: string;
  apellido_paterno: string;
  apellido_materno: string | null;
  fecha_nacimiento: string;
  folio_sired: string | null;
  funcion: RolCedula | null;
  liga_origen_id: string | null;
  liga_origen_texto: string | null;
  lugar_residencia: string | null;
  foto_path: string | null;
  ligas: { nombre: string } | { nombre: string }[] | null;
}

interface IntegranteJoinRow {
  id: string;
  equipo_id: string;
  persona_id: string;
  rol_en_equipo: RolCedula;
  numero_playera: number | null;
  orden_lista: number;
  created_at: string;
  personas: PersonaJoinRow | PersonaJoinRow[] | null;
}

const INTEGRANTE_SELECT = `
  id,
  equipo_id,
  persona_id,
  rol_en_equipo,
  numero_playera,
  orden_lista,
  created_at,
  personas (
    id,
    curp,
    nombres,
    apellido_paterno,
    apellido_materno,
    fecha_nacimiento,
    folio_sired,
    funcion,
    liga_origen_id,
    liga_origen_texto,
    lugar_residencia,
    foto_path,
    ligas ( nombre )
  )
`;

function mapearIntegrante(
  row: IntegranteJoinRow,
  supabase: Awaited<ReturnType<typeof createClient>>
): IntegranteCedulaView | null {
  const persona = pickRelation(row.personas);
  if (!persona) return null;

  const ligaRel = pickRelation(persona.ligas);
  let fotoUrl: string | null = null;

  if (persona.foto_path) {
    if (
      persona.foto_path.startsWith("http://") ||
      persona.foto_path.startsWith("https://")
    ) {
      fotoUrl = persona.foto_path;
    } else {
      const { data } = supabase.storage
        .from("fotos-atletas")
        .getPublicUrl(persona.foto_path);
      fotoUrl = data.publicUrl || null;
    }
  }

  return {
    id: row.id,
    equipo_id: row.equipo_id,
    persona_id: row.persona_id,
    rol_en_equipo: row.rol_en_equipo,
    numero_playera: row.numero_playera,
    orden_lista: row.orden_lista,
    created_at: row.created_at,
    persona: {
      id: persona.id,
      curp: persona.curp,
      nombres: persona.nombres,
      apellido_paterno: persona.apellido_paterno,
      apellido_materno: persona.apellido_materno,
      fecha_nacimiento: persona.fecha_nacimiento,
      genero: extraerGeneroDesdeCurp(persona.curp),
      folio_sired: persona.folio_sired,
      funcion: persona.funcion ?? "JUGADOR",
      liga_origen_id: persona.liga_origen_id,
      liga_nombre: ligaRel?.nombre ?? null,
      liga_origen_texto: persona.liga_origen_texto,
      lugar_residencia: persona.lugar_residencia,
      foto_path: persona.foto_path,
      foto_url: fotoUrl,
    },
  };
}

function traducirErrorCedula(error: {
  code?: string;
  message?: string;
  details?: string;
}): string {
  const code = error.code ?? "";
  const rawMessage = error.message?.trim() ?? "";
  const msg = `${rawMessage} ${error.details ?? ""}`.toLowerCase();

  if (code === "23505" && msg.includes("persona_id")) {
    return "Esta persona ya forma parte de la cédula de este equipo.";
  }
  if (code === "23505" && msg.includes("numero_playera")) {
    return "Ese número de playera ya está asignado a otro jugador en este equipo.";
  }
  if (code === "23514" && msg.includes("numero_playera")) {
    return "El número de playera debe estar entre 1 y 99.";
  }
  if (code === "23503") {
    return "El equipo o la persona seleccionada ya no es válida en el sistema.";
  }
  if (code === "42501") {
    return "No tienes permiso para modificar esta cédula según las políticas de seguridad.";
  }
  if (msg.includes("no se puede inscribir una jugadora en una categoría varonil")) {
    return "No se puede inscribir una jugadora en una categoría Varonil.";
  }
  if (msg.includes("no se puede inscribir un jugador en una categoría femenil")) {
    return "No se puede inscribir un jugador en una categoría Femenil.";
  }
  if (
    msg.includes("edición de cédulas para este torneo ha sido cerrada") ||
    msg.includes("no ha sido aprobado") ||
    msg.includes("más de") ||
    msg.includes("ya está registrado en otro equipo") ||
    msg.includes("refuerzo") ||
    msg.includes("número de playera") ||
    msg.includes("entrenador activo") ||
    msg.includes("no te pertenece") ||
    msg.includes("género en la curp")
  ) {
    return rawMessage;
  }

  return (
    rawMessage ||
    "Ocurrió un error al actualizar la cédula del equipo. Intenta nuevamente."
  );
}

async function validarEntrenadorActivo(): Promise<
  { ok: true; userId: string } | { ok: false; error: string }
> {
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
        "Acceso denegado. Solo un Entrenador activo puede gestionar cédulas de sus equipos.",
    };
  }
  return { ok: true, userId: perfil.id };
}

interface EquipoEditableContext {
  id: string;
  entrenador_id: string;
  estado: EstadoEquipo;
  liga_id: string | null;
  torneo: {
    id: string;
    edicion_abierta: boolean;
  };
  categoria: {
    id: string;
    rama: RamaTorneo;
    cupo_min_jugadores: number;
    cupo_max_jugadores: number;
    max_refuerzos: number;
    permite_doble_participacion: boolean;
  };
}

async function validarEquipoEditable(
  supabase: Awaited<ReturnType<typeof createClient>>,
  equipoId: string,
  entrenadorId: string
): Promise<
  { ok: true; ctx: EquipoEditableContext } | { ok: false; error: string }
> {
  const { data, error } = await supabase
    .from("equipos")
    .select(
      `
      id,
      entrenador_id,
      estado,
      liga_id,
      torneo:torneos ( id, edicion_abierta ),
      categoria:categorias_torneo (
        id,
        rama,
        cupo_min_jugadores,
        cupo_max_jugadores,
        max_refuerzos,
        permite_doble_participacion
      )
    `
    )
    .eq("id", equipoId)
    .eq("entrenador_id", entrenadorId)
    .maybeSingle();

  if (error) {
    return { ok: false, error: traducirErrorCedula(error) };
  }

  if (!data) {
    return {
      ok: false,
      error: "El equipo no existe o no pertenece a tu cuenta de entrenador.",
    };
  }

  const torneo = pickRelation(
    data.torneo as
      | { id: string; edicion_abierta: boolean }
      | { id: string; edicion_abierta: boolean }[]
      | null
  );
  const categoria = pickRelation(
    data.categoria as
      | {
          id: string;
          rama: RamaTorneo;
          cupo_min_jugadores: number;
          cupo_max_jugadores: number;
          max_refuerzos: number;
          permite_doble_participacion: boolean;
        }
      | {
          id: string;
          rama: RamaTorneo;
          cupo_min_jugadores: number;
          cupo_max_jugadores: number;
          max_refuerzos: number;
          permite_doble_participacion: boolean;
        }[]
      | null
  );

  if (!torneo || !categoria) {
    return {
      ok: false,
      error: "El equipo no cuenta con torneo o categoría válidos.",
    };
  }

  if (data.estado !== "APROBADO") {
    return {
      ok: false,
      error:
        "El equipo aún no ha sido aprobado por el Administrador para armar su cédula.",
    };
  }

  if (!torneo.edicion_abierta) {
    return {
      ok: false,
      error:
        "La edición de cédulas para este torneo ha sido cerrada. El equipo está en modo solo lectura.",
    };
  }

  return {
    ok: true,
    ctx: {
      id: data.id,
      entrenador_id: data.entrenador_id,
      estado: data.estado as EstadoEquipo,
      liga_id: data.liga_id,
      torneo,
      categoria,
    },
  };
}

interface IntegranteActualMinimo {
  id: string;
  persona_id: string;
  rol_en_equipo: RolCedula;
  numero_playera: number | null;
  orden_lista: number;
  personas:
    | { curp: string; liga_origen_id: string | null }
    | { curp: string; liga_origen_id: string | null }[]
    | null;
}

/**
 * Incorpora una persona del padrón oficial a la cédula de un equipo aprobado
 * en un torneo con edición abierta.
 */
export async function agregarIntegranteCedulaAction(
  input: z.input<typeof agregarIntegranteCedulaSchema>
): Promise<CedulaActionResult<IntegranteCedulaView>> {
  const auth = await validarEntrenadorActivo();
  if (!auth.ok) return { ok: false, error: auth.error };

  const parsed = agregarIntegranteCedulaSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error:
        parsed.error.issues[0]?.message ??
        "Revisa el rol y número de playera antes de agregar al integrante.",
    };
  }

  const { equipo_id, persona_id, rol_en_equipo } = parsed.data;
  const numeroPlayeraFinal = esRolJugador(rol_en_equipo)
    ? parsed.data.numero_playera
    : null;

  const supabase = await createClient();
  const equipoCheck = await validarEquipoEditable(
    supabase,
    equipo_id,
    auth.userId
  );
  if (!equipoCheck.ok) {
    return { ok: false, error: equipoCheck.error };
  }

  const { ctx } = equipoCheck;

  // Verificar que la persona exista y consultar su CURP y liga de origen
  const { data: personaRow, error: personaError } = await supabase
    .from("personas")
    .select("id, curp, liga_origen_id")
    .eq("id", persona_id)
    .maybeSingle<{ id: string; curp: string; liga_origen_id: string | null }>();

  if (personaError) {
    return { ok: false, error: traducirErrorCedula(personaError) };
  }
  if (!personaRow) {
    return {
      ok: false,
      error: "La persona seleccionada ya no existe en el padrón oficial.",
    };
  }

  // Consultar integrantes actuales del equipo para pre-validaciones claras en español
  const { data: existentesRaw, error: existentesError } = await supabase
    .from("cedula_integrantes")
    .select(
      "id, persona_id, rol_en_equipo, numero_playera, orden_lista, personas(curp, liga_origen_id)"
    )
    .eq("equipo_id", equipo_id);

  if (existentesError) {
    return { ok: false, error: traducirErrorCedula(existentesError) };
  }

  const existentes = (existentesRaw ?? []) as unknown as IntegranteActualMinimo[];

  if (existentes.some((item) => item.persona_id === persona_id)) {
    return {
      ok: false,
      error: "Esta persona ya forma parte de la cédula de este equipo.",
    };
  }

  if (esRolJugador(rol_en_equipo)) {
    const validacionRama = validarGeneroParaRamaCategoria(
      personaRow.curp,
      ctx.categoria.rama
    );
    if (!validacionRama.valido) {
      return {
        ok: false,
        error:
          validacionRama.mensajeError ??
          "El género de la CURP no coincide con la rama de esta categoría.",
      };
    }

    const limiteJugadores = Math.min(
      ctx.categoria.cupo_max_jugadores ?? MAX_JUGADORES_OFICIAL,
      MAX_JUGADORES_OFICIAL
    );

    const jugadoresActuales = existentes.filter((item) =>
      esRolJugador(item.rol_en_equipo)
    );

    if (jugadoresActuales.length >= limiteJugadores) {
      return {
        ok: false,
        error: `El equipo ya alcanzó el cupo máximo de ${limiteJugadores} jugadores para esta categoría.`,
      };
    }

    if (
      numeroPlayeraFinal !== null &&
      existentes.some((item) => item.numero_playera === numeroPlayeraFinal)
    ) {
      return {
        ok: false,
        error: `El número de playera #${numeroPlayeraFinal} ya está ocupado en este equipo.`,
      };
    }

    // Validar límite de refuerzos si tanto el equipo como la persona tienen liga asignada y difieren
    if (
      ctx.liga_id &&
      personaRow.liga_origen_id &&
      personaRow.liga_origen_id !== ctx.liga_id
    ) {
      const refuerzosActuales = jugadoresActuales.filter((item) => {
        const personaRel = pickRelation(item.personas);
        return (
          personaRel?.liga_origen_id !== null &&
          personaRel?.liga_origen_id !== undefined &&
          personaRel.liga_origen_id !== ctx.liga_id
        );
      }).length;

      const maxRefuerzos = ctx.categoria.max_refuerzos ?? 0;
      if (refuerzosActuales >= maxRefuerzos) {
        return {
          ok: false,
          error:
            maxRefuerzos === 0
              ? "Esta categoría no permite refuerzos de otra liga (el jugador pertenece a otra liga de origen)."
              : `Se alcanzó el límite máximo de ${maxRefuerzos} refuerzo(s) de otra liga permitidos para esta categoría.`,
        };
      }
    }
  }

  const maxOrden = existentes.reduce(
    (max, item) => (item.orden_lista > max ? item.orden_lista : max),
    0
  );

  const { data: inserted, error: insertError } = await supabase
    .from("cedula_integrantes")
    .insert({
      equipo_id,
      persona_id,
      rol_en_equipo,
      numero_playera: numeroPlayeraFinal,
      orden_lista: Math.min(maxOrden + 1, 32000),
    })
    .select(INTEGRANTE_SELECT)
    .single();

  if (insertError || !inserted) {
    return { ok: false, error: traducirErrorCedula(insertError ?? {}) };
  }

  const mapped = mapearIntegrante(
    inserted as unknown as IntegranteJoinRow,
    supabase
  );
  if (!mapped) {
    return {
      ok: false,
      error: "Se agregó el integrante pero no se pudo leer su ficha completa.",
    };
  }

  revalidatePath(`/entrenador/equipos/${equipo_id}/cedula`);
  revalidatePath("/entrenador/equipos");

  return { ok: true, data: mapped };
}

/**
 * Actualiza el rol en equipo y/o número de playera de un integrante ya inscrito en la cédula.
 */
export async function actualizarIntegranteCedulaAction(
  input: z.input<typeof actualizarIntegranteCedulaSchema>
): Promise<CedulaActionResult<IntegranteCedulaView>> {
  const auth = await validarEntrenadorActivo();
  if (!auth.ok) return { ok: false, error: auth.error };

  const parsed = actualizarIntegranteCedulaSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error:
        parsed.error.issues[0]?.message ??
        "Revisa el rol y número de playera antes de guardar.",
    };
  }

  const { integrante_id, equipo_id, rol_en_equipo } = parsed.data;
  const numeroPlayeraFinal = esRolJugador(rol_en_equipo)
    ? parsed.data.numero_playera
    : null;

  const supabase = await createClient();
  const equipoCheck = await validarEquipoEditable(
    supabase,
    equipo_id,
    auth.userId
  );
  if (!equipoCheck.ok) {
    return { ok: false, error: equipoCheck.error };
  }

  const { ctx } = equipoCheck;

  const { data: existentesRaw, error: existentesError } = await supabase
    .from("cedula_integrantes")
    .select(
      "id, persona_id, rol_en_equipo, numero_playera, orden_lista, personas(curp, liga_origen_id)"
    )
    .eq("equipo_id", equipo_id);

  if (existentesError) {
    return { ok: false, error: traducirErrorCedula(existentesError) };
  }

  const existentes = (existentesRaw ?? []) as unknown as IntegranteActualMinimo[];
  const actual = existentes.find((item) => item.id === integrante_id);

  if (!actual) {
    return {
      ok: false,
      error: "El integrante seleccionado ya no forma parte de esta cédula.",
    };
  }

  const otros = existentes.filter((item) => item.id !== integrante_id);

  if (esRolJugador(rol_en_equipo)) {
    const personaActualRel = pickRelation(actual.personas);
    const validacionRama = validarGeneroParaRamaCategoria(
      personaActualRel?.curp ?? "",
      ctx.categoria.rama
    );
    if (!validacionRama.valido) {
      return {
        ok: false,
        error:
          validacionRama.mensajeError ??
          "El género de la CURP no coincide con la rama de esta categoría.",
      };
    }

    const limiteJugadores = Math.min(
      ctx.categoria.cupo_max_jugadores ?? MAX_JUGADORES_OFICIAL,
      MAX_JUGADORES_OFICIAL
    );

    const otrosJugadores = otros.filter((item) =>
      esRolJugador(item.rol_en_equipo)
    );

    if (otrosJugadores.length >= limiteJugadores) {
      return {
        ok: false,
        error: `El equipo ya alcanzó el cupo máximo de ${limiteJugadores} jugadores para esta categoría.`,
      };
    }

    if (
      numeroPlayeraFinal !== null &&
      otros.some((item) => item.numero_playera === numeroPlayeraFinal)
    ) {
      return {
        ok: false,
        error: `El número de playera #${numeroPlayeraFinal} ya está ocupado por otro jugador en este equipo.`,
      };
    }

    const ligaPersona = personaActualRel?.liga_origen_id ?? null;

    if (ctx.liga_id && ligaPersona && ligaPersona !== ctx.liga_id) {
      const otrosRefuerzos = otrosJugadores.filter((item) => {
        const personaRel = pickRelation(item.personas);
        return (
          personaRel?.liga_origen_id !== null &&
          personaRel?.liga_origen_id !== undefined &&
          personaRel.liga_origen_id !== ctx.liga_id
        );
      }).length;

      const maxRefuerzos = ctx.categoria.max_refuerzos ?? 0;
      if (otrosRefuerzos >= maxRefuerzos) {
        return {
          ok: false,
          error:
            maxRefuerzos === 0
              ? "Esta categoría no permite refuerzos de otra liga (el jugador pertenece a otra liga de origen)."
              : `Se alcanzó el límite máximo de ${maxRefuerzos} refuerzo(s) de otra liga permitidos para esta categoría.`,
        };
      }
    }
  }

  const { data: updated, error: updateError } = await supabase
    .from("cedula_integrantes")
    .update({
      rol_en_equipo,
      numero_playera: numeroPlayeraFinal,
    })
    .eq("id", integrante_id)
    .eq("equipo_id", equipo_id)
    .select(INTEGRANTE_SELECT)
    .single();

  if (updateError || !updated) {
    return { ok: false, error: traducirErrorCedula(updateError ?? {}) };
  }

  const mapped = mapearIntegrante(
    updated as unknown as IntegranteJoinRow,
    supabase
  );
  if (!mapped) {
    return {
      ok: false,
      error: "Se guardaron los cambios pero no se pudo leer el registro.",
    };
  }

  revalidatePath(`/entrenador/equipos/${equipo_id}/cedula`);
  revalidatePath("/entrenador/equipos");

  return { ok: true, data: mapped };
}

/**
 * Quita un integrante de la cédula de un equipo aprobado en un torneo abierto.
 */
export async function eliminarIntegranteCedulaAction(
  input: z.input<typeof eliminarIntegranteCedulaSchema>
): Promise<CedulaActionResult<{ id: string }>> {
  const auth = await validarEntrenadorActivo();
  if (!auth.ok) return { ok: false, error: auth.error };

  const parsed = eliminarIntegranteCedulaSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error:
        parsed.error.issues[0]?.message ??
        "Datos inválidos para quitar al integrante.",
    };
  }

  const { integrante_id, equipo_id } = parsed.data;

  const supabase = await createClient();
  const equipoCheck = await validarEquipoEditable(
    supabase,
    equipo_id,
    auth.userId
  );
  if (!equipoCheck.ok) {
    return { ok: false, error: equipoCheck.error };
  }

  const { error: deleteError } = await supabase
    .from("cedula_integrantes")
    .delete()
    .eq("id", integrante_id)
    .eq("equipo_id", equipo_id);

  if (deleteError) {
    return { ok: false, error: traducirErrorCedula(deleteError) };
  }

  revalidatePath(`/entrenador/equipos/${equipo_id}/cedula`);
  revalidatePath("/entrenador/equipos");

  return { ok: true, data: { id: integrante_id } };
}
