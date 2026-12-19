"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { toast } from "sonner";
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  ClipboardList,
  Clock,
  Lock,
  Plus,
  Search,
  Shield,
  Shirt,
  Trophy,
  X,
  XCircle,
} from "lucide-react";
import {
  solicitarEquipoAction,
  type EquipoCategoriaResumen,
  type EquipoClubResumen,
  type EquipoEntrenadorView,
  type EquipoLigaResumen,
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

export interface TorneoDisponibleParaSolicitud {
  id: string;
  nombre: string;
  sede: string | null;
  fecha_inicio: string;
  requiere_sired: boolean;
  categorias: EquipoCategoriaResumen[];
}

interface MisEquiposManagerProps {
  equiposIniciales: EquipoEntrenadorView[];
  torneosAbiertos: TorneoDisponibleParaSolicitud[];
  ligasActivas: EquipoLigaResumen[];
  clubesActivos: EquipoClubResumen[];
}

type FiltroEstado = "TODOS" | EstadoEquipo;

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

function formatUniformes(equipo: EquipoEntrenadorView): string | null {
  const parts: string[] = [];
  if (equipo.uniforme_playera_1) {
    parts.push(`1a: ${equipo.uniforme_playera_1}`);
  }
  if (equipo.uniforme_playera_2) {
    parts.push(`2a: ${equipo.uniforme_playera_2}`);
  }
  if (equipo.uniforme_short) {
    parts.push(`Short: ${equipo.uniforme_short}`);
  }
  return parts.length > 0 ? parts.join(" · ") : null;
}

export function MisEquiposManager({
  equiposIniciales,
  torneosAbiertos,
  ligasActivas,
  clubesActivos,
}: MisEquiposManagerProps) {
  const [equipos, setEquipos] =
    useState<EquipoEntrenadorView[]>(equiposIniciales);
  const [filtroEstado, setFiltroEstado] = useState<FiltroEstado>("TODOS");
  const [busqueda, setBusqueda] = useState("");
  const [modalOpen, setModalOpen] = useState(false);

  // Estado del formulario de solicitud
  const [torneoId, setTorneoId] = useState(torneosAbiertos[0]?.id ?? "");
  const [categoriaId, setCategoriaId] = useState(
    torneosAbiertos[0]?.categorias[0]?.id ?? ""
  );
  const [nombre, setNombre] = useState("");
  const [ligaId, setLigaId] = useState("");
  const [clubId, setClubId] = useState("");
  const [uniformePlayera1, setUniformePlayera1] = useState("");
  const [uniformePlayera2, setUniformePlayera2] = useState("");
  const [uniformeShort, setUniformeShort] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const torneoSeleccionado = useMemo(
    () => torneosAbiertos.find((t) => t.id === torneoId) ?? null,
    [torneosAbiertos, torneoId]
  );

  const categoriasDisponibles = useMemo(
    () => torneoSeleccionado?.categorias ?? [],
    [torneoSeleccionado]
  );

  const clubesFiltrados = useMemo(() => {
    if (!ligaId) return clubesActivos;
    return clubesActivos.filter(
      (club) => club.liga_id === ligaId || club.liga_id === null
    );
  }, [clubesActivos, ligaId]);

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
      if (!query) return true;
      const texto = [
        eq.nombre,
        eq.torneo?.nombre ?? "",
        eq.categoria?.nombre ?? "",
        eq.categoria?.rama ?? "",
        eq.liga?.nombre ?? "",
        eq.club?.nombre ?? "",
      ]
        .join(" ")
        .toLowerCase();
      return texto.includes(query);
    });
  }, [equipos, filtroEstado, busqueda]);

  const abrirModalSolicitud = () => {
    const defaultTorneo = torneosAbiertos[0];
    setTorneoId(defaultTorneo?.id ?? "");
    setCategoriaId(defaultTorneo?.categorias[0]?.id ?? "");
    setNombre("");
    setLigaId("");
    setClubId("");
    setUniformePlayera1("");
    setUniformePlayera2("");
    setUniformeShort("");
    setFormError(null);
    setModalOpen(true);
  };

  const handleTorneoChange = (nuevoTorneoId: string) => {
    setTorneoId(nuevoTorneoId);
    const found = torneosAbiertos.find((t) => t.id === nuevoTorneoId);
    setCategoriaId(found?.categorias[0]?.id ?? "");
  };

  const handleLigaChange = (nuevaLigaId: string) => {
    setLigaId(nuevaLigaId);
    if (clubId && nuevaLigaId) {
      const clubActual = clubesActivos.find((c) => c.id === clubId);
      if (
        clubActual &&
        clubActual.liga_id !== null &&
        clubActual.liga_id !== nuevaLigaId
      ) {
        setClubId("");
      }
    }
  };

  const handleSubmitSolicitud = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(null);

    if (!torneoId) {
      setFormError("Selecciona un torneo abierto para registrar tu equipo.");
      return;
    }
    if (!categoriaId) {
      setFormError("Selecciona una categoría disponible para este torneo.");
      return;
    }

    startTransition(async () => {
      const result = await solicitarEquipoAction({
        nombre,
        torneo_id: torneoId,
        categoria_id: categoriaId,
        liga_id: ligaId || null,
        club_id: clubId || null,
        uniforme_playera_1: uniformePlayera1 || null,
        uniforme_playera_2: uniformePlayera2 || null,
        uniforme_short: uniformeShort || null,
      });

      if (!result.ok || !result.data) {
        const msg =
          result.error ?? "No fue posible enviar la solicitud de equipo.";
        setFormError(msg);
        toast.error(msg);
        return;
      }

      setEquipos((prev) => [result.data!, ...prev]);
      setModalOpen(false);
      toast.success(
        `Solicitud enviada para "${result.data.nombre}". Queda en revisión por la directiva.`
      );
    });
  };

  const tabs: { key: FiltroEstado; label: string; count: number }[] = [
    { key: "TODOS", label: "Todos", count: conteos.total },
    {
      key: "PENDIENTE_APROBACION",
      label: "Pendientes",
      count: conteos.pendientes,
    },
    { key: "APROBADO", label: "Aprobados", count: conteos.aprobados },
    { key: "RECHAZADO", label: "Rechazados", count: conteos.rechazados },
  ];

  const hayTorneosConCategorias = torneosAbiertos.some(
    (t) => t.categorias.length > 0
  );

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {/* Encabezado */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Mis Equipos
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Solicita el alta de tus equipos en torneos abiertos y consulta el
            estado de aprobación por la directiva de A.V.E.CH.
          </p>
        </div>

        <Button
          type="button"
          onClick={abrirModalSolicitud}
          disabled={!hayTorneosConCategorias}
          className="min-h-11 w-full bg-emerald-600 text-white hover:bg-emerald-700 sm:w-auto"
        >
          <Plus className="h-4 w-4" />
          Solicitar Nuevo Equipo
        </Button>
      </div>

      {!hayTorneosConCategorias && (
        <div
          role="status"
          className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900"
        >
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
          <div>
            <p className="font-semibold">
              No hay torneos abiertos con categorías disponibles en este momento
            </p>
            <p className="mt-0.5 text-xs text-amber-800">
              Cuando la directiva abra las inscripciones de un torneo y configure
              sus categorías, podrás enviar solicitudes desde aquí.
            </p>
          </div>
        </div>
      )}

      {/* Filtros y buscador */}
      <Card>
        <CardContent className="space-y-4 pt-6">
          <div
            role="tablist"
            aria-label="Filtrar equipos por estado"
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
                      ? "border-emerald-600 bg-emerald-600 text-white shadow-xs"
                      : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  <span>{tab.label}</span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                      active
                        ? "bg-white/20 text-white"
                        : "bg-slate-100 text-slate-600"
                    }`}
                  >
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              type="search"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              placeholder="Buscar por nombre de equipo, torneo, categoría, liga o club..."
              className="pl-9"
              aria-label="Buscar entre mis equipos"
            />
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
              {equipos.length === 0
                ? "Aún no has solicitado ningún equipo"
                : "Sin resultados para los filtros seleccionados"}
            </CardTitle>
            <CardDescription className="max-w-md text-sm">
              {equipos.length === 0
                ? "Envía una solicitud indicando torneo, categoría y datos de tu equipo. Una vez aprobado por el Administrador, podrás armar tu cédula oficial."
                : "Prueba limpiando el buscador o cambiando el filtro de estado."}
            </CardDescription>
          </CardHeader>
          {equipos.length === 0 && hayTorneosConCategorias && (
            <CardContent className="flex justify-center pb-6">
              <Button
                type="button"
                onClick={abrirModalSolicitud}
                className="min-h-11 bg-emerald-600 text-white hover:bg-emerald-700"
              >
                <Plus className="h-4 w-4" />
                Solicitar mi primer equipo
              </Button>
            </CardContent>
          )}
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
                      {equipo.torneo && (
                        <Badge
                          variant={
                            equipo.torneo.edicion_abierta
                              ? "success"
                              : "secondary"
                          }
                        >
                          {equipo.torneo.edicion_abierta
                            ? "Torneo abierto"
                            : "Torneo cerrado"}
                        </Badge>
                      )}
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
                        <p className="font-semibold">Motivo del rechazo:</p>
                        <p className="mt-0.5">{equipo.motivo_rechazo}</p>
                      </div>
                    )}

                    <div className="border-t border-slate-100 pt-3">
                      {equipo.estado === "APROBADO" ? (
                        <div className="flex flex-col gap-2">
                          <Link
                            href={`/entrenador/equipos/${equipo.id}/cedula`}
                            className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-emerald-700"
                          >
                            <ClipboardList className="h-4 w-4" />
                            {equipo.torneo?.edicion_abierta === false
                              ? "Ver Cédula"
                              : "Armar Cédula"}
                          </Link>
                          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                            <DescargarCedulaPdfButton
                              equipoId={equipo.id}
                              equipoNombre={equipo.nombre}
                              label="Cédula PDF"
                              variant="outline"
                              hrefEditarCedula={`/entrenador/equipos/${equipo.id}/cedula`}
                              className="w-full border-sky-200 text-sky-800 hover:bg-sky-50 hover:text-sky-900"
                            />
                            <DescargarRosterPdfButton
                              equipoId={equipo.id}
                              equipoNombre={equipo.nombre}
                              label="Roster PDF"
                              variant="outline"
                              hrefEditarCedula={`/entrenador/equipos/${equipo.id}/cedula`}
                              className="w-full border-slate-300 text-slate-800 hover:bg-slate-100 hover:text-slate-950"
                            />
                          </div>
                        </div>
                      ) : (
                        <div className="flex min-h-11 items-center justify-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-medium text-slate-500">
                          <Lock className="h-4 w-4 shrink-0" />
                          <span>
                            {equipo.estado === "PENDIENTE_APROBACION"
                              ? "Cédula bloqueada hasta aprobación del Admin"
                              : "Cédula no disponible (equipo rechazado)"}
                          </span>
                        </div>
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
                    <th className="px-4 py-3">Liga / Club</th>
                    <th className="px-4 py-3">Estado</th>
                    <th className="px-4 py-3 text-right">Cédula</th>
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
                          <div className="mt-1 flex flex-wrap items-center gap-1.5">
                            {equipo.categoria && (
                              <Badge variant="default">
                                {equipo.categoria.nombre} ·{" "}
                                {formatRama(equipo.categoria.rama)}
                              </Badge>
                            )}
                            {equipo.torneo && (
                              <Badge
                                variant={
                                  equipo.torneo.edicion_abierta
                                    ? "success"
                                    : "secondary"
                                }
                              >
                                {equipo.torneo.edicion_abierta
                                  ? "Abierto"
                                  : "Cerrado"}
                              </Badge>
                            )}
                          </div>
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
                              <p className="mt-1.5 max-w-xs text-xs text-red-700">
                                <span className="font-semibold">Motivo:</span>{" "}
                                {equipo.motivo_rechazo}
                              </p>
                            )}
                        </td>

                        <td className="px-4 py-3.5 text-right align-top">
                          {equipo.estado === "APROBADO" ? (
                            <div className="flex flex-wrap justify-end gap-2">
                              <Link
                                href={`/entrenador/equipos/${equipo.id}/cedula`}
                                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-emerald-700"
                              >
                                <ClipboardList className="h-4 w-4" />
                                {equipo.torneo?.edicion_abierta === false
                                  ? "Ver Cédula"
                                  : "Armar Cédula"}
                              </Link>
                              <DescargarCedulaPdfButton
                                equipoId={equipo.id}
                                equipoNombre={equipo.nombre}
                                label="Cédula PDF"
                                variant="outline"
                                size="sm"
                                hrefEditarCedula={`/entrenador/equipos/${equipo.id}/cedula`}
                                className="border-sky-200 text-sky-800 hover:bg-sky-50 hover:text-sky-900"
                              />
                              <DescargarRosterPdfButton
                                equipoId={equipo.id}
                                equipoNombre={equipo.nombre}
                                label="Roster PDF"
                                variant="outline"
                                size="sm"
                                hrefEditarCedula={`/entrenador/equipos/${equipo.id}/cedula`}
                                className="border-slate-300 text-slate-800 hover:bg-slate-100 hover:text-slate-950"
                              />
                            </div>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-500">
                              <Lock className="h-3.5 w-3.5" />
                              Bloqueada
                            </span>
                          )}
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

      {/* Modal Solicitar Nuevo Equipo */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 p-0 sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-solicitar-equipo-titulo"
        >
          <div className="max-h-[92vh] w-full overflow-y-auto rounded-t-2xl bg-white shadow-xl sm:max-w-lg sm:rounded-2xl">
            <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-200 bg-white px-5 py-4">
              <div>
                <h2
                  id="modal-solicitar-equipo-titulo"
                  className="text-lg font-bold text-slate-900"
                >
                  Solicitar Nuevo Equipo
                </h2>
                <p className="text-xs text-slate-500">
                  La solicitud quedará en estado Pendiente hasta aprobación del
                  Administrador.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Cerrar modal"
                className="inline-flex h-11 w-11 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form
              onSubmit={handleSubmitSolicitud}
              className="space-y-4 px-5 py-5"
            >
              {formError && (
                <div
                  role="alert"
                  className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-800"
                >
                  {formError}
                </div>
              )}

              <div className="space-y-1.5">
                <Label htmlFor="equipo-torneo">Torneo abierto *</Label>
                <select
                  id="equipo-torneo"
                  value={torneoId}
                  onChange={(e) => handleTorneoChange(e.target.value)}
                  required
                  className="flex h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
                >
                  <option value="">Selecciona un torneo...</option>
                  {torneosAbiertos.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.nombre}
                      {t.sede ? ` (${t.sede})` : ""}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="equipo-categoria">Categoría y Rama *</Label>
                <select
                  id="equipo-categoria"
                  value={categoriaId}
                  onChange={(e) => setCategoriaId(e.target.value)}
                  required
                  disabled={categoriasDisponibles.length === 0}
                  className="flex h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 disabled:bg-slate-100 disabled:text-slate-500"
                >
                  {categoriasDisponibles.length === 0 ? (
                    <option value="">
                      Este torneo no tiene categorías configuradas
                    </option>
                  ) : (
                    <>
                      <option value="">Selecciona una categoría...</option>
                      {categoriasDisponibles.map((cat) => (
                        <option key={cat.id} value={cat.id}>
                          {cat.nombre} — {formatRama(cat.rama)}
                        </option>
                      ))}
                    </>
                  )}
                </select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="equipo-nombre">Nombre del equipo *</Label>
                <Input
                  id="equipo-nombre"
                  type="text"
                  required
                  minLength={2}
                  maxLength={120}
                  value={nombre}
                  onChange={(e) => setNombre(e.target.value)}
                  placeholder="Ej. Jaguares Tuxtla Sub-17"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="equipo-liga">Liga (opcional)</Label>
                  <select
                    id="equipo-liga"
                    value={ligaId}
                    onChange={(e) => handleLigaChange(e.target.value)}
                    className="flex h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
                  >
                    <option value="">Sin liga específica</option>
                    {ligasActivas.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.nombre}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="equipo-club">Club (opcional)</Label>
                  <select
                    id="equipo-club"
                    value={clubId}
                    onChange={(e) => setClubId(e.target.value)}
                    className="flex h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
                  >
                    <option value="">Sin club específico</option>
                    {clubesFiltrados.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.nombre}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50/70 p-3.5">
                <p className="text-xs font-semibold text-slate-700">
                  Colores de uniforme (opcional, aparecerán en Cédula y Roster)
                </p>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div className="space-y-1">
                    <Label htmlFor="uniforme-p1" className="text-xs">
                      1a. Playera
                    </Label>
                    <Input
                      id="uniforme-p1"
                      type="text"
                      maxLength={60}
                      value={uniformePlayera1}
                      onChange={(e) => setUniformePlayera1(e.target.value)}
                      placeholder="Ej. Azul marino"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="uniforme-p2" className="text-xs">
                      2a. Playera
                    </Label>
                    <Input
                      id="uniforme-p2"
                      type="text"
                      maxLength={60}
                      value={uniformePlayera2}
                      onChange={(e) => setUniformePlayera2(e.target.value)}
                      placeholder="Ej. Blanco"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="uniforme-short" className="text-xs">
                      Short
                    </Label>
                    <Input
                      id="uniforme-short"
                      type="text"
                      maxLength={60}
                      value={uniformeShort}
                      onChange={(e) => setUniformeShort(e.target.value)}
                      placeholder="Ej. Negro"
                    />
                  </div>
                </div>
              </div>

              <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setModalOpen(false)}
                  disabled={isPending}
                  className="min-h-11 w-full sm:w-auto"
                >
                  Cancelar
                </Button>
                <Button
                  type="submit"
                  disabled={isPending || categoriasDisponibles.length === 0}
                  className="min-h-11 w-full bg-emerald-600 text-white hover:bg-emerald-700 sm:w-auto"
                >
                  {isPending ? "Enviando solicitud..." : "Enviar Solicitud"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
