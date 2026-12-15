import { Suspense } from "react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/supabase/auth";
import {
  ROLES_CEDULA,
  type GeneroNormalizado,
  type RolCedula,
} from "@/lib/sired/parser";
import type {
  EquipoAsociadoResumen,
  LigaOption,
  PersonaPadronRow,
} from "@/lib/actions/padron";
import { PadronManager } from "@/components/admin/padron-manager";
import { compararPersonasPadron } from "@/lib/padron/ordenamiento";

export const metadata: Metadata = {
  title: "Padrón General SIRED | Panel Administrador A.V.E.CH.",
  description:
    "Directorio maestro del padrón SIRED con filtros combinables, edición rápida y exportación a Excel.",
};

interface LigaJoinRow {
  id: string;
  nombre: string;
}

interface EquipoJoinRow {
  id: string;
  nombre: string;
  estado: "PENDIENTE_APROBACION" | "APROBADO" | "RECHAZADO";
}

interface CedulaIntegranteJoinRow {
  rol_en_equipo: RolCedula;
  equipo: EquipoJoinRow | EquipoJoinRow[] | null;
}

interface PersonaPadronDbRow {
  id: string;
  curp: string;
  nombres: string;
  apellido_paterno: string;
  apellido_materno: string | null;
  fecha_nacimiento: string;
  funcion?: string | null;
  folio_sired: string | null;
  liga_origen_id: string | null;
  liga_origen_texto: string | null;
  lugar_residencia: string | null;
  foto_path: string | null;
  liga: LigaJoinRow | LigaJoinRow[] | null;
  cedula_integrantes: CedulaIntegranteJoinRow[] | null;
}

const ROLES_SET = new Set<string>(ROLES_CEDULA);
const BATCH_SIZE = 1000;
const MAX_BATCHES = 15;

function derivarGeneroDesdeCurp(curp: string): GeneroNormalizado {
  return curp.charAt(10).toUpperCase() === "M" ? "FEMENINO" : "MASCULINO";
}

function normalizarRol(valor: string | null | undefined): RolCedula {
  if (valor && ROLES_SET.has(valor)) {
    return valor as RolCedula;
  }
  return "JUGADOR";
}

function extraerLigaNombre(
  liga: LigaJoinRow | LigaJoinRow[] | null
): string | null {
  if (!liga) return null;
  if (Array.isArray(liga)) {
    return liga[0]?.nombre ?? null;
  }
  return liga.nombre ?? null;
}

function extraerEquiposActivos(
  integrantes: CedulaIntegranteJoinRow[] | null
): EquipoAsociadoResumen[] {
  if (!integrantes || integrantes.length === 0) return [];

  const vistos = new Set<string>();
  const resultado: EquipoAsociadoResumen[] = [];

  for (const item of integrantes) {
    const equipo = Array.isArray(item.equipo)
      ? item.equipo[0] ?? null
      : item.equipo;

    if (!equipo || equipo.estado === "RECHAZADO" || vistos.has(equipo.id)) {
      continue;
    }

    vistos.add(equipo.id);
    resultado.push({
      id: equipo.id,
      nombre: equipo.nombre,
      estado: equipo.estado,
      rol_en_equipo: normalizarRol(item.rol_en_equipo),
    });
  }

  return resultado;
}

