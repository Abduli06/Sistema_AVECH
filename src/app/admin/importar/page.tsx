import { Suspense } from "react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { requireAdmin } from "@/lib/supabase/auth";
import { ImportadorSired } from "@/components/admin/importador-sired";

export const metadata: Metadata = {
  title: "Importar Padrón SIRED | Panel Administrador A.V.E.CH.",
  description:
    "Importación masiva multi-pestaña de archivos Excel SIRED hacia el padrón maestro de A.V.E.CH.",
};

async function ProtectedImportadorContent() {
  await connection();
  await requireAdmin();

  return <ImportadorSired />;
}

function ImportadorSkeleton() {
  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="space-y-2">
        <div className="h-8 w-72 animate-pulse rounded-md bg-slate-200" />
        <div className="h-4 w-96 animate-pulse rounded-md bg-slate-200" />
      </div>
      <div className="h-64 animate-pulse rounded-xl border border-slate-200 bg-white" />
    </div>
  );
}

export default function AdminImportarSiredPage() {
  return (
    <Suspense fallback={<ImportadorSkeleton />}>
      <ProtectedImportadorContent />
    </Suspense>
  );
}
