import { Suspense } from "react";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { requireEntrenador } from "@/lib/supabase/auth";
import type {
  EquipoCategoriaResumen,
  EquipoClubResumen,
  EquipoEntrenadorView,
  EquipoLigaResumen,
  EquipoTorneoResumen,
  EstadoEquipo,
} from "@/lib/actions/equipos";
import {
  MisEquiposManager,
  type TorneoDisponibleParaSolicitud,
} from "@/components/entrenador/mis-equipos-manager";

function pickRelation<T>(value: T | T[] | null | undefined): T | null {
  if (!value) return null;
  return Array.isArray(value) ? (value[0] ?? null) : value;
}

async function EntrenadorEquiposContent() {
  await connection();
  const { perfil } = await requireEntrenador();
  const supabase = await createClient();

  const [equiposRes, torneosRes, ligasRes, clubesRes] = await Promise.all([
    supabase
      .from("equipos")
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
      .eq("entrenador_id", perfil.id)
      .order("created_at", { ascending: false }),
    supabase
      .from("torneos")
      .select(
        `
        id,
        nombre,
        sede,
        fecha_inicio,
        requiere_sired,
        categorias_torneo ( id, nombre, rama )
      `
      )
      .eq("activo", true)
      .eq("edicion_abierta", true)
      .order("fecha_inicio", { ascending: false }),
    supabase
      .from("ligas")
      .select("id, nombre")
      .eq("activa", true)
      .order("nombre", { ascending: true }),
    supabase
      .from("clubes")
      .select("id, nombre, liga_id")
      .eq("activo", true)
      .order("nombre", { ascending: true }),
  ]);

  const equipos: EquipoEntrenadorView[] = (equiposRes.data ?? []).map(
    (row) => ({
      id: row.id,
      nombre: row.nombre,
      torneo_id: row.torneo_id,
      categoria_id: row.categoria_id,
      liga_id: row.liga_id,
      club_id: row.club_id,
      entrenador_id: row.entrenador_id,
      uniforme_playera_1: row.uniforme_playera_1,
      uniforme_playera_2: row.uniforme_playera_2,
      uniforme_short: row.uniforme_short,
      estado: row.estado as EstadoEquipo,
      motivo_rechazo: row.motivo_rechazo,
      aprobado_por: row.aprobado_por,
      aprobado_at: row.aprobado_at,
      created_at: row.created_at,
      updated_at: row.updated_at,
      torneo: pickRelation(
        row.torneo as EquipoTorneoResumen | EquipoTorneoResumen[] | null
      ),
      categoria: pickRelation(
        row.categoria as EquipoCategoriaResumen | EquipoCategoriaResumen[] | null
      ),
      liga: pickRelation(
        row.liga as EquipoLigaResumen | EquipoLigaResumen[] | null
      ),
      club: pickRelation(
        row.club as EquipoClubResumen | EquipoClubResumen[] | null
      ),
    })
  );

  const torneosAbiertos: TorneoDisponibleParaSolicitud[] = (
    torneosRes.data ?? []
  ).map((t) => ({
    id: t.id,
    nombre: t.nombre,
    sede: t.sede,
    fecha_inicio: t.fecha_inicio,
    requiere_sired: t.requiere_sired,
    categorias: Array.isArray(t.categorias_torneo)
      ? (t.categorias_torneo as EquipoCategoriaResumen[])
      : [],
  }));

  const ligasActivas: EquipoLigaResumen[] = (ligasRes.data ?? []).map((l) => ({
    id: l.id,
    nombre: l.nombre,
  }));

  const clubesActivos: EquipoClubResumen[] = (clubesRes.data ?? []).map(
    (c) => ({
      id: c.id,
      nombre: c.nombre,
      liga_id: c.liga_id,
    })
  );

  return (
    <MisEquiposManager
      equiposIniciales={equipos}
      torneosAbiertos={torneosAbiertos}
      ligasActivas={ligasActivas}
      clubesActivos={clubesActivos}
    />
  );
}

function EntrenadorEquiposSkeleton() {
  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-2">
          <div className="h-8 w-44 animate-pulse rounded-md bg-slate-200" />
          <div className="h-4 w-72 max-w-full animate-pulse rounded-md bg-slate-200" />
        </div>
        <div className="h-11 w-full animate-pulse rounded-lg bg-slate-200 sm:w-48" />
      </div>
      <div className="h-32 animate-pulse rounded-xl border border-slate-200 bg-white" />
      <div className="space-y-3">
        <div className="h-36 animate-pulse rounded-xl border border-slate-200 bg-white" />
        <div className="h-36 animate-pulse rounded-xl border border-slate-200 bg-white" />
      </div>
    </div>
  );
}

export default function EntrenadorEquiposPage() {
  return (
    <Suspense fallback={<EntrenadorEquiposSkeleton />}>
      <EntrenadorEquiposContent />
    </Suspense>
  );
}
