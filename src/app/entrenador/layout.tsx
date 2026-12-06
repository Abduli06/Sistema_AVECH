import { Suspense } from "react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { requireEntrenador } from "@/lib/supabase/auth";
import { EntrenadorShell } from "@/components/entrenador/entrenador-shell";

export const metadata: Metadata = {
  title: "Portal Entrenador | Sistema A.V.E.CH.",
  description:
    "Gestión de equipos, solicitudes y cédulas oficiales del sistema A.V.E.CH.",
};

async function ProtectedEntrenadorShell({
  children,
}: {
  children: React.ReactNode;
}) {
  await connection();
  const { perfil } = await requireEntrenador();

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
