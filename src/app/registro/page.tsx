import type { Metadata } from "next";
import { UserCheck } from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { RegistroForm } from "./registro-form";

export const metadata: Metadata = {
  title: "Registro de Entrenadores | Sistema A.V.E.CH.",
  description:
    "Crea tu cuenta de entrenador o delegado para gestionar equipos y cédulas en A.V.E.CH.",
};

export default function RegistroPage() {
  return (
    <main className="flex min-h-screen flex-1 flex-col items-center justify-center bg-gradient-to-b from-slate-100 to-slate-50 px-4 py-8">
      <div className="w-full max-w-md space-y-6">
        <div className="flex flex-col items-center text-center">
          <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-sky-700 text-white shadow-sm">
            <UserCheck className="h-6 w-6" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Registro de Entrenadores
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Asociación de Voleibol del Estado de Chiapas (A.V.E.CH.)
          </p>
        </div>

        <Card className="border-slate-200/90 shadow-sm">
          <CardHeader className="space-y-1">
            <CardTitle className="text-xl">Crear cuenta</CardTitle>
            <CardDescription>
              Completa tus datos para solicitar equipos y armar tus cédulas
              oficiales.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <RegistroForm />
          </CardContent>
        </Card>
      </div>
    </main>
  );
}
