"use client";

import { useMemo, useState, useTransition } from "react";
import { toast } from "sonner";
import {
  Building2,
  CheckCircle2,
  Clock,
  Mail,
  Phone,
  RotateCcw,
  Search,
  Shield,
  Shirt,
  Trophy,
  User,
  X,
  XCircle,
} from "lucide-react";
import {
  actualizarEstadoEquipoAction,
  type EquipoAdminView,
  type EstadoEquipo,
} from "@/lib/actions/equipos";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { DescargarCedulaPdfButton } from "@/components/pdf/descargar-cedula-pdf-button";
import { DescargarRosterPdfButton } from "@/components/pdf/descargar-roster-pdf-button";

export interface TorneoFiltroOption {
  id: string;
  nombre: string;
}

interface AdminEquiposManagerProps {
  equiposIniciales: EquipoAdminView[];
  torneos: TorneoFiltroOption[];
}

type FiltroEstadoAdmin = EstadoEquipo | "TODOS";

interface ModalAccionState {
  equipo: EquipoAdminView;
  nuevoEstado: EstadoEquipo;
}

function formatEstadoBadge(estado: EstadoEquipo): {
  label: string;
  variant: "warning" | "success" | "destructive";
  icon: typeof Clock;
} {
  if (estado === "APROBADO") {
    return { label: "Aprobado", variant: "success", icon: CheckCircle2 };
  }
  if (estado === "RECHAZADO") {
    return { label: "Rechazado", variant: "destructive", icon: XCircle };
  }
  return { label: "Pendiente", variant: "warning", icon: Clock };
}

function formatRama(rama: string | undefined): string {
  if (rama === "VARONIL") return "Varonil";
  if (rama === "FEMENIL") return "Femenil";
  if (rama === "MIXTO") return "Mixto";
  return rama ?? "";
}

function formatUniformes(equipo: EquipoAdminView): string | null {
  const parts: string[] = [];
  if (equipo.uniforme_playera_1) parts.push(`1a: ${equipo.uniforme_playera_1}`);
  if (equipo.uniforme_playera_2) parts.push(`2a: ${equipo.uniforme_playera_2}`);
  if (equipo.uniforme_short) parts.push(`Short: ${equipo.uniforme_short}`);
  return parts.length > 0 ? parts.join(" · ") : null;
}

