import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { ArrowRight, Clock, Shield, ShieldCheck, Trophy } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { requireEntrenador } from "@/lib/supabase/auth";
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
  const { perfil } = await requireEntrenador();
  const supabase = await createClient();

  const [equiposAprobadosRes, equiposPendientesRes, torneosActivosRes] =
    await Promise.all([
      supabase
        .from("equipos")
        .select("*", { count: "exact", head: true })
        .eq("entrenador_id", perfil.id)
        .eq("estado", "APROBADO"),
      supabase
        .from("equipos")
        .select("*", { count: "exact", head: true })
        .eq("entrenador_id", perfil.id)
        .eq("estado", "PENDIENTE_APROBACION"),
      supabase
        .from("torneos")
        .select("*", { count: "exact", head: true })
        .eq("activo", true),
    ]);

  const equiposAprobados = equiposAprobadosRes.count ?? 0;
  const equiposPendientes = equiposPendientesRes.count ?? 0;
  const torneosActivos = torneosActivosRes.count ?? 0;
  const totalEquipos = equiposAprobados + equiposPendientes;

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              Portal Entrenador
            </h1>
            <Badge variant="success">Entrenador Activo</Badge>
          </div>
          <p className="mt-1 text-sm text-slate-600">
            Bienvenido, {perfil.nombre_completo}. Administra tus equipos y
            cédulas oficiales de la asociación A.V.E.CH.
          </p>
        </div>
      </div>

      {/* Estado de equipos asignados */}
      {totalEquipos === 0 ? (
        <Card className="border-emerald-200 bg-gradient-to-br from-emerald-50/70 via-white to-white">
          <CardHeader>
            <div className="flex items-start justify-between gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-xs">
                <Shield className="h-6 w-6" />
              </div>
              <Badge variant="secondary">Sin equipos asignados</Badge>
            </div>
            <CardTitle className="pt-2 text-xl text-slate-900">
              Aún no tienes equipos asignados
            </CardTitle>
            <CardDescription className="text-sm leading-relaxed text-slate-600">
              Por privacidad del padrón oficial, la verificación de atletas por
              CURP exacta (18 caracteres), el alta de nuevos integrantes y la
              gestión de fotografías se habilitan directamente dentro de las
              cédulas de tus equipos aprobados.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="rounded-lg border border-slate-200 bg-slate-50/80 p-3.5 text-xs leading-relaxed text-slate-600">
              Solicita el registro de tus equipos para los torneos abiertos y,
              una vez aprobados por la directiva, arma tus cédulas oficiales.
            </div>
            <Link
              href="/entrenador/equipos"
              className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-emerald-700 sm:w-auto"
            >
              <span>Ir a Mis Equipos y Solicitar Alta</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </CardContent>
        </Card>
      ) : (
        <Card className="border-emerald-200 bg-gradient-to-br from-emerald-50/70 via-white to-white">
          <CardHeader>
            <div className="flex items-start justify-between gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-xs">
                <ShieldCheck className="h-6 w-6" />
              </div>
              <Badge variant="success">
                {equiposAprobados} aprobado(s)
              </Badge>
            </div>
            <CardTitle className="pt-2 text-xl text-slate-900">
              Tus equipos en A.V.E.CH.
            </CardTitle>
            <CardDescription className="text-sm leading-relaxed text-slate-600">
              Cuentas con {equiposAprobados} equipo(s) aprobado(s) y{" "}
              {equiposPendientes} solicitud(es) en revisión por la directiva.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Link
              href="/entrenador/equipos"
              className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-emerald-700 sm:w-auto"
            >
              <span>Administrar Mis Equipos</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </CardContent>
        </Card>
      )}

      {/* Indicadores operativos propios */}
      <section
        aria-label="Resumen operativo"
        className="grid grid-cols-1 gap-4 sm:grid-cols-3"
      >
        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-100 text-emerald-700">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <Badge variant="success">Habilitados</Badge>
            </div>
            <CardTitle className="pt-3 text-base font-medium text-slate-700">
              Equipos aprobados
            </CardTitle>
            <div className="text-3xl font-bold tracking-tight text-slate-900">
              {equiposAprobados.toLocaleString("es-MX")}
            </div>
            <CardDescription className="text-xs">
              Equipos autorizados por la directiva para armar cédula.
            </CardDescription>
          </CardHeader>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-amber-100 text-amber-700">
                <Clock className="h-5 w-5" />
              </div>
              <Badge variant={equiposPendientes > 0 ? "warning" : "secondary"}>
                {equiposPendientes > 0 ? "En revisión" : "Sin pendientes"}
              </Badge>
            </div>
            <CardTitle className="pt-3 text-base font-medium text-slate-700">
              Solicitudes pendientes
            </CardTitle>
            <div className="text-3xl font-bold tracking-tight text-slate-900">
              {equiposPendientes.toLocaleString("es-MX")}
            </div>
            <CardDescription className="text-xs">
              Equipos en espera de aprobación del Administrador.
            </CardDescription>
          </CardHeader>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-sky-100 text-sky-700">
                <Trophy className="h-5 w-5" />
              </div>
              <Badge variant="default">Temporada</Badge>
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
      <div className="h-44 animate-pulse rounded-xl border border-slate-200 bg-white" />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="h-40 animate-pulse rounded-xl border border-slate-200 bg-white" />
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
