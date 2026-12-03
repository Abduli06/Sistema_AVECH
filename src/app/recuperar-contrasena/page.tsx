import { Suspense } from "react";
import type { Metadata } from "next";
import { KeyRound } from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { RecuperarForm } from "./recuperar-form";

export const metadata: Metadata = {
  title: "Recuperar contraseña | Sistema A.V.E.CH.",
  description:
    "Solicita un enlace seguro para restablecer tu contraseña en la plataforma A.V.E.CH.",
};

interface RecuperarPageProps {
  searchParams: Promise<{ error?: string }>;
}

async function RecuperarFormWithParams({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const params = await searchParams;
  const initialError =
    params.error === "enlace_invalido"
      ? "El enlace de recuperación es inválido o ha expirado. Solicita un nuevo enlace."
      : undefined;

  return <RecuperarForm initialError={initialError} />;
}

export default function RecuperarContrasenaPage({
  searchParams,
}: RecuperarPageProps) {
  return (
    <main className="flex min-h-screen flex-1 flex-col items-center justify-center bg-gradient-to-b from-slate-100 to-slate-50 px-4 py-8">
      <div className="w-full max-w-md space-y-6">
        <div className="flex flex-col items-center text-center">
          <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-sky-700 text-white shadow-sm">
            <KeyRound className="h-6 w-6" />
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
            <CardTitle className="text-xl">Recuperar contraseña</CardTitle>
            <CardDescription>
              Ingresa tu correo electrónico y te enviaremos un enlace seguro de
              un solo uso para restablecer tu acceso.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Suspense fallback={<RecuperarForm />}>
              <RecuperarFormWithParams searchParams={searchParams} />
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