export function AdminEquiposManager({
  equiposIniciales,
  torneos,
}: AdminEquiposManagerProps) {
  const [equipos, setEquipos] = useState<EquipoAdminView[]>(equiposIniciales);
  const [filtroEstado, setFiltroEstado] = useState<FiltroEstadoAdmin>(
    "PENDIENTE_APROBACION"
  );
  const [filtroTorneo, setFiltroTorneo] = useState<string>("TODOS");
  const [busqueda, setBusqueda] = useState("");

  const [modalAccion, setModalAccion] = useState<ModalAccionState | null>(null);
  const [motivoRechazo, setMotivoRechazo] = useState("");
  const [isPending, startTransition] = useTransition();

  const conteos = useMemo(() => {
    let pendientes = 0;
    let aprobados = 0;
    let rechazados = 0;
    for (const eq of equipos) {
      if (eq.estado === "PENDIENTE_APROBACION") pendientes += 1;
      else if (eq.estado === "APROBADO") aprobados += 1;
      else if (eq.estado === "RECHAZADO") rechazados += 1;
    }
    return {
      total: equipos.length,
      pendientes,
      aprobados,
      rechazados,
    };
  }, [equipos]);

  const equiposFiltrados = useMemo(() => {
    const query = busqueda.trim().toLowerCase();
    return equipos.filter((eq) => {
      if (filtroEstado !== "TODOS" && eq.estado !== filtroEstado) {
        return false;
      }
      if (filtroTorneo !== "TODOS" && eq.torneo_id !== filtroTorneo) {
        return false;
      }
      if (!query) return true;
      const texto = [
        eq.nombre,
        eq.torneo?.nombre ?? "",
        eq.categoria?.nombre ?? "",
        eq.categoria?.rama ?? "",
        eq.liga?.nombre ?? "",
        eq.club?.nombre ?? "",
        eq.entrenador?.nombre_completo ?? "",
        eq.entrenador?.correo ?? "",
        eq.entrenador?.telefono ?? "",
      ]
        .join(" ")
        .toLowerCase();
      return texto.includes(query);
    });
  }, [equipos, filtroEstado, filtroTorneo, busqueda]);

  const abrirModalAccion = (
    equipo: EquipoAdminView,
    nuevoEstado: EstadoEquipo
  ) => {
    setMotivoRechazo(
      nuevoEstado === "RECHAZADO" ? (equipo.motivo_rechazo ?? "") : ""
    );
    setModalAccion({ equipo, nuevoEstado });
  };

  const confirmarCambioEstado = () => {
    if (!modalAccion) return;
    const { equipo, nuevoEstado } = modalAccion;

    startTransition(async () => {
      const result = await actualizarEstadoEquipoAction({
        id: equipo.id,
        estado: nuevoEstado,
        motivo_rechazo:
          nuevoEstado === "RECHAZADO" ? motivoRechazo.trim() || null : null,
      });

      if (!result.ok || !result.data) {
        toast.error(
          result.error ?? "No se pudo actualizar el estado del equipo."
        );
        return;
      }

      const actualizado = result.data;
      setEquipos((prev) =>
        prev.map((item) =>
          item.id === actualizado.id
            ? {
                ...item,
                estado: actualizado.estado,
                motivo_rechazo: actualizado.motivo_rechazo,
                aprobado_por: actualizado.aprobado_por,
                aprobado_at: actualizado.aprobado_at,
                updated_at: actualizado.updated_at,
                aprobador: actualizado.aprobador,
              }
            : item
        )
      );

      setModalAccion(null);
      setMotivoRechazo("");

      if (nuevoEstado === "APROBADO") {
        toast.success(`Equipo "${equipo.nombre}" aprobado correctamente.`);
      } else if (nuevoEstado === "RECHAZADO") {
        toast.success(`Solicitud de "${equipo.nombre}" rechazada.`);
      } else {
        toast.success(
          `Equipo "${equipo.nombre}" devuelto a estado Pendiente de Aprobación.`
        );
      }
    });
  };

  const tabs: {
    key: FiltroEstadoAdmin;
    label: string;
    count: number;
    highlight?: boolean;
  }[] = [
    {
      key: "PENDIENTE_APROBACION",
      label: "Pendientes",
      count: conteos.pendientes,
      highlight: conteos.pendientes > 0,
    },
    { key: "APROBADO", label: "Aprobados", count: conteos.aprobados },
    { key: "RECHAZADO", label: "Rechazados", count: conteos.rechazados },
    { key: "TODOS", label: "Todos", count: conteos.total },
  ];

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      {/* Encabezado */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Solicitudes y Gestión de Equipos
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Revisa las solicitudes enviadas por entrenadores, verifica sus datos
            de contacto y aprueba o rechaza su participación por torneo.
          </p>
        </div>

        <Badge
          variant={conteos.pendientes > 0 ? "warning" : "success"}
          className="self-start px-3 py-1.5 text-xs sm:self-center"
        >
          {conteos.pendientes} solicitud(es) pendiente(s)
        </Badge>
      </div>

      {/* Pestañas y filtros combinables */}
      <Card>
        <CardContent className="space-y-4 pt-6">
          <div
            role="tablist"
            aria-label="Filtrar solicitudes por estado"
            className="flex flex-wrap gap-2"
          >
            {tabs.map((tab) => {
              const active = filtroEstado === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setFiltroEstado(tab.key)}
                  className={`inline-flex min-h-11 items-center gap-2 rounded-lg border px-3.5 py-2 text-sm font-medium transition-colors ${
                    active
                      ? "border-sky-600 bg-sky-600 text-white shadow-xs"
                      : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  <span>{tab.label}</span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                      active
                        ? "bg-white/20 text-white"
                        : tab.highlight
                          ? "bg-amber-100 text-amber-800"
                          : "bg-slate-100 text-slate-600"
                    }`}
                  >
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            <div className="relative md:col-span-2">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                type="search"
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
                placeholder="Buscar por equipo, entrenador, correo, teléfono, liga o club..."
                className="pl-9"
                aria-label="Buscar solicitudes de equipos"
              />
            </div>

            <div>
              <select
                value={filtroTorneo}
                onChange={(e) => setFiltroTorneo(e.target.value)}
                aria-label="Filtrar por torneo"
                className="flex h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-sky-600 focus:outline-none focus:ring-2 focus:ring-sky-600/20"
              >
                <option value="TODOS">Todos los torneos</option>
                {torneos.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.nombre}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Estado vacío */}
      {equiposFiltrados.length === 0 ? (
        <Card>
          <CardHeader className="items-center text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-slate-100 text-slate-500">
              <Shield className="h-6 w-6" />
            </div>
            <CardTitle className="pt-2 text-lg text-slate-900">
              {filtroEstado === "PENDIENTE_APROBACION" &&
              conteos.pendientes === 0
                ? "No hay solicitudes pendientes por revisar"
                : "Sin equipos que coincidan con los filtros"}
            </CardTitle>
            <CardDescription className="max-w-md text-sm">
              {filtroEstado === "PENDIENTE_APROBACION" &&
              conteos.pendientes === 0
                ? "Todas las solicitudes enviadas por entrenadores ya fueron atendidas. Puedes consultar el historial en las pestañas Aprobados, Rechazados o Todos."
                : "Ajusta el filtro de torneo, el estado o el texto de búsqueda."}
            </CardDescription>
          </CardHeader>
        </Card>
      ) : (
        <>
          {/* Vista móvil: Tarjetas (< 768px) */}
          <div className="space-y-4 md:hidden">
            {equiposFiltrados.map((equipo) => {
              const estadoInfo = formatEstadoBadge(equipo.estado);
              const EstadoIcon = estadoInfo.icon;
              const uniformes = formatUniformes(equipo);

              return (
                <Card key={equipo.id} className="overflow-hidden">
                  <CardHeader className="pb-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <CardTitle className="truncate text-lg text-slate-900">
                          {equipo.nombre}
                        </CardTitle>
                        <p className="mt-1 flex items-center gap-1.5 text-xs font-medium text-slate-600">
                          <Trophy className="h-3.5 w-3.5 shrink-0 text-sky-600" />
                          <span className="truncate">
                            {equipo.torneo?.nombre ?? "Torneo"}
                          </span>
                        </p>
                      </div>
                      <Badge
                        variant={estadoInfo.variant}
                        className="shrink-0 gap-1"
                      >
                        <EstadoIcon className="h-3.5 w-3.5" />
                        {estadoInfo.label}
                      </Badge>
                    </div>
                  </CardHeader>

                  <CardContent className="space-y-3 pt-0 text-sm">
                    <div className="flex flex-wrap gap-1.5">
                      {equipo.categoria && (
                        <Badge variant="default">
                          {equipo.categoria.nombre} ·{" "}
                          {formatRama(equipo.categoria.rama)}
                        </Badge>
                      )}
                    </div>

                    {/* Datos de contacto del entrenador */}
                    <div className="space-y-1.5 rounded-lg border border-slate-200 bg-slate-50/80 p-3 text-xs">
                      <p className="font-semibold text-slate-800">
                        Entrenador solicitante
                      </p>
                      <p className="flex items-center gap-1.5 text-slate-700">
                        <User className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                        <span>
                          {equipo.entrenador?.nombre_completo ?? "Sin nombre"}
                        </span>
                      </p>
                      <p className="flex items-center gap-1.5 text-slate-600">
                        <Mail className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                        <span className="break-all">
                          {equipo.entrenador?.correo ?? "Sin correo"}
                        </span>
                      </p>
                      <p className="flex items-center gap-1.5 text-slate-600">
                        <Phone className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                        <span>
                          {equipo.entrenador?.telefono || "Sin teléfono"}
                        </span>
                      </p>
                    </div>

                    {(equipo.liga || equipo.club) && (
                      <div className="flex items-start gap-2 text-xs text-slate-600">
                        <Building2 className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                        <div>
                          {equipo.liga && <p>Liga: {equipo.liga.nombre}</p>}
                          {equipo.club && <p>Club: {equipo.club.nombre}</p>}
                        </div>
                      </div>
                    )}

                    {uniformes && (
                      <div className="flex items-start gap-2 text-xs text-slate-600">
                        <Shirt className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                        <span>{uniformes}</span>
                      </div>
                    )}

                    {equipo.estado === "RECHAZADO" && equipo.motivo_rechazo && (
                      <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-800">
                        <p className="font-semibold">Motivo de rechazo:</p>
                        <p className="mt-0.5">{equipo.motivo_rechazo}</p>
                      </div>
                    )}

                    {/* Acciones táctiles >= 44px */}
                    <div className="flex flex-col gap-2 border-t border-slate-100 pt-3">
                      {equipo.estado === "APROBADO" && (
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                          <DescargarCedulaPdfButton
                            equipoId={equipo.id}
                            equipoNombre={equipo.nombre}
                            label="Cédula PDF"
                            className="w-full bg-sky-700 text-white hover:bg-sky-800"
                          />
                          <DescargarRosterPdfButton
                            equipoId={equipo.id}
                            equipoNombre={equipo.nombre}
                            label="Roster PDF"
                            variant="outline"
                            className="w-full border-slate-300 text-slate-800 hover:bg-slate-100 hover:text-slate-950"
                          />
                        </div>
                      )}

                      {equipo.estado !== "APROBADO" && (
                        <Button
                          type="button"
                          onClick={() => abrirModalAccion(equipo, "APROBADO")}
                          className="min-h-11 w-full bg-emerald-600 text-white hover:bg-emerald-700"
                        >
                          <CheckCircle2 className="h-4 w-4" />
                          Aprobar equipo
                        </Button>
                      )}

                      {equipo.estado !== "RECHAZADO" && (
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => abrirModalAccion(equipo, "RECHAZADO")}
                          className="min-h-11 w-full border-red-200 text-red-700 hover:bg-red-50 hover:text-red-800"
                        >
                          <XCircle className="h-4 w-4" />
                          Rechazar solicitud
                        </Button>
                      )}

                      {equipo.estado !== "PENDIENTE_APROBACION" && (
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() =>
                            abrirModalAccion(equipo, "PENDIENTE_APROBACION")
                          }
                          className="min-h-11 w-full text-slate-700"
                        >
                          <RotateCcw className="h-4 w-4" />
                          Devolver a pendiente
                        </Button>
                      )}
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>

          {/* Vista escritorio: Tabla (>= 768px) */}
          <Card className="hidden overflow-hidden md:block">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-600">
                    <th className="px-4 py-3">Equipo / Uniforme</th>
                    <th className="px-4 py-3">Torneo y Categoría</th>
                    <th className="px-4 py-3">Entrenador (Contacto)</th>
                    <th className="px-4 py-3">Liga / Club</th>
                    <th className="px-4 py-3">Estado</th>
                    <th className="px-4 py-3 text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 bg-white">
                  {equiposFiltrados.map((equipo) => {
                    const estadoInfo = formatEstadoBadge(equipo.estado);
                    const EstadoIcon = estadoInfo.icon;
                    const uniformes = formatUniformes(equipo);

                    return (
                      <tr
                        key={equipo.id}
                        className="transition-colors hover:bg-slate-50/70"
                      >
                        <td className="px-4 py-3.5 align-top">
                          <p className="font-semibold text-slate-900">
                            {equipo.nombre}
                          </p>
                          {uniformes && (
                            <p className="mt-0.5 text-xs text-slate-500">
                              {uniformes}
                            </p>
                          )}
                        </td>

                        <td className="px-4 py-3.5 align-top">
                          <p className="font-medium text-slate-800">
                            {equipo.torneo?.nombre ?? "—"}
                          </p>
                          {equipo.categoria && (
                            <Badge variant="default" className="mt-1">
                              {equipo.categoria.nombre} ·{" "}
                              {formatRama(equipo.categoria.rama)}
                            </Badge>
                          )}
                        </td>

                        <td className="px-4 py-3.5 align-top text-xs">
                          <p className="font-semibold text-slate-900">
                            {equipo.entrenador?.nombre_completo ?? "Sin nombre"}
                          </p>
                          <p className="mt-0.5 text-slate-600">
                            {equipo.entrenador?.correo ?? "Sin correo"}
                          </p>
                          <p className="mt-0.5 text-slate-500">
                            Tel: {equipo.entrenador?.telefono || "Sin teléfono"}
                          </p>
                        </td>

                        <td className="px-4 py-3.5 align-top text-xs text-slate-600">
                          <p>{equipo.liga?.nombre ?? "Sin liga"}</p>
                          <p className="mt-0.5 text-slate-500">
                            {equipo.club?.nombre ?? "Sin club"}
                          </p>
                        </td>

                        <td className="px-4 py-3.5 align-top">
                          <Badge
                            variant={estadoInfo.variant}
                            className="gap-1"
                          >
                            <EstadoIcon className="h-3.5 w-3.5" />
                            {estadoInfo.label}
                          </Badge>
                          {equipo.estado === "RECHAZADO" &&
                            equipo.motivo_rechazo && (
                              <p className="mt-1.5 max-w-[220px] text-xs text-red-700">
                                <span className="font-semibold">Motivo:</span>{" "}
                                {equipo.motivo_rechazo}
                              </p>
                            )}
                          {equipo.estado === "APROBADO" && equipo.aprobador && (
                            <p className="mt-1 text-[11px] text-slate-500">
                              Por: {equipo.aprobador.nombre_completo}
                            </p>
                          )}
                        </td>

                        <td className="px-4 py-3.5 text-right align-top">
                          <div className="flex flex-wrap justify-end gap-2">
                            {equipo.estado === "APROBADO" && (
                              <>
                                <DescargarCedulaPdfButton
                                  equipoId={equipo.id}
                                  equipoNombre={equipo.nombre}
                                  label="Cédula PDF"
                                  size="sm"
                                  className="bg-sky-700 text-white hover:bg-sky-800"
                                />
                                <DescargarRosterPdfButton
                                  equipoId={equipo.id}
                                  equipoNombre={equipo.nombre}
                                  label="Roster PDF"
                                  variant="outline"
                                  size="sm"
                                  className="border-slate-300 text-slate-800 hover:bg-slate-100 hover:text-slate-950"
                                />
                              </>
                            )}

                            {equipo.estado !== "APROBADO" && (
                              <Button
                                type="button"
                                size="sm"
                                onClick={() =>
                                  abrirModalAccion(equipo, "APROBADO")
                                }
                                className="min-h-10 bg-emerald-600 text-white hover:bg-emerald-700"
                              >
                                <CheckCircle2 className="h-4 w-4" />
                                Aprobar
                              </Button>
                            )}

                            {equipo.estado !== "RECHAZADO" && (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() =>
                                  abrirModalAccion(equipo, "RECHAZADO")
                                }
                                className="min-h-10 border-red-200 text-red-700 hover:bg-red-50 hover:text-red-800"
                              >
                                <XCircle className="h-4 w-4" />
                                Rechazar
                              </Button>
                            )}

                            {equipo.estado !== "PENDIENTE_APROBACION" && (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() =>
                                  abrirModalAccion(
                                    equipo,
                                    "PENDIENTE_APROBACION"
                                  )
                                }
                                title="Devolver a pendiente de aprobación"
                                className="min-h-10 text-slate-700"
                              >
                                <RotateCcw className="h-4 w-4" />
                                Pendiente
                              </Button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}

      {/* Modal de confirmación de cambio de estado */}
      {modalAccion && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 p-0 sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-estado-equipo-titulo"
        >
          <div className="w-full rounded-t-2xl bg-white shadow-xl sm:max-w-md sm:rounded-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <h2
                id="modal-estado-equipo-titulo"
                className="text-lg font-bold text-slate-900"
              >
                {modalAccion.nuevoEstado === "APROBADO"
                  ? "Confirmar aprobación"
                  : modalAccion.nuevoEstado === "RECHAZADO"
                    ? "Rechazar solicitud"
                    : "Devolver a pendiente"}
              </h2>
              <button
                type="button"
                onClick={() => setModalAccion(null)}
                aria-label="Cerrar modal"
                className="inline-flex h-11 w-11 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-4 px-5 py-5">
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-sm">
                <p className="font-semibold text-slate-900">
                  {modalAccion.equipo.nombre}
                </p>
                <p className="mt-0.5 text-xs text-slate-600">
                  {modalAccion.equipo.torneo?.nombre ?? "Torneo"} ·{" "}
                  {modalAccion.equipo.categoria?.nombre ?? "Categoría"} (
                  {formatRama(modalAccion.equipo.categoria?.rama)})
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Entrenador:{" "}
                  {modalAccion.equipo.entrenador?.nombre_completo ?? "—"}
                </p>
              </div>

              {modalAccion.nuevoEstado === "APROBADO" && (
                <p className="text-sm text-slate-600">
                  Al aprobar este equipo, quedará habilitado para que el
                  entrenador pueda armar su cédula oficial en este torneo.
                </p>
              )}

              {modalAccion.nuevoEstado === "PENDIENTE_APROBACION" && (
                <p className="text-sm text-slate-600">
                  El equipo volverá a estado{" "}
                  <strong>Pendiente de Aprobación</strong> y se bloqueará la
                  edición de su cédula hasta nueva revisión.
                </p>
              )}

              {modalAccion.nuevoEstado === "RECHAZADO" && (
                <div className="space-y-2">
                  <Label htmlFor="motivo-rechazo-input">
                    Motivo del rechazo (opcional)
                  </Label>
                  <textarea
                    id="motivo-rechazo-input"
                    rows={3}
                    maxLength={300}
                    value={motivoRechazo}
                    onChange={(e) => setMotivoRechazo(e.target.value)}
                    placeholder="Ej. Categoría incorrecta, falta confirmar liga afiliada o nombre duplicado..."
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-red-500 focus:outline-none focus:ring-2 focus:ring-red-500/20"
                  />
                  <p className="text-xs text-slate-500">
                    Si capturas un motivo, el entrenador podrá verlo en su panel
                    de Mis Equipos ({motivoRechazo.length}/300).
                  </p>
                </div>
              )}

              <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setModalAccion(null)}
                  disabled={isPending}
                  className="min-h-11 w-full sm:w-auto"
                >
                  Cancelar
                </Button>
                <Button
                  type="button"
                  onClick={confirmarCambioEstado}
                  disabled={isPending}
                  className={`min-h-11 w-full text-white sm:w-auto ${
                    modalAccion.nuevoEstado === "APROBADO"
                      ? "bg-emerald-600 hover:bg-emerald-700"
                      : modalAccion.nuevoEstado === "RECHAZADO"
                        ? "bg-red-600 hover:bg-red-700"
                        : "bg-sky-600 hover:bg-sky-700"
                  }`}
                >
                  {isPending
                    ? "Guardando..."
                    : modalAccion.nuevoEstado === "APROBADO"
                      ? "Sí, aprobar equipo"
                      : modalAccion.nuevoEstado === "RECHAZADO"
                        ? "Confirmar rechazo"
                        : "Devolver a pendiente"}
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
