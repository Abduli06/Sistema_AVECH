import { Suspense } from "react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { requireAdmin } from "@/lib/supabase/auth";
import { AdminShell } from "@/components/admin/admin-shell";

export const metadata: Metadata = {
  title: "Panel Administrador | Sistema A.V.E.CH.",
  description:
    "Administración de padrón SIRED, torneos, ligas, clubes, equipos y entrenadores de A.V.E.CH.",
};

async function ProtectedAdminShell({
  children,
}: {
  children: React.ReactNode;
}) {
  await connection();
  const { perfil } = await requireAdmin();

  return <AdminShell perfil={perfil}>{children}</AdminShell>;
}

export default function AdminLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm text-slate-500">
          Cargando panel de administración...
        </div>
      }
    >
      <ProtectedAdminShell>{children}</ProtectedAdminShell>
    </Suspense>
  );
}
