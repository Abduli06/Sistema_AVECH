import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import {
  ArrowRight,
  SearchCheck,
  ShieldCheck,
  Trophy,
  UserPlus,
  Users,
} from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { requireAuthenticatedActive } from "@/lib/supabase/auth";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

async function EntrenadorDashboardContent() {
  await connection();
  const { perfil } = await requireAuthenticatedActive();
  const supabase = await createClient();

  const [totalPersonasRes, torneosActivosRes] = await Promise.all([
    supabase.from("personas").select("*", { count: "exact", head: true }),
    supabase
      .from("torneos")
      .select("*", { count: "exact", head: true })
      .eq("activo", true),
  ]);

  const totalPersonas = totalPersonasRes.count ?? 0;
  const torneosActivos = torneosActivosRes.count ?? 0;
  const esAdmin = perfil.rol === "ADMIN";

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              Portal Entrenador
            </h1>
            <Badge variant={esAdmin ? "default" : "success"}>
              {esAdmin ? "Acceso Administrador" : "Entrenador Activo"}
            </Badge>
          </div>
          <p className="mt-1 text-sm text-slate-600">
            Bienvenido, {perfil.nombre_completo}. Consulta atletas por CURP y
            registra nuevos integrantes en el padrón oficial A.V.E.CH.
          </p>
        </div>
      </div>

      {/* Tarjeta principal de acción rápida */}
      <Card className="border-emerald-200 bg-gradient-to-br from-emerald-50/80 via-white to-white">
        <CardHeader>
          <div className="flex items-start justify-between gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-xs">
              <SearchCheck className="h-6 w-6" />
            </div>
            <Badge variant="success">Padrón SIRED</Badge>
          </div>
          <CardTitle className="pt-2 text-xl text-slate-900">
            Buscar o Registrar Persona por CURP
          </CardTitle>
          <CardDescription className="text-sm text-slate-600">
            Verifica instantáneamente si un jugador o integrante del cuerpo
            técnico ya existe en el padrón oficial. Si aún no está registrado,
            podrás darlo de alta con estatus <strong>Pendiente SIRED</strong>.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3 sm:flex-row">
          <Link
            href="/entrenador/personas"
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-emerald-700"
          >
            <UserPlus className="h-4 w-4" />
            <span>Ir a Buscar / Registrar Persona</span>
            <ArrowRight className="h-4 w-4" />
          </Link>

          {esAdmin && (
            <Link
              href="/admin/padron"
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50"
            >
              <ShieldCheck className="h-4 w-4 text-sky-600" />
              <span>Abrir Padrón General (Admin)</span>
            </Link>
          )}
        </CardContent>
      </Card>

      {/* Indicadores rápidos */}
      <section
        aria-label="Resumen operativo"
        className="grid grid-cols-1 gap-4 sm:grid-cols-2"
      >
        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-sky-100 text-sky-700">
                <Users className="h-5 w-5" />
              </div>
              <Badge variant="secondary">Consulta global</Badge>
            </div>
            <CardTitle className="pt-3 text-base font-medium text-slate-700">
              Personas en padrón maestro
            </CardTitle>
            <div className="text-3xl font-bold tracking-tight text-slate-900">
              {totalPersonas.toLocaleString("es-MX")}
            </div>
            <CardDescription className="text-xs">
              Atletas y cuerpo técnico registrados con CURP única en A.V.E.CH.
            </CardDescription>
          </CardHeader>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-100 text-emerald-700">
                <Trophy className="h-5 w-5" />
              </div>
              <Badge variant="success">Temporada</Badge>
            </div>
            <CardTitle className="pt-3 text-base font-medium text-slate-700">
              Torneos activos
            </CardTitle>
            <div className="text-3xl font-bold tracking-tight text-slate-900">
              {torneosActivos.toLocaleString("es-MX")}
            </div>
            <CardDescription className="text-xs">
              Campeonatos vigentes configurados por la asociación.
            </CardDescription>
          </CardHeader>
        </Card>
      </section>
    </div>
  );
}

function EntrenadorDashboardSkeleton() {
  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="space-y-2">
        <div className="h-8 w-56 animate-pulse rounded-md bg-slate-200" />
        <div className="h-4 w-80 max-w-full animate-pulse rounded-md bg-slate-200" />
      </div>
      <div className="h-48 animate-pulse rounded-xl border border-slate-200 bg-white" />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="h-40 animate-pulse rounded-xl border border-slate-200 bg-white" />
        <div className="h-40 animate-pulse rounded-xl border border-slate-200 bg-white" />
      </div>
    </div>
  );
}

export default function EntrenadorDashboardPage() {
  return (
    <Suspense fallback={<EntrenadorDashboardSkeleton />}>
      <EntrenadorDashboardContent />
    </Suspense>
  );
}
