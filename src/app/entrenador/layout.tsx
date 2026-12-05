import { Suspense } from "react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { requireAuthenticatedActive } from "@/lib/supabase/auth";
import { EntrenadorShell } from "@/components/entrenador/entrenador-shell";

export const metadata: Metadata = {
  title: "Portal Entrenador | Sistema A.V.E.CH.",
  description:
    "Consulta y alta de atletas y cuerpo técnico en el padrón oficial SIRED de A.V.E.CH.",
};

async function ProtectedEntrenadorShell({
  children,
}: {
  children: React.ReactNode;
}) {
  await connection();
  const { perfil } = await requireAuthenticatedActive();

  return <EntrenadorShell perfil={perfil}>{children}</EntrenadorShell>;
}

export default function EntrenadorLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm text-slate-500">
          Cargando portal de entrenador...
        </div>
      }
    >
      <ProtectedEntrenadorShell>{children}</ProtectedEntrenadorShell>
    </Suspense>
  );
}
