import { Suspense } from "react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { requireAuthenticatedActive } from "@/lib/supabase/auth";
import type { LigaSelectOption } from "@/lib/actions/personas";
import { PersonasBuscadorFicha } from "@/components/entrenador/personas-buscador-ficha";

export const metadata: Metadata = {
  title: "Buscar y Registrar Persona | Sistema A.V.E.CH.",
  description:
    "Buscador instantáneo por CURP, ficha oficial de atleta/cuerpo técnico y alta en padrón SIRED.",
};

interface EntrenadorPersonasPageProps {
  searchParams?: Promise<{ curp?: string | string[] }>;
}

async function PersonasPageContent({
  searchParams,
}: EntrenadorPersonasPageProps) {
  await connection();
  const { perfil } = await requireAuthenticatedActive();
  const supabase = await createClient();

  const resolvedParams = searchParams ? await searchParams : undefined;
  const rawCurp = resolvedParams?.curp;
  const initialCurp = typeof rawCurp === "string" ? rawCurp : undefined;

  const { data: ligasData } = await supabase
    .from("ligas")
    .select("id, nombre, municipio")
    .eq("activa", true)
    .order("nombre", { ascending: true });

  const ligas: LigaSelectOption[] = (ligasData ?? []) as LigaSelectOption[];

  return (
    <PersonasBuscadorFicha
      rolUsuario={perfil.rol}
      ligas={ligas}
      initialCurp={initialCurp}
    />
  );
}

function PersonasPageSkeleton() {
  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="space-y-2">
        <div className="h-8 w-72 max-w-full animate-pulse rounded-md bg-slate-200" />
        <div className="h-4 w-96 max-w-full animate-pulse rounded-md bg-slate-200" />
      </div>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="h-64 animate-pulse rounded-xl border border-slate-200 bg-white lg:col-span-5 xl:col-span-4" />
        <div className="hidden h-96 animate-pulse rounded-xl border border-slate-200 bg-white lg:col-span-7 lg:block xl:col-span-8" />
      </div>
    </div>
  );
}

export default function EntrenadorPersonasPage({
  searchParams,
}: EntrenadorPersonasPageProps) {
  return (
    <Suspense fallback={<PersonasPageSkeleton />}>
      <PersonasPageContent searchParams={searchParams} />
    </Suspense>
  );
}
