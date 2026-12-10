import { Suspense } from "react";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/supabase/auth";
import type {
  EquipoAdminView,
  EquipoCategoriaResumen,
  EquipoClubResumen,
  EquipoEntrenadorResumen,
  EquipoLigaResumen,
  EquipoTorneoResumen,
  EstadoEquipo,
} from "@/lib/actions/equipos";
import {
  AdminEquiposManager,
  type TorneoFiltroOption,
} from "@/components/admin/equipos-manager";

function pickRelation<T>(value: T | T[] | null | undefined): T | null {
  if (!value) return null;
  return Array.isArray(value) ? (value[0] ?? null) : value;
}

async function AdminEquiposContent() {
  await connection();
  await requireAdmin();
  const supabase = await createClient();

  const [equiposRes, torneosRes] = await Promise.all([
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
        club:clubes ( id, nombre, liga_id ),
        entrenador:perfiles_usuario!equipos_entrenador_id_fkey ( id, nombre_completo, correo, telefono ),
        aprobador:perfiles_usuario!equipos_aprobado_por_fkey ( id, nombre_completo )
      `
      )
      .order("created_at", { ascending: false }),
    supabase
      .from("torneos")
      .select("id, nombre")
      .order("fecha_inicio", { ascending: false }),
  ]);

  const equipos: EquipoAdminView[] = (equiposRes.data ?? []).map((row) => ({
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
    entrenador: pickRelation(
      row.entrenador as
        | EquipoEntrenadorResumen
        | EquipoEntrenadorResumen[]
        | null
    ),
    aprobador: pickRelation(
      row.aprobador as
        | { id: string; nombre_completo: string }
        | { id: string; nombre_completo: string }[]
        | null
    ),
  }));

  const torneos: TorneoFiltroOption[] = (torneosRes.data ?? []).map((t) => ({
    id: t.id,
    nombre: t.nombre,
  }));

  return <AdminEquiposManager equiposIniciales={equipos} torneos={torneos} />;
}

function AdminEquiposSkeleton() {
  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="space-y-2">
        <div className="h-8 w-72 animate-pulse rounded-md bg-slate-200" />
        <div className="h-4 w-96 max-w-full animate-pulse rounded-md bg-slate-200" />
      </div>
      <div className="h-32 animate-pulse rounded-xl border border-slate-200 bg-white" />
      <div className="h-72 animate-pulse rounded-xl border border-slate-200 bg-white" />
    </div>
  );
}

export default function AdminEquiposPage() {
  return (
    <Suspense fallback={<AdminEquiposSkeleton />}>
      <AdminEquiposContent />
    </Suspense>
  );
}
