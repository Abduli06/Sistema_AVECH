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

async function PersonasPageContent() {
  await connection();
  const { perfil } = await requireAuthenticatedActive();
  const supabase = await createClient();

  const { data: ligasData } = await supabase
    .from("ligas")
    .select("id, nombre, municipio")
    .eq("activa", true)
    .order("nombre", { ascending: true });

  const ligas: LigaSelectOption[] = (ligasData ?? []) as LigaSelectOption[];

  return <PersonasBuscadorFicha rolUsuario={perfil.rol} ligas={ligas} />;
}

function PersonasPageSkeleton() {
  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="space-y-2">
        <div className="h-8 w-72 max-w-full animate-pulse rounded-md bg-slate-200" />
        <div className="h-4 w-96 max-w-full animate-pulse rounded-md bg-slate-200" />
      </div>
      <div className="h-52 animate-pulse rounded-xl border border-slate-200 bg-white" />
      <div className="h-64 animate-pulse rounded-xl border border-slate-200 bg-white" />
    </div>
  );
}

export default function EntrenadorPersonasPage() {
  return (
    <Suspense fallback={<PersonasPageSkeleton />}>
      <PersonasPageContent />
    </Suspense>
  );
}
