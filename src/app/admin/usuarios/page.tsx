import { Suspense } from "react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { requireAdmin, type PerfilUsuario } from "@/lib/supabase/auth";
import { UsuariosManager } from "@/components/admin/usuarios-manager";

export const metadata: Metadata = {
  title: "Usuarios y Roles | Panel Administrador A.V.E.CH.",
  description:
    "Administración de cuentas, roles y permisos de acceso en el sistema A.V.E.CH.",
};

async function UsuariosContent() {
  await connection();
  const { user } = await requireAdmin();
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("perfiles_usuario")
    .select(
      "id, nombre_completo, correo, telefono, rol, estado, created_at, updated_at"
    )
    .order("rol", { ascending: true })
    .order("nombre_completo", { ascending: true })
    .returns<PerfilUsuario[]>();

  const errorCarga = error
    ? "No fue posible cargar el listado de usuarios desde Supabase. Verifica tu conexión o políticas RLS."
    : null;

  return (
    <UsuariosManager
      usuariosIniciales={data ?? []}
      currentUserId={user.id}
      errorCarga={errorCarga}
    />
  );
}

function UsuariosSkeleton() {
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

export default function AdminUsuariosPage() {
  return (
    <Suspense fallback={<UsuariosSkeleton />}>
      <UsuariosContent />
    </Suspense>
  );
}
