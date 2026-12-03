import { Suspense } from "react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/supabase/auth";
import type { TorneoConCategorias } from "@/lib/actions/torneos";
import { TorneosManager } from "@/components/admin/torneos-manager";

export const metadata: Metadata = {
  title: "Torneos y Categorías | Panel Administrador A.V.E.CH.",
  description:
    "Administración de campeonatos, categorías, cupos, refuerzos y control de cierre de edición de cédulas.",
};

async function TorneosContent() {
  await connection();
  await requireAdmin();
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("torneos")
    .select(
      `
      id,
      nombre,
      sede,
      fecha_inicio,
      fecha_fin,
      edicion_abierta,
      requiere_sired,
      activo,
      created_at,
      categorias_torneo (
        id,
        torneo_id,
        nombre,
        rama,
        anio_nacimiento_min,
        anio_nacimiento_max,
        cupo_min_jugadores,
        cupo_max_jugadores,
        max_refuerzos,
        permite_doble_participacion,
        created_at
      )
    `
    )
    .order("fecha_inicio", { ascending: false })
    .returns<TorneoConCategorias[]>();

  let errorCarga: string | null = null;
  if (error) {
    errorCarga =
      error.code === "42703"
        ? "Falta aplicar las migraciones pendientes (0002_categorias_cupos_refuerzos.sql y/o 0003_torneos_requiere_sired.sql) en tu proyecto de Supabase."
        : "No fue posible cargar los torneos desde Supabase. Verifica tu conexión o políticas RLS.";
  }

  const torneosOrdenados = (data ?? []).map((torneo) => ({
    ...torneo,
    categorias_torneo: [...(torneo.categorias_torneo ?? [])].sort((a, b) =>
      `${a.nombre}-${a.rama}`.localeCompare(`${b.nombre}-${b.rama}`, "es")
    ),
  }));

  return (
    <TorneosManager
      torneosIniciales={torneosOrdenados}
      errorCarga={errorCarga}
    />
  );
}

function TorneosSkeleton() {
  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="space-y-2">
        <div className="h-8 w-72 animate-pulse rounded-md bg-slate-200" />
        <div className="h-4 w-96 animate-pulse rounded-md bg-slate-200" />
      </div>
      <div className="space-y-4">
        {[1, 2].map((item) => (
          <div
            key={item}
            className="h-64 animate-pulse rounded-xl border border-slate-200 bg-white"
          />
        ))}
      </div>
    </div>
  );
}

export default function AdminTorneosPage() {
  return (
    <Suspense fallback={<TorneosSkeleton />}>
      <TorneosContent />
    </Suspense>
  );
}
