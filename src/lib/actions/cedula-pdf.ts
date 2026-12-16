"use server";

import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUserProfile } from "@/lib/supabase/auth";
import { esRolJugadorCedula, type RolCedula } from "@/lib/personas/curp";
import type { RamaTorneo } from "@/lib/actions/torneos";
import type { EstadoEquipo } from "@/lib/actions/equipos";
import {
  construirNombreArchivoCedulaPdf,
  evaluarElegibilidadCedulaPdf,
} from "@/lib/pdf/cedula-elegibilidad";

export type RolOficialCedulaPdf =
  | "MEDICO"
  | "AUX_MEDICO"
  | "DELEGADO"
  | "REPRESENTANTE"
  | "COACH"
  | "ASISTENTE";

export interface IntegranteCedulaPdf {
  id: string;
  persona_id: string;
  rol_en_equipo: RolCedula;
  numero_playera: number | null;
  nombre_completo: string;
  nombres: string;
  apellido_paterno: string;
  apellido_materno: string | null;
  fecha_nacimiento: string;
  curp: string;
  lugar_residencia: string | null;
  folio_sired: string | null;
  foto_path: string | null;
  foto_url: string | null;
}

export interface CedulaOficialPdfPayload {
  archivoNombre: string;
  equipo: {
    id: string;
    nombre: string;
    uniforme_playera_1: string | null;
    uniforme_playera_2: string | null;
    uniforme_short: string | null;
    liga_nombre: string | null;
    liga_presidente: string | null;
    club_nombre: string | null;
  };
  torneo: {
    id: string;
    nombre: string;
    sede: string | null;
    fecha_inicio: string;
    fecha_fin: string | null;
    edicion_abierta: boolean;
    requiere_sired: boolean;
  };
  categoria: {
    id: string;
    nombre: string;
    rama: RamaTorneo;
    cupo_min_jugadores: number;
    cupo_max_jugadores: number;
  };
  jugadores: IntegranteCedulaPdf[];
  oficiales: Record<RolOficialCedulaPdf, IntegranteCedulaPdf | null>;
}

export type ObtenerDatosCedulaPdfResult =
  | {
      ok: true;
      data: CedulaOficialPdfPayload;
    }
  | {
      ok: false;
      bloqueada?: boolean;
      motivosBloqueo?: string[];
      error: string;
    };

const equipoIdSchema = z.string().uuid("Identificador de equipo inválido.");

const BUCKET_FOTOS = "fotos-atletas";

function pickRelation<T>(value: T | T[] | null | undefined): T | null {
  if (!value) return null;
  return Array.isArray(value) ? (value[0] ?? null) : value;
}

function esRolOficialPdf(rol: RolCedula): rol is RolOficialCedulaPdf {
  return (
    rol === "MEDICO" ||
    rol === "AUX_MEDICO" ||
    rol === "DELEGADO" ||
    rol === "REPRESENTANTE" ||
    rol === "COACH" ||
    rol === "ASISTENTE"
  );
}

interface PersonaPdfJoinRow {
  id: string;
  curp: string;
  nombres: string;
  apellido_paterno: string;
  apellido_materno: string | null;
  fecha_nacimiento: string;
  folio_sired: string | null;
  lugar_residencia: string | null;
  foto_path: string | null;
}

interface IntegrantePdfJoinRow {
  id: string;
  persona_id: string;
  rol_en_equipo: RolCedula;
  numero_playera: number | null;
  orden_lista: number;
  created_at: string;
  personas: PersonaPdfJoinRow | PersonaPdfJoinRow[] | null;
}

/**
 * Obtiene y valida en servidor el payload oficial para generar el PDF de la Cédula (2 páginas).
 * - ENTRENADOR activo: solo equipos propios (entrenador_id = auth.uid()) con estado = APROBADO.
 * - ADMIN activo: cualquier equipo con estado = APROBADO.
 * - Permanece habilitada incluso cuando torneo.edicion_abierta = false.
 * - Aplica bloqueos estrictos de elegibilidad (cupo mínimo/máximo, fotos de jugadores y SIRED si aplica).
 */
