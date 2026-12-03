import { Suspense } from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Loader2, LockKeyhole } from "lucide-react";
import { getCurrentUserProfile } from "@/lib/supabase/auth";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { ActualizarForm } from "./actualizar-form";

export const metadata: Metadata = {
  title: "Actualizar contraseña | Sistema A.V.E.CH.",
  description:
    "Define una nueva contraseña segura para tu cuenta en el Sistema A.V.E.CH.",
};

async function ActualizarContrasenaContent() {
  await connection();
  const { user, perfil } = await getCurrentUserProfile();

  if (!user) {
    redirect("/recuperar-contrasena?error=enlace_invalido");
  }

  if (!perfil || perfil.estado === "SUSPENDIDO") {
    redirect("/login?error=cuenta_suspendida");
  }

  return <ActualizarForm />;
}

export default function ActualizarContrasenaPage() {
  return (
    <main className="flex min-h-screen flex-1 flex-col items-center justify-center bg-gradient-to-b from-slate-100 to-slate-50 px-4 py-8">
      <div className="w-full max-w-md space-y-6">
        <div className="flex flex-col items-center text-center">
          <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-sky-700 text-white shadow-sm">
            <LockKeyhole className="h-6 w-6" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Sistema A.V.E.CH.
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Asociación de Voleibol del Estado de Chiapas
          </p>
        </div>

        <Card className="border-slate-200/90 shadow-sm">
          <CardHeader className="space-y-1">
            <CardTitle className="text-xl">Definir nueva contraseña</CardTitle>
            <CardDescription>
              Elige una contraseña segura que no utilices en otros servicios.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Suspense
              fallback={
                <div className="flex min-h-[180px] items-center justify-center gap-2 text-sm text-slate-500">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Verificando sesión de recuperación...
                </div>
              }
            >
              <ActualizarContrasenaContent />
            </Suspense>
          </CardContent>
        </Card>

        <p className="text-center text-xs text-slate-500">
          Control oficial de padrón SIRED, cédulas de inscripción y rosters.
        </p>
      </div>
    </main>
  );
}
