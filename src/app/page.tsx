import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { getCurrentUserProfile } from "@/lib/supabase/auth";

async function HomeRedirect(): Promise<null> {
  await connection();
  const { user, perfil } = await getCurrentUserProfile();

  if (!user || !perfil) {
    redirect("/login");
  }

  if (perfil.estado === "SUSPENDIDO") {
    redirect("/login?error=cuenta_suspendida");
  }

  if (perfil.rol === "ADMIN") {
    redirect("/admin");
  }

  redirect("/entrenador");
}

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm text-slate-500">
          Cargando sistema A.V.E.CH...
        </div>
      }
    >
      <HomeRedirect />
    </Suspense>
  );
}