export async function obtenerDatosCedulaPdfAction(
  equipoIdInput: string
): Promise<ObtenerDatosCedulaPdfResult> {
  const { user, perfil } = await getCurrentUserProfile();
  if (
    !user ||
    !perfil ||
    perfil.estado !== "ACTIVO" ||
    (perfil.rol !== "ENTRENADOR" && perfil.rol !== "ADMIN")
  ) {
    return {
      ok: false,
      error:
        "Acceso denegado. Inicia sesión con una cuenta activa para descargar la cédula oficial.",
    };
  }

  const parsedId = equipoIdSchema.safeParse(equipoIdInput);
  if (!parsedId.success) {
    return {
      ok: false,
      error: parsedId.error.issues[0]?.message ?? "Identificador de equipo inválido.",
    };
  }

  const equipoId = parsedId.data;
  const supabase = await createClient();

  let equipoQuery = supabase
    .from("equipos")
    .select(
      `
      id,
      nombre,
      estado,
      entrenador_id,
      uniforme_playera_1,
      uniforme_playera_2,
      uniforme_short,
      torneo:torneos (
        id,
        nombre,
        sede,
        fecha_inicio,
        fecha_fin,
        edicion_abierta,
        requiere_sired
      ),
      categoria:categorias_torneo (
        id,
        nombre,
        rama,
        cupo_min_jugadores,
        cupo_max_jugadores
      ),
      liga:ligas (
        id,
        nombre,
        presidente_nombre
      ),
      club:clubes (
        id,
        nombre
      )
    `
    )
    .eq("id", equipoId);

  if (perfil.rol === "ENTRENADOR") {
    equipoQuery = equipoQuery.eq("entrenador_id", perfil.id);
  }

  const { data: equipoRow, error: equipoError } =
    await equipoQuery.maybeSingle();

  if (equipoError) {
    return {
      ok: false,
      error:
        "No se pudo consultar la información del equipo para emitir la cédula. Intenta nuevamente.",
    };
  }

  if (!equipoRow) {
    return {
      ok: false,
      error:
        perfil.rol === "ENTRENADOR"
          ? "El equipo no existe o no pertenece a tu cuenta de entrenador."
          : "El equipo seleccionado no fue encontrado.",
    };
  }

  if (perfil.rol === "ENTRENADOR" && equipoRow.entrenador_id !== perfil.id) {
    return {
      ok: false,
      error: "No tienes permiso para descargar la cédula de este equipo.",
    };
  }

  const estadoEquipo = equipoRow.estado as EstadoEquipo;
  if (estadoEquipo !== "APROBADO") {
    return {
      ok: false,
      error:
        "Solo los equipos con estado APROBADO pueden emitir su Cédula Oficial en PDF.",
    };
  }

  const torneo = pickRelation(
    equipoRow.torneo as
      | CedulaOficialPdfPayload["torneo"]
      | CedulaOficialPdfPayload["torneo"][]
      | null
  );
  const categoriaRaw = pickRelation(
    equipoRow.categoria as
      | {
          id: string;
          nombre: string;
          rama: string;
          cupo_min_jugadores: number | null;
          cupo_max_jugadores: number | null;
        }
      | {
          id: string;
          nombre: string;
          rama: string;
          cupo_min_jugadores: number | null;
          cupo_max_jugadores: number | null;
        }[]
      | null
  );
  const liga = pickRelation(
    equipoRow.liga as
      | { id: string; nombre: string; presidente_nombre: string | null }
      | { id: string; nombre: string; presidente_nombre: string | null }[]
      | null
  );
  const club = pickRelation(
    equipoRow.club as
      | { id: string; nombre: string }
      | { id: string; nombre: string }[]
      | null
  );

  if (!torneo || !categoriaRaw) {
    return {
      ok: false,
      error:
        "El equipo no tiene información válida de torneo o categoría para generar el PDF.",
    };
  }

  const categoria: CedulaOficialPdfPayload["categoria"] = {
    id: categoriaRaw.id,
    nombre: categoriaRaw.nombre,
    rama: categoriaRaw.rama as RamaTorneo,
    cupo_min_jugadores: categoriaRaw.cupo_min_jugadores ?? 6,
    cupo_max_jugadores: categoriaRaw.cupo_max_jugadores ?? 14,
  };

  const { data: integrantesRaw, error: integrantesError } = await supabase
    .from("cedula_integrantes")
    .select(
      `
      id,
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
        lugar_residencia,
        foto_path
      )
    `
    )
    .eq("equipo_id", equipoRow.id)
    .order("orden_lista", { ascending: true })
    .order("created_at", { ascending: true });

  if (integrantesError) {
    return {
      ok: false,
      error:
        "No se pudieron consultar los integrantes de la cédula. Intenta nuevamente.",
    };
  }

  const rows = (integrantesRaw ?? []) as unknown as IntegrantePdfJoinRow[];

  const jugadores: IntegranteCedulaPdf[] = [];
  const oficiales: Record<RolOficialCedulaPdf, IntegranteCedulaPdf | null> = {
    MEDICO: null,
    AUX_MEDICO: null,
    DELEGADO: null,
    REPRESENTANTE: null,
    COACH: null,
    ASISTENTE: null,
  };

  for (const row of rows) {
    const persona = pickRelation(row.personas);
    if (!persona) continue;

    let fotoUrl: string | null = null;
    if (persona.foto_path) {
      if (
        persona.foto_path.startsWith("http://") ||
        persona.foto_path.startsWith("https://")
      ) {
        fotoUrl = persona.foto_path;
      } else {
        const { data: urlData } = supabase.storage
          .from(BUCKET_FOTOS)
          .getPublicUrl(persona.foto_path);
        fotoUrl = urlData.publicUrl || null;
      }
    }

    const nombreCompleto = [
      persona.nombres,
      persona.apellido_paterno,
      persona.apellido_materno,
    ]
      .filter(Boolean)
      .join(" ")
      .trim();

    const item: IntegranteCedulaPdf = {
      id: row.id,
      persona_id: row.persona_id,
      rol_en_equipo: row.rol_en_equipo,
      numero_playera: row.numero_playera,
      nombre_completo: nombreCompleto,
      nombres: persona.nombres,
      apellido_paterno: persona.apellido_paterno,
      apellido_materno: persona.apellido_materno,
      fecha_nacimiento: persona.fecha_nacimiento,
      curp: persona.curp,
      lugar_residencia: persona.lugar_residencia,
      folio_sired: persona.folio_sired,
      foto_path: persona.foto_path,
      foto_url: fotoUrl,
    };

    if (esRolJugadorCedula(row.rol_en_equipo)) {
      jugadores.push(item);
    } else if (
      esRolOficialPdf(row.rol_en_equipo) &&
      oficiales[row.rol_en_equipo] === null
    ) {
      oficiales[row.rol_en_equipo] = item;
    }
  }

  // Ordenar jugadores por número de playera ascendente (desempate por apellido paterno)
  jugadores.sort((a, b) => {
    const na = a.numero_playera ?? 999;
    const nb = b.numero_playera ?? 999;
    if (na !== nb) return na - nb;
    return a.apellido_paterno.localeCompare(b.apellido_paterno, "es");
  });

  // Validar reglas estrictas de elegibilidad en servidor
  const elegibilidad = evaluarElegibilidadCedulaPdf({
    jugadores: jugadores.map((j) => ({
      nombreCompleto: j.nombre_completo,
      numeroPlayera: j.numero_playera,
      fotoPath: j.foto_path,
      folioSired: j.folio_sired,
    })),
    cupoMinJugadores: categoria.cupo_min_jugadores,
    cupoMaxJugadores: categoria.cupo_max_jugadores,
    requiereSired: torneo.requiere_sired,
  });

  if (!elegibilidad.elegible) {
    return {
      ok: false,
      bloqueada: true,
      motivosBloqueo: elegibilidad.motivosBloqueo,
      error:
        elegibilidad.motivosBloqueo[0] ??
        "La cédula aún no cumple los requisitos obligatorios para descargarse.",
    };
  }

  return {
    ok: true,
    data: {
      archivoNombre: construirNombreArchivoCedulaPdf(
        equipoRow.nombre,
        categoria.nombre
      ),
      equipo: {
        id: equipoRow.id,
        nombre: equipoRow.nombre,
        uniforme_playera_1: equipoRow.uniforme_playera_1,
        uniforme_playera_2: equipoRow.uniforme_playera_2,
        uniforme_short: equipoRow.uniforme_short,
        liga_nombre: liga?.nombre ?? null,
        liga_presidente: liga?.presidente_nombre ?? null,
        club_nombre: club?.nombre ?? null,
      },
      torneo,
      categoria,
      jugadores,
      oficiales,
    },
  };
}
