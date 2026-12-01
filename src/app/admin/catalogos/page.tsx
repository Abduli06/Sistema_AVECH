import { Suspense } from "react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/supabase/auth";
import type { ClubRow, LigaRow } from "@/lib/actions/catalogos";
import { CatalogosManager } from "@/components/admin/catalogos-manager";

export const metadata: Metadata = {
  title: "Ligas y Clubes | Panel Administrador A.V.E.CH.",
  description:
    "Administración de catálogos maestros de ligas afiliadas y clubes en el sistema A.V.E.CH.",
};

async function CatalogosContent() {
  await connection();
  await requireAdmin();
  const supabase = await createClient();

  const [ligasRes, clubesRes] = await Promise.all([
    supabase
      .from("ligas")
      .select("id, nombre, municipio, presidente_nombre, activa, created_at")
      .order("nombre", { ascending: true })
      .returns<LigaRow[]>(),
    supabase
      .from("clubes")
      .select("id, nombre, liga_id, ciudad, activo, created_at")
      .order("nombre", { ascending: true })
      .returns<ClubRow[]>(),
  ]);

  const errorCarga = ligasRes.error || clubesRes.error
    ? "No fue posible cargar todos los catálogos desde Supabase. Verifica tu conexión o políticas RLS."
    : null;

  return (
    <CatalogosManager
      ligasIniciales={ligasRes.data ?? []}
      clubesIniciales={clubesRes.data ?? []}
      errorCarga={errorCarga}
    />
  );
}

function CatalogosSkeleton() {
  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="space-y-2">
        <div className="h-8 w-64 animate-pulse rounded-md bg-slate-200" />
        <div className="h-4 w-96 animate-pulse rounded-md bg-slate-200" />
      </div>
      <div className="h-12 w-72 animate-pulse rounded-xl bg-slate-200" />
      <div className="h-80 animate-pulse rounded-xl border border-slate-200 bg-white" />
    </div>
  );
}

export default function AdminCatalogosPage() {
  return (
    <Suspense fallback={<CatalogosSkeleton />}>
      <CatalogosContent />
    </Suspense>
  );
}