async function cargarTodasLasPersonas(
  supabase: Awaited<ReturnType<typeof createClient>>
): Promise<{
  filas: PersonaPadronDbRow[];
  error: string | null;
  faltaMigracionFuncion: boolean;
}> {
  const selectConFuncion = `
    id,
    curp,
    nombres,
    apellido_paterno,
    apellido_materno,
    fecha_nacimiento,
    funcion,
    folio_sired,
    liga_origen_id,
    liga_origen_texto,
    lugar_residencia,
    foto_path,
    liga:ligas(id, nombre),
    cedula_integrantes(
      rol_en_equipo,
      equipo:equipos(id, nombre, estado)
    )
  `;

  const selectSinFuncion = `
    id,
    curp,
    nombres,
    apellido_paterno,
    apellido_materno,
    fecha_nacimiento,
    folio_sired,
    liga_origen_id,
    liga_origen_texto,
    lugar_residencia,
    foto_path,
    liga:ligas(id, nombre),
    cedula_integrantes(
      rol_en_equipo,
      equipo:equipos(id, nombre, estado)
    )
  `;

  const ejecutarPorLotes = async (selectStr: string) => {
    const acumulado: PersonaPadronDbRow[] = [];

    for (let lote = 0; lote < MAX_BATCHES; lote++) {
      const from = lote * BATCH_SIZE;
      const to = from + BATCH_SIZE - 1;

      const { data, error } = await supabase
        .from("personas")
        .select(selectStr)
        .order("apellido_paterno", { ascending: true })
        .order("nombres", { ascending: true })
        .range(from, to)
        .returns<PersonaPadronDbRow[]>();

      if (error) {
        return { data: acumulado, error };
      }

      const recibidos = data ?? [];
      acumulado.push(...recibidos);

      if (recibidos.length < BATCH_SIZE) {
        break;
      }
    }

    return { data: acumulado, error: null };
  };

  const primerIntento = await ejecutarPorLotes(selectConFuncion);

  if (!primerIntento.error) {
    return {
      filas: primerIntento.data,
      error: null,
      faltaMigracionFuncion: false,
    };
  }

  // Si la migración 0004_personas_funcion.sql aún no se ha aplicado en Supabase,
  // degradamos con gracia sin romper la vista y avisamos al administrador.
  if (
    primerIntento.error.code === "42703" &&
    `${primerIntento.error.message ?? ""}`.toLowerCase().includes("funcion")
  ) {
    const respaldo = await ejecutarPorLotes(selectSinFuncion);
    if (!respaldo.error) {
      return {
        filas: respaldo.data,
        error: null,
        faltaMigracionFuncion: true,
      };
    }
    return {
      filas: [],
      error:
        "No fue posible cargar el padrón general desde Supabase. Verifica tu conexión o políticas RLS.",
      faltaMigracionFuncion: true,
    };
  }

  return {
    filas: [],
    error:
      "No fue posible cargar el padrón general desde Supabase. Verifica tu conexión o políticas RLS.",
    faltaMigracionFuncion: false,
  };
}

async function PadronContent() {
  await connection();
  await requireAdmin();
  const supabase = await createClient();

  const [personasResultado, ligasRes] = await Promise.all([
    cargarTodasLasPersonas(supabase),
    supabase
      .from("ligas")
      .select("id, nombre, municipio, activa")
      .order("nombre", { ascending: true })
      .returns<LigaOption[]>(),
  ]);

  const personasIniciales: PersonaPadronRow[] = personasResultado.filas.map(
    (p) => {
      const equipos = extraerEquiposActivos(p.cedula_integrantes);
      const funcionInferida = p.funcion
        ? normalizarRol(p.funcion)
        : equipos[0]?.rol_en_equipo ?? "JUGADOR";

      let fotoUrl: string | null = null;
      if (p.foto_path) {
        if (
          p.foto_path.startsWith("http://") ||
          p.foto_path.startsWith("https://")
        ) {
          fotoUrl = p.foto_path;
        } else {
          const { data: urlData } = supabase.storage
            .from("fotos-atletas")
            .getPublicUrl(p.foto_path);
          fotoUrl = urlData.publicUrl || null;
        }
      }

      return {
        id: p.id,
        curp: p.curp,
        nombres: p.nombres,
        apellido_paterno: p.apellido_paterno,
        apellido_materno: p.apellido_materno,
        fecha_nacimiento: p.fecha_nacimiento,
        genero: derivarGeneroDesdeCurp(p.curp),
        funcion: funcionInferida,
        folio_sired:
          p.folio_sired && p.folio_sired.trim().length > 0
            ? p.folio_sired.trim()
            : null,
        liga_origen_id: p.liga_origen_id,
        liga_nombre: extraerLigaNombre(p.liga),
        liga_origen_texto: p.liga_origen_texto,
        lugar_residencia: p.lugar_residencia,
        foto_path: p.foto_path,
        foto_url: fotoUrl,
        equipos,
      };
    }
  );

  personasIniciales.sort(compararPersonasPadron);

  return (
    <PadronManager
      personasIniciales={personasIniciales}
      ligasCatalogo={ligasRes.data ?? []}
      errorCarga={personasResultado.error}
      faltaMigracionFuncion={personasResultado.faltaMigracionFuncion}
    />
  );
}

function PadronSkeleton() {
  return (
    <div className="mx-auto max-w-[1440px] space-y-5">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-2">
          <div className="h-8 w-72 animate-pulse rounded-md bg-slate-200" />
          <div className="h-4 w-96 animate-pulse rounded-md bg-slate-200" />
        </div>
        <div className="h-11 w-48 animate-pulse rounded-lg bg-slate-200" />
      </div>
      <div className="h-36 animate-pulse rounded-xl border border-slate-200 bg-white" />
      <div className="h-96 animate-pulse rounded-xl border border-slate-200 bg-white" />
    </div>
  );
}

export default function AdminPadronPage() {
  return (
    <Suspense fallback={<PadronSkeleton />}>
      <PadronContent />
    </Suspense>
  );
}
