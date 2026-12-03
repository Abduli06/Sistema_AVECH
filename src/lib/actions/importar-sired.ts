"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUserProfile } from "@/lib/supabase/auth";
import {
  normalizarTextoClave,
  personaSiredSchema,
  type FilaSiredError,
  type PersonaSiredValida,
  type RolCedula,
} from "@/lib/sired/parser";

const loteImportacionSchema = z.object({
  registros: z.array(personaSiredSchema).min(1).max(500),
  revalidar: z.boolean().optional(),
});

export interface ResultadoLoteImportacion {
  ok: boolean;
  errorGeneral?: string;
  insertados: number;
  actualizados: number;
  ligasVinculadas: number;
  errores: FilaSiredError[];
}

interface LigaCatalogo {
  id: string;
  nombre: string;
  municipio: string | null;
}

interface PersonaUpsertRow {
  curp: string;
  nombres: string;
  apellido_paterno: string;
  apellido_materno: string | null;
  fecha_nacimiento: string;
  funcion: RolCedula;
  folio_sired: string | null;
  liga_origen_id: string | null;
  liga_origen_texto: string | null;
  lugar_residencia: string | null;
  creado_por: string;
}

function traducirErrorSupabase(error: {
  code?: string;
  message?: string;
  details?: string;
}): string {
  const code = error.code ?? "";
  const msg = `${error.message ?? ""} ${error.details ?? ""}`.toLowerCase();

  if (code === "23505" && msg.includes("folio_sired")) {
    return "El folio SIRED ya pertenece a otra persona registrada en el padrón.";
  }
  if (code === "23505" && msg.includes("curp")) {
    return "Conflicto de CURP duplicada durante el guardado.";
  }
  if (code === "23514" && msg.includes("curp")) {
    return "La CURP no cumple con el formato oficial exigido por la base de datos.";
  }
  if (code === "42501") {
    return "Permiso denegado por las políticas de seguridad (RLS) de Supabase.";
  }

  return error.message || "Error inesperado al guardar el registro en Supabase.";
}

function resolverLigaId(
  ligaTexto: string | null,
  mapaPorNombre: Map<string, string>,
  mapaPorMunicipio: Map<string, string>
): string | null {
  if (!ligaTexto) return null;
  const clave = normalizarTextoClave(ligaTexto);
  if (!clave) return null;

  return mapaPorNombre.get(clave) ?? mapaPorMunicipio.get(clave) ?? null;
}

