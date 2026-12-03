import { Suspense } from "react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/supabase/auth";
import type { PersonaPendienteSiredRow } from "@/lib/actions/sired-pendientes";
import { SiredPendientesManager } from "@/components/admin/sired-pendientes-manager";

export const metadata: Metadata = {
  title: "Pendientes SIRED | Panel Administrador A.V.E.CH.",
  description:
    "Bandeja de atletas y oficiales pendientes de captura de folio SIRED en el sistema A.V.E.CH.",
};

interface PersonaDbRow {
  id: string;
  curp: string;
  nombres: string;
  apellido_paterno: string;
  apellido_materno: string | null;
  fecha_nacimiento: string;
  liga_origen_id: string | null;
  liga_origen_texto: string | null;
  lugar_residencia: string | null;
}

interface LigaSimpleRow {
  id: string;
  nombre: string;
}

async function SiredPendientesContent() {
  await connection();
  await requireAdmin();
  const supabase = await createClient();

  const [personasRes, ligasRes] = await Promise.all([
    supabase
      .from("personas")
      .select(
        "id, curp, nombres, apellido_paterno, apellido_materno, fecha_nacimiento, liga_origen_id, liga_origen_texto, lugar_residencia"
      )
      .or("folio_sired.is.null,folio_sired.eq.")
      .order("apellido_paterno", { ascending: true })
      .order("nombres", { ascending: true })
      .returns<PersonaDbRow[]>(),
    supabase
      .from("ligas")
      .select("id, nombre")
      .order("nombre", { ascending: true })
      .returns<LigaSimpleRow[]>(),
  ]);

  const ligasPorId = new Map<string, string>();
  for (const liga of ligasRes.data ?? []) {
    ligasPorId.set(liga.id, liga.nombre);
  }

  const personasIniciales: PersonaPendienteSiredRow[] = (
    personasRes.data ?? []
  ).map((p) => ({
    ...p,
    liga_nombre: p.liga_origen_id ? ligasPorId.get(p.liga_origen_id) ?? null : null,
  }));

  const errorCarga = personasRes.error
    ? "No fue posible cargar la bandeja de pendientes SIRED desde Supabase. Verifica tu conexión o políticas RLS."
    : null;

  return (
    <SiredPendientesManager
      personasIniciales={personasIniciales}
      errorCarga={errorCarga}
    />
  );
}

function SiredPendientesSkeleton() {
  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="space-y-2">
        <div className="h-8 w-72 animate-pulse rounded-md bg-slate-200" />
        <div className="h-4 w-96 animate-pulse rounded-md bg-slate-200" />
      </div>
      <div className="h-32 animate-pulse rounded-xl border border-slate-200 bg-white" />
      <div className="h-80 animate-pulse rounded-xl border border-slate-200 bg-white" />
    </div>
  );
}

export default function AdminSiredPendientesPage() {
  return (
    <Suspense fallback={<SiredPendientesSkeleton />}>
      <SiredPendientesContent />
    </Suspense>
  );
}
