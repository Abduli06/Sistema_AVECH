import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { getCurrentUserProfile } from "@/lib/supabase/auth";

async function RedirectPersonasContent() {
  await connection();
  const { user, perfil } = await getCurrentUserProfile();

  if (!user || !perfil || perfil.estado === "SUSPENDIDO") {
    redirect("/login");
  }

  if (perfil.rol === "ADMIN") {
    redirect("/admin/padron");
  }

  redirect("/entrenador");
  return null;
}

export default function EntrenadorPersonasRedirectPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[40vh] items-center justify-center text-sm text-slate-500">
          Redirigiendo...
        </div>
      }
    >
      <RedirectPersonasContent />
    </Suspense>
  );
}