export async function importarLotePersonasSiredAction(
  input: z.infer<typeof loteImportacionSchema>
): Promise<ResultadoLoteImportacion> {
  const { user, perfil } = await getCurrentUserProfile();

  if (!user || !perfil || perfil.estado !== "ACTIVO" || perfil.rol !== "ADMIN") {
    return {
      ok: false,
      errorGeneral:
        "Acceso denegado. Solo un Administrador activo puede importar el padrón SIRED.",
      insertados: 0,
      actualizados: 0,
      ligasVinculadas: 0,
      errores: [],
    };
  }

  const parsed = loteImportacionSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      errorGeneral:
        "El lote enviado contiene datos inválidos y no pudo procesarse.",
      insertados: 0,
      actualizados: 0,
      ligasVinculadas: 0,
      errores: [],
    };
  }

  const supabase = await createClient();

  // Deduplicar por CURP dentro del lote para evitar error de ON CONFLICT
  const deduplicadosMap = new Map<string, PersonaSiredValida>();
  for (const reg of parsed.data.registros) {
    const previo = deduplicadosMap.get(reg.curp);
    if (!previo) {
      deduplicadosMap.set(reg.curp, reg);
    } else if (!previo.folio_sired && reg.folio_sired) {
      deduplicadosMap.set(reg.curp, reg);
    } else {
      deduplicadosMap.set(reg.curp, reg);
    }
  }
  const registros = Array.from(deduplicadosMap.values());

  // Consultar catálogo de ligas para vincular liga_origen_id por coincidencia
  const { data: ligasData } = await supabase
    .from("ligas")
    .select("id, nombre, municipio")
    .returns<LigaCatalogo[]>();

  const mapaPorNombre = new Map<string, string>();
  const mapaPorMunicipio = new Map<string, string>();
  for (const liga of ligasData ?? []) {
    mapaPorNombre.set(normalizarTextoClave(liga.nombre), liga.id);
    if (liga.municipio) {
      const claveMun = normalizarTextoClave(liga.municipio);
      if (!mapaPorMunicipio.has(claveMun)) {
        mapaPorMunicipio.set(claveMun, liga.id);
      }
    }
  }

  // Consultar qué CURPs ya existen para reportar Insertados vs Actualizados con precisión
  const curpsLote = registros.map((r) => r.curp);
  const { data: existentesData, error: consultaExistentesError } = await supabase
    .from("personas")
    .select("curp")
    .in("curp", curpsLote)
    .returns<Array<{ curp: string }>>();

  if (consultaExistentesError) {
    return {
      ok: false,
      errorGeneral: traducirErrorSupabase(consultaExistentesError),
      insertados: 0,
      actualizados: 0,
      ligasVinculadas: 0,
      errores: [],
    };
  }

  const curpsExistentes = new Set(
    (existentesData ?? []).map((row) => row.curp.toUpperCase())
  );

  // Construir filas de upsert SIN foto_path para jamás sobrescribir fotos existentes
  let ligasVinculadas = 0;
  const pares = registros.map((reg) => {
    const ligaId = resolverLigaId(
      reg.liga_origen_texto,
      mapaPorNombre,
      mapaPorMunicipio
    );
    if (ligaId) ligasVinculadas++;

    const payload: PersonaUpsertRow = {
      curp: reg.curp,
      nombres: reg.nombres,
      apellido_paterno: reg.apellido_paterno,
      apellido_materno: reg.apellido_materno,
      fecha_nacimiento: reg.fecha_nacimiento,
      funcion: reg.rol_funcion,
      folio_sired: reg.folio_sired,
      liga_origen_id: ligaId,
      liga_origen_texto: reg.liga_origen_texto,
      lugar_residencia: reg.lugar_residencia,
      creado_por: user.id,
    };

    return { reg, payload };
  });

  // Intento rápido: upsert masivo del lote completo
  const { error: batchError } = await supabase
    .from("personas")
    .upsert(
      pares.map((p) => p.payload),
      { onConflict: "curp" }
    );

  let insertados = 0;
  let actualizados = 0;
  const errores: FilaSiredError[] = [];

  if (!batchError) {
    for (const { reg } of pares) {
      if (curpsExistentes.has(reg.curp)) {
        actualizados++;
      } else {
        insertados++;
      }
    }
  } else {
    // Respaldo fila por fila si hubo conflicto en algún registro (ej. folio_sired duplicado)
    ligasVinculadas = 0;
    for (const { reg, payload } of pares) {
      const { error: rowError } = await supabase
        .from("personas")
        .upsert(payload, { onConflict: "curp" });

      if (rowError) {
        errores.push({
          hoja: reg.hoja,
          fila: reg.fila,
          curp: reg.curp,
          nombreReferencia: [
            reg.nombres,
            reg.apellido_paterno,
            reg.apellido_materno,
          ]
            .filter(Boolean)
            .join(" "),
          motivo: traducirErrorSupabase(rowError),
        });
      } else {
        if (payload.liga_origen_id) ligasVinculadas++;
        if (curpsExistentes.has(reg.curp)) {
          actualizados++;
        } else {
          insertados++;
        }
      }
    }
  }

  if (parsed.data.revalidar) {
    revalidatePath("/admin");
    revalidatePath("/admin/padron");
    revalidatePath("/admin/sired-pendientes");
  }

  return {
    ok: true,
    insertados,
    actualizados,
    ligasVinculadas,
    errores,
  };
}
