import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import {
  AlertTriangle,
  ArrowRight,
  Clock,
  Trophy,
  Users,
} from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/supabase/auth";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

async function AdminDashboardContent() {
  await connection();
  const { perfil } = await requireAdmin();
  const supabase = await createClient();

  const [
    totalAtletasRes,
    pendientesSiredRes,
    torneosActivosRes,
    equiposPendientesRes,
  ] = await Promise.all([
    supabase.from("personas").select("*", { count: "exact", head: true }),
    supabase
      .from("personas")
      .select("*", { count: "exact", head: true })
      .or("folio_sired.is.null,folio_sired.eq."),
    supabase
      .from("torneos")
      .select("*", { count: "exact", head: true })
      .eq("activo", true),
    supabase
      .from("equipos")
      .select("*", { count: "exact", head: true })
      .eq("estado", "PENDIENTE_APROBACION"),
  ]);

  const totalAtletas = totalAtletasRes.count ?? 0;
  const pendientesSired = pendientesSiredRes.count ?? 0;
  const torneosActivos = torneosActivosRes.count ?? 0;
  const equiposPendientes = equiposPendientesRes.count ?? 0;

  const hasQueryError = Boolean(
    totalAtletasRes.error ||
      pendientesSiredRes.error ||
      torneosActivosRes.error ||
      equiposPendientesRes.error
  );

  const summaryCards = [
    {
      title: "Total atletas en padrón",
      value: totalAtletas,
      description: "Personas registradas con CURP única en A.V.E.CH.",
      href: "/admin/importar",
      actionLabel: "Importar padrón SIRED",
      icon: Users,
      iconBg: "bg-sky-100 text-sky-700",
      badgeText: "Padrón maestro",
      badgeVariant: "default" as const,
    },
    {
      title: "Pendientes de SIRED",
      value: pendientesSired,
      description: "Atletas registrados sin folio SIRED capturado aún.",
      href: "/admin/sired-pendientes",
      actionLabel: "Revisar bandeja SIRED",
      icon: AlertTriangle,
      iconBg: "bg-amber-100 text-amber-700",
      badgeText: pendientesSired > 0 ? "Requiere atención" : "Al corriente",
      badgeVariant: (pendientesSired > 0 ? "warning" : "success") as
        | "warning"
        | "success",
    },
    {
      title: "Torneos activos",
      value: torneosActivos,
      description: "Campeonatos vigentes configurados en el sistema.",
      href: "/admin/torneos",
      actionLabel: "Administrar torneos",
      icon: Trophy,
      iconBg: "bg-emerald-100 text-emerald-700",
      badgeText: "Temporada",
      badgeVariant: "success" as const,
    },
    {
      title: "Equipos por aprobar",
      value: equiposPendientes,
      description: "Solicitudes de entrenadores en estado pendiente.",
      href: "/admin/equipos",
      actionLabel: "Revisar solicitudes",
      icon: Clock,
      iconBg: "bg-indigo-100 text-indigo-700",
      badgeText: equiposPendientes > 0 ? "Por revisar" : "Sin pendientes",
      badgeVariant: (equiposPendientes > 0 ? "warning" : "secondary") as
        | "warning"
        | "secondary",
    },
  ];

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Panel de Administración
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Bienvenido, {perfil.nombre_completo}. Resumen en tiempo real del
            sistema A.V.E.CH.
          </p>
        </div>
      </div>

      {hasQueryError && (
        <div
          role="alert"
          className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900"
        >
          Algunos indicadores no pudieron consultarse en este momento. Verifica
          la conexión con Supabase o las políticas RLS de tu cuenta.
        </div>
      )}

      <section
        aria-label="Indicadores principales"
        className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
      >
        {summaryCards.map((card) => {
          const Icon = card.icon;
          return (
            <Card
              key={card.title}
              className="flex flex-col justify-between transition-shadow hover:shadow-sm"
            >
              <CardHeader className="pb-3">
                <div className="flex items-start justify-between gap-2">
                  <div
                    className={`flex h-10 w-10 items-center justify-center rounded-lg ${card.iconBg}`}
                  >
                    <Icon className="h-5 w-5" />
                  </div>
                  <Badge variant={card.badgeVariant}>{card.badgeText}</Badge>
                </div>
                <CardTitle className="pt-3 text-base font-medium text-slate-700">
                  {card.title}
                </CardTitle>
                <div className="text-3xl font-bold tracking-tight text-slate-900">
                  {card.value.toLocaleString("es-MX")}
                </div>
                <CardDescription className="text-xs leading-relaxed">
                  {card.description}
                </CardDescription>
              </CardHeader>
              <CardContent className="pt-0">
                <Link
                  href={card.href}
                  className="inline-flex min-h-11 w-full items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100 hover:text-slate-900"
                >
                  <span>{card.actionLabel}</span>
                  <ArrowRight className="h-4 w-4 text-slate-400" />
                </Link>
              </CardContent>
            </Card>
          );
        })}
      </section>
    </div>
  );
}

function DashboardSkeleton() {
  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="space-y-2">
        <div className="h-8 w-64 animate-pulse rounded-md bg-slate-200" />
        <div className="h-4 w-80 animate-pulse rounded-md bg-slate-200" />
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[1, 2, 3, 4].map((item) => (
          <div
            key={item}
            className="h-56 animate-pulse rounded-xl border border-slate-200 bg-white p-6"
          />
        ))}
      </div>
    </div>
  );
}

export default function AdminDashboardPage() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <AdminDashboardContent />
    </Suspense>
  );
}
