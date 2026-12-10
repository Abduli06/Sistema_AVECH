import { Suspense } from "react";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requireEntrenador } from "@/lib/supabase/auth";
import {
  extraerGeneroDesdeCurp,
  type RolCedula,
} from "@/lib/personas/curp";
import type { LigaSelectOption } from "@/lib/actions/personas";
import type { RamaTorneo } from "@/lib/actions/torneos";
import type { EstadoEquipo } from "@/lib/actions/equipos";
import type {
  CedulaEquipoContext,
  IntegranteCedulaView,
} from "@/lib/actions/cedula";
import { CedulaManager } from "@/components/entrenador/cedula-manager";

const uuidSchema = z.string().uuid();

function pickRelation<T>(value: T | T[] | null | undefined): T | null {
  if (!value) return null;
  return Array.isArray(value) ? (value[0] ?? null) : value;
}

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

async function EquipoCedulaContent({
  params,
}: {
  params: Promise<{ equipoId: string }>;
}) {
  await connection();
  const { equipoId } = await params;

  if (!uuidSchema.safeParse(equipoId).success) {
    notFound();
  }

  const { perfil } = await requireEntrenador();
  const supabase = await createClient();

  const { data: equipoRow, error: equipoError } = await supabase
    .from("equipos")
    .select(
      `
      id,
      nombre,
      estado,
      torneo_id,
      categoria_id,
      liga_id,
      club_id,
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
        requiere_sired,
        activo
      ),
      categoria:categorias_torneo (
        id,
        nombre,
        rama,
        anio_nacimiento_min,
        anio_nacimiento_max,
        cupo_min_jugadores,
        cupo_max_jugadores,
        max_refuerzos,
        permite_doble_participacion
      ),
      liga:ligas ( id, nombre ),
      club:clubes ( id, nombre )
    `
    )
    .eq("id", equipoId)
    .eq("entrenador_id", perfil.id)
    .maybeSingle();

  if (equipoError || !equipoRow || equipoRow.estado !== "APROBADO") {
    notFound();
  }

  const torneo = pickRelation(
    equipoRow.torneo as
      | CedulaEquipoContext["torneo"]
      | CedulaEquipoContext["torneo"][]
      | null
  );
  const categoria = pickRelation(
    equipoRow.categoria as
      | (Omit<CedulaEquipoContext["categoria"], "rama"> & { rama: string })
      | (Omit<CedulaEquipoContext["categoria"], "rama"> & { rama: string })[]
      | null
  );

  if (!torneo || !categoria) {
    notFound();
  }

  const equipoContext: CedulaEquipoContext = {
    id: equipoRow.id,
    nombre: equipoRow.nombre,
    estado: equipoRow.estado as EstadoEquipo,
    torneo_id: equipoRow.torneo_id,
    categoria_id: equipoRow.categoria_id,
    liga_id: equipoRow.liga_id,
    club_id: equipoRow.club_id,
    uniforme_playera_1: equipoRow.uniforme_playera_1,
    uniforme_playera_2: equipoRow.uniforme_playera_2,
    uniforme_short: equipoRow.uniforme_short,
    torneo,
    categoria: {
      ...categoria,
      rama: categoria.rama as RamaTorneo,
      cupo_min_jugadores: categoria.cupo_min_jugadores ?? 6,
      cupo_max_jugadores: categoria.cupo_max_jugadores ?? 14,
      max_refuerzos: categoria.max_refuerzos ?? 0,
    },
    liga: pickRelation(
      equipoRow.liga as
        | { id: string; nombre: string }
        | { id: string; nombre: string }[]
        | null
    ),
    club: pickRelation(
      equipoRow.club as
        | { id: string; nombre: string }
        | { id: string; nombre: string }[]
        | null
    ),
  };

  const [integrantesRes, ligasRes] = await Promise.all([
    supabase
      .from("cedula_integrantes")
      .select(
        `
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
      `
      )
      .eq("equipo_id", equipoContext.id)
      .order("orden_lista", { ascending: true })
      .order("created_at", { ascending: true }),
    supabase
      .from("ligas")
      .select("id, nombre, municipio")
      .eq("activa", true)
      .order("nombre", { ascending: true }),
  ]);

  const integrantesRaw = (integrantesRes.data ??
    []) as unknown as IntegranteJoinRow[];

  const integrantesIniciales: IntegranteCedulaView[] = [];
  for (const row of integrantesRaw) {
    const persona = pickRelation(row.personas);
    if (!persona) continue;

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

    integrantesIniciales.push({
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
    });
  }

  const ligasActivas: LigaSelectOption[] = (ligasRes.data ?? []).map((l) => ({
    id: l.id,
    nombre: l.nombre,
    municipio: l.municipio,
  }));

  return (
    <CedulaManager
      equipo={equipoContext}
      integrantesIniciales={integrantesIniciales}
      ligasActivas={ligasActivas}
    />
  );
}

function EquipoCedulaSkeleton() {
  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="h-11 w-48 animate-pulse rounded-lg bg-slate-200" />
        <div className="h-11 w-56 animate-pulse rounded-lg bg-slate-200" />
      </div>
      <div className="h-44 animate-pulse rounded-xl border border-slate-200 bg-white" />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="h-32 animate-pulse rounded-xl border border-slate-200 bg-white" />
        <div className="h-32 animate-pulse rounded-xl border border-slate-200 bg-white" />
        <div className="h-32 animate-pulse rounded-xl border border-slate-200 bg-white" />
      </div>
      <div className="h-64 animate-pulse rounded-xl border border-slate-200 bg-white" />
    </div>
  );
}

export default function EquipoCedulaPage({
  params,
}: {
  params: Promise<{ equipoId: string }>;
}) {
  return (
    <Suspense fallback={<EquipoCedulaSkeleton />}>
      <EquipoCedulaContent params={params} />
    </Suspense>
  );
}
