"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Calendar,
  CheckCircle2,
  Lock,
  LockOpen,
  MapPin,
  Pencil,
  Plus,
  Power,
  Search,
  ShieldCheck,
  ShieldOff,
  Trash2,
  Trophy,
  Users,
  X,
} from "lucide-react";
import { toast } from "sonner";
import {
  actualizarCategoriaTorneoAction,
  actualizarTorneoAction,
  crearCategoriaTorneoAction,
  crearTorneoAction,
  eliminarCategoriaTorneoAction,
  toggleTorneoActivoAction,
  toggleTorneoEdicionAbiertaAction,
  toggleTorneoRequiereSiredAction,
  type CategoriaTorneoRow,
  type RamaTorneo,
  type TorneoConCategorias,
} from "@/lib/actions/torneos";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

interface TorneosManagerProps {
  torneosIniciales: TorneoConCategorias[];
  errorCarga: string | null;
}

type FiltroTorneo = "todos" | "activos" | "abiertos" | "cerrados";

interface TorneoFormState {
  id: string | null;
  nombre: string;
  sede: string;
  fecha_inicio: string;
  fecha_fin: string;
  edicion_abierta: boolean;
  requiere_sired: boolean;
}

interface CategoriaFormState {
  id: string | null;
  torneo_id: string;
  torneo_nombre: string;
  nombre: string;
  rama: RamaTorneo;
  anio_nacimiento_min: string;
  anio_nacimiento_max: string;
  cupo_min_jugadores: string;
  cupo_max_jugadores: string;
  max_refuerzos: string;
  permite_doble_participacion: boolean;
}

const EMPTY_TORNEO_FORM: TorneoFormState = {
  id: null,
  nombre: "",
  sede: "",
  fecha_inicio: "",
  fecha_fin: "",
  edicion_abierta: true,
  requiere_sired: true,
};

const RAMA_LABELS: Record<RamaTorneo, string> = {
  VARONIL: "Varonil",
  FEMENIL: "Femenil",
  MIXTO: "Mixto",
};

const RAMA_BADGE_VARIANT: Record<RamaTorneo, "default" | "secondary" | "warning"> = {
  VARONIL: "default",
  FEMENIL: "warning",
  MIXTO: "secondary",
};

function formatearFecha(isoDate: string | null): string {
  if (!isoDate) return "—";
  const parts = isoDate.split("-");
  if (parts.length !== 3) return isoDate;
  const [anio, mes, dia] = parts;
  return `${dia}/${mes}/${anio}`;
}

function formatearRangoAnios(min: number | null, max: number | null): string {
  if (min !== null && max !== null) return `${min} – ${max}`;
  if (min !== null) return `Desde ${min}`;
  if (max !== null) return `Hasta ${max}`;
  return "Sin restricción";
}

export function TorneosManager({
  torneosIniciales,
  errorCarga,
}: TorneosManagerProps) {
  const [torneos, setTorneos] = useState<TorneoConCategorias[]>(torneosIniciales);
  const [busqueda, setBusqueda] = useState("");
  const [filtro, setFiltro] = useState<FiltroTorneo>("todos");

  // Modal Torneo
  const [torneoModalOpen, setTorneoModalOpen] = useState(false);
  const [torneoForm, setTorneoForm] = useState<TorneoFormState>(EMPTY_TORNEO_FORM);
  const [guardandoTorneo, setGuardandoTorneo] = useState(false);
  const [togglingEdicionId, setTogglingEdicionId] = useState<string | null>(null);
  const [togglingSiredId, setTogglingSiredId] = useState<string | null>(null);
  const [togglingActivoId, setTogglingActivoId] = useState<string | null>(null);

  // Modal Categoría
  const [categoriaModalOpen, setCategoriaModalOpen] = useState(false);
  const [categoriaForm, setCategoriaForm] = useState<CategoriaFormState | null>(
    null
  );
  const [guardandoCategoria, setGuardandoCategoria] = useState(false);
  const [eliminandoCategoriaId, setEliminandoCategoriaId] = useState<string | null>(
    null
  );

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setTorneoModalOpen(false);
        setCategoriaModalOpen(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  const torneosFiltrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    return torneos.filter((torneo) => {
      if (filtro === "activos" && !torneo.activo) return false;
      if (filtro === "abiertos" && !torneo.edicion_abierta) return false;
      if (filtro === "cerrados" && torneo.edicion_abierta) return false;
      if (!q) return true;
      return (
        torneo.nombre.toLowerCase().includes(q) ||
        (torneo.sede ?? "").toLowerCase().includes(q) ||
        torneo.categorias_torneo.some((c) =>
          c.nombre.toLowerCase().includes(q)
        )
      );
    });
  }, [torneos, busqueda, filtro]);

  // Handlers Torneo
  const abrirNuevoTorneo = () => {
    setTorneoForm(EMPTY_TORNEO_FORM);
    setTorneoModalOpen(true);
  };

  const abrirEditarTorneo = (torneo: TorneoConCategorias) => {
    setTorneoForm({
      id: torneo.id,
      nombre: torneo.nombre,
      sede: torneo.sede ?? "",
      fecha_inicio: torneo.fecha_inicio,
      fecha_fin: torneo.fecha_fin ?? "",
      edicion_abierta: torneo.edicion_abierta,
      requiere_sired: torneo.requiere_sired,
    });
    setTorneoModalOpen(true);
  };

  const handleGuardarTorneo = async (e: React.FormEvent) => {
    e.preventDefault();
    setGuardandoTorneo(true);
    try {
      const payload = {
        nombre: torneoForm.nombre,
        sede: torneoForm.sede || null,
        fecha_inicio: torneoForm.fecha_inicio,
        fecha_fin: torneoForm.fecha_fin || null,
        edicion_abierta: torneoForm.edicion_abierta,
        requiere_sired: torneoForm.requiere_sired,
      };

      const res = torneoForm.id
        ? await actualizarTorneoAction({ id: torneoForm.id, ...payload })
        : await crearTorneoAction(payload);

      if (!res.ok || !res.data) {
        toast.error(res.error ?? "No se pudo guardar el torneo.");
        return;
      }

      const guardado = res.data;
      setTorneos((prev) => {
        const next = torneoForm.id
          ? prev.map((t) =>
              t.id === guardado.id
                ? { ...guardado, categorias_torneo: t.categorias_torneo }
                : t
            )
          : [{ ...guardado, categorias_torneo: [] }, ...prev];

        return next.sort((a, b) =>
          b.fecha_inicio.localeCompare(a.fecha_inicio)
        );
      });

      toast.success(
        torneoForm.id
          ? `Torneo "${guardado.nombre}" actualizado.`
          : `Torneo "${guardado.nombre}" creado correctamente.`
      );
      setTorneoModalOpen(false);
    } finally {
      setGuardandoTorneo(false);
    }
  };

  const handleToggleEdicion = async (torneo: TorneoConCategorias) => {
    setTogglingEdicionId(torneo.id);
    try {
      const nuevoValor = !torneo.edicion_abierta;
      const res = await toggleTorneoEdicionAbiertaAction({
        id: torneo.id,
        edicion_abierta: nuevoValor,
      });

      if (!res.ok || !res.data) {
        toast.error(
          res.error ?? "No se pudo cambiar el estado de edición del torneo."
        );
        return;
      }

      const actualizado = res.data;
      setTorneos((prev) =>
        prev.map((t) =>
          t.id === actualizado.id
            ? { ...actualizado, categorias_torneo: t.categorias_torneo }
            : t
        )
      );

      if (nuevoValor) {
        toast.success(
          `Edición ABIERTA en "${actualizado.nombre}". Los entrenadores ya pueden modificar sus cédulas.`
        );
      } else {
        toast.warning(
          `Edición CERRADA en "${actualizado.nombre}". Se bloqueó la edición de cédulas para entrenadores.`
        );
      }
    } finally {
      setTogglingEdicionId(null);
    }
  };

  const handleToggleRequiereSired = async (torneo: TorneoConCategorias) => {
    setTogglingSiredId(torneo.id);
    try {
      const nuevoValor = !torneo.requiere_sired;
      const res = await toggleTorneoRequiereSiredAction({
        id: torneo.id,
        requiere_sired: nuevoValor,
      });

      if (!res.ok || !res.data) {
        toast.error(
          res.error ?? "No se pudo actualizar la regla de SIRED del torneo."
        );
        return;
      }

      const actualizado = res.data;
      setTorneos((prev) =>
        prev.map((t) =>
          t.id === actualizado.id
            ? { ...actualizado, categorias_torneo: t.categorias_torneo }
            : t
        )
      );

      if (nuevoValor) {
        toast.success(
          `"${actualizado.nombre}" configurado como torneo FEDERADO (folio SIRED obligatorio).`
        );
      } else {
        toast.info(
          `"${actualizado.nombre}" configurado como torneo PROMOCIONAL/ABIERTO (permite cédula sin folio SIRED).`
        );
      }
    } finally {
      setTogglingSiredId(null);
    }
  };

  const handleToggleActivo = async (torneo: TorneoConCategorias) => {
    setTogglingActivoId(torneo.id);
    try {
      const nuevoValor = !torneo.activo;
      const res = await toggleTorneoActivoAction({
        id: torneo.id,
        activo: nuevoValor,
      });

      if (!res.ok || !res.data) {
        toast.error(res.error ?? "No se pudo actualizar el estado del torneo.");
        return;
      }

      const actualizado = res.data;
      setTorneos((prev) =>
        prev.map((t) =>
          t.id === actualizado.id
            ? { ...actualizado, categorias_torneo: t.categorias_torneo }
            : t
        )
      );
      toast.success(
        nuevoValor
          ? `Torneo "${actualizado.nombre}" marcado como activo.`
          : `Torneo "${actualizado.nombre}" marcado como inactivo.`
      );
    } finally {
      setTogglingActivoId(null);
    }
  };

  // Handlers Categoría
  const abrirNuevaCategoria = (torneo: TorneoConCategorias) => {
    setCategoriaForm({
      id: null,
      torneo_id: torneo.id,
      torneo_nombre: torneo.nombre,
      nombre: "",
      rama: "FEMENIL",
      anio_nacimiento_min: "",
      anio_nacimiento_max: "",
      cupo_min_jugadores: "6",
      cupo_max_jugadores: "14",
      max_refuerzos: "0",
      permite_doble_participacion: false,
    });
    setCategoriaModalOpen(true);
  };

  const abrirEditarCategoria = (
    torneo: TorneoConCategorias,
    cat: CategoriaTorneoRow
  ) => {
    setCategoriaForm({
      id: cat.id,
      torneo_id: torneo.id,
      torneo_nombre: torneo.nombre,
      nombre: cat.nombre,
      rama: cat.rama,
      anio_nacimiento_min:
        cat.anio_nacimiento_min !== null ? String(cat.anio_nacimiento_min) : "",
      anio_nacimiento_max:
        cat.anio_nacimiento_max !== null ? String(cat.anio_nacimiento_max) : "",
      cupo_min_jugadores: String(cat.cupo_min_jugadores),
      cupo_max_jugadores: String(cat.cupo_max_jugadores),
      max_refuerzos: String(cat.max_refuerzos),
      permite_doble_participacion: cat.permite_doble_participacion,
    });
    setCategoriaModalOpen(true);
  };

  const handleGuardarCategoria = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!categoriaForm) return;
    setGuardandoCategoria(true);
    try {
      const payload = {
        torneo_id: categoriaForm.torneo_id,
        nombre: categoriaForm.nombre,
        rama: categoriaForm.rama,
        anio_nacimiento_min: categoriaForm.anio_nacimiento_min || null,
        anio_nacimiento_max: categoriaForm.anio_nacimiento_max || null,
        cupo_min_jugadores: Number(categoriaForm.cupo_min_jugadores),
        cupo_max_jugadores: Number(categoriaForm.cupo_max_jugadores),
        max_refuerzos: Number(categoriaForm.max_refuerzos),
        permite_doble_participacion: categoriaForm.permite_doble_participacion,
      };

      const res = categoriaForm.id
        ? await actualizarCategoriaTorneoAction({
            id: categoriaForm.id,
            ...payload,
          })
        : await crearCategoriaTorneoAction(payload);

      if (!res.ok || !res.data) {
        toast.error(res.error ?? "No se pudo guardar la categoría.");
        return;
      }

      const guardada = res.data;
      setTorneos((prev) =>
        prev.map((torneo) => {
          if (torneo.id !== guardada.torneo_id) return torneo;
          const nextCats = categoriaForm.id
            ? torneo.categorias_torneo.map((c) =>
                c.id === guardada.id ? guardada : c
              )
            : [...torneo.categorias_torneo, guardada];

          return {
            ...torneo,
            categorias_torneo: nextCats.sort((a, b) =>
              `${a.nombre}-${a.rama}`.localeCompare(`${b.nombre}-${b.rama}`, "es")
            ),
          };
        })
      );

      toast.success(
        categoriaForm.id
          ? `Categoría "${guardada.nombre} (${RAMA_LABELS[guardada.rama]})" actualizada.`
          : `Categoría "${guardada.nombre} (${RAMA_LABELS[guardada.rama]})" agregada.`
      );
      setCategoriaModalOpen(false);
    } finally {
      setGuardandoCategoria(false);
    }
  };

  const handleEliminarCategoria = async (
    torneo: TorneoConCategorias,
    cat: CategoriaTorneoRow
  ) => {
    const confirmado = window.confirm(
      `¿Eliminar la categoría "${cat.nombre} (${RAMA_LABELS[cat.rama]})" del torneo "${torneo.nombre}"?`
    );
    if (!confirmado) return;

    setEliminandoCategoriaId(cat.id);
    try {
      const res = await eliminarCategoriaTorneoAction({ id: cat.id });
      if (!res.ok) {
        toast.error(res.error ?? "No se pudo eliminar la categoría.");
        return;
      }

      setTorneos((prev) =>
        prev.map((t) =>
          t.id === torneo.id
            ? {
                ...t,
                categorias_torneo: t.categorias_torneo.filter(
                  (c) => c.id !== cat.id
                ),
              }
            : t
        )
      );
      toast.success(`Categoría "${cat.nombre}" eliminada.`);
    } finally {
      setEliminandoCategoriaId(null);
    }
  };

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      {/* Encabezado */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Torneos y Categorías
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Configura campeonatos, reglas por categoría y controla el cierre de
            edición de cédulas.
          </p>
        </div>

        <Button
          type="button"
          onClick={abrirNuevoTorneo}
          className="w-full sm:w-auto"
        >
          <Plus className="h-4 w-4" />
          Nuevo torneo
        </Button>
      </div>

      {errorCarga && (
        <div
          role="alert"
          className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900"
        >
          {errorCarga}
        </div>
      )}

      {/* Barra de búsqueda y filtro */}
      <Card>
        <CardContent className="pt-5">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
            <div className="relative md:col-span-8">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
                placeholder="Buscar por torneo, sede o categoría..."
                aria-label="Buscar torneos"
                className="pl-9"
              />
            </div>

            <div className="md:col-span-4">
              <select
                value={filtro}
                onChange={(e) => setFiltro(e.target.value as FiltroTorneo)}
                aria-label="Filtrar torneos"
                className="flex h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600"
              >
                <option value="todos">Todos los torneos ({torneos.length})</option>
                <option value="activos">Solo activos</option>
                <option value="abiertos">Edición abierta</option>
                <option value="cerrados">Edición cerrada</option>
              </select>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Listado de Torneos */}
      {torneosFiltrados.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-12 text-center">
            <Trophy className="h-10 w-10 text-slate-300" />
            <p className="mt-3 text-base font-semibold text-slate-800">
              No se encontraron torneos
            </p>
            <p className="mt-1 max-w-md text-sm text-slate-500">
              {torneos.length === 0
                ? "Crea el primer campeonato estatal o regional y configura sus categorías y ramas."
                : "Prueba ajustando el filtro o el término de búsqueda."}
            </p>
            {torneos.length === 0 && (
              <Button
                type="button"
                onClick={abrirNuevoTorneo}
                className="mt-4"
              >
                <Plus className="h-4 w-4" />
                Crear primer torneo
              </Button>
            )}
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-6">
          {torneosFiltrados.map((torneo) => {
            const abierto = torneo.edicion_abierta;
            const cambiandoEdicion = togglingEdicionId === torneo.id;
            const requiereSired = torneo.requiere_sired;
            const cambiandoSired = togglingSiredId === torneo.id;

            return (
              <Card
                key={torneo.id}
                className={cn(
                  "overflow-hidden transition-shadow",
                  !torneo.activo && "opacity-80"
                )}
              >
                {/* Cabecera del torneo */}
                <CardHeader className="border-b border-slate-100 bg-slate-50/70 pb-4">
                  <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <CardTitle className="text-xl font-bold text-slate-900">
                          {torneo.nombre}
                        </CardTitle>
                        <Badge variant={torneo.activo ? "success" : "secondary"}>
                          {torneo.activo ? "Activo" : "Inactivo"}
                        </Badge>
                        <Badge variant={requiereSired ? "default" : "warning"}>
                          {requiereSired
                            ? "Federado · SIRED obligatorio"
                            : "Promocional · Sin SIRED"}
                        </Badge>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-sm text-slate-600">
                        <span className="inline-flex items-center gap-1.5">
                          <MapPin className="h-4 w-4 text-slate-400" />
                          {torneo.sede || "Sede por definir"}
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <Calendar className="h-4 w-4 text-slate-400" />
                          {formatearFecha(torneo.fecha_inicio)}
                          {torneo.fecha_fin
                            ? ` al ${formatearFecha(torneo.fecha_fin)}`
                            : ""}
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <Users className="h-4 w-4 text-slate-400" />
                          {torneo.categorias_torneo.length} categoría(s)
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => abrirEditarTorneo(torneo)}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        Editar torneo
                      </Button>
                      <Button
                        type="button"
                        variant={torneo.activo ? "secondary" : "default"}
                        size="sm"
                        disabled={togglingActivoId === torneo.id}
                        onClick={() => handleToggleActivo(torneo)}
                      >
                        <Power className="h-3.5 w-3.5" />
                        {torneo.activo ? "Desactivar" : "Activar"}
                      </Button>
                    </div>
                  </div>
                </CardHeader>

                <CardContent className="space-y-5 pt-5">
                  {/* Interruptor destacado edicion_abierta */}
                  <div
                    className={cn(
                      "flex flex-col gap-4 rounded-xl border-2 p-4 sm:flex-row sm:items-center sm:justify-between",
                      abierto
                        ? "border-emerald-200 bg-emerald-50/70"
                        : "border-rose-200 bg-rose-50/70"
                    )}
                  >
                    <div className="flex items-start gap-3">
                      <div
                        className={cn(
                          "mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-lg",
                          abierto
                            ? "bg-emerald-600 text-white"
                            : "bg-rose-600 text-white"
                        )}
                      >
                        {abierto ? (
                          <LockOpen className="h-5 w-5" />
                        ) : (
                          <Lock className="h-5 w-5" />
                        )}
                      </div>
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-sm font-bold text-slate-900">
                            Control de Edición de Cédulas
                          </p>
                          <Badge variant={abierto ? "success" : "destructive"}>
                            {abierto ? "ABIERTO" : "CERRADO"}
                          </Badge>
                        </div>
                        <p className="text-xs leading-relaxed text-slate-700">
                          {abierto
                            ? "Los entrenadores con equipos aprobados pueden agregar, quitar o editar jugadores, dorsales y cuerpo técnico en sus cédulas."
                            : "Al estar cerrado se bloquea la edición de cédulas para los entrenadores (pasan a solo lectura, conservando la descarga de PDFs). Solo el Administrador puede hacer ajustes excepcionales."}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      role="switch"
                      aria-checked={abierto}
                      aria-label={`Cambiar edición de cédulas para ${torneo.nombre}`}
                      disabled={cambiandoEdicion}
                      onClick={() => handleToggleEdicion(torneo)}
                      className={cn(
                        "inline-flex min-h-11 shrink-0 items-center justify-between gap-3 rounded-lg border px-4 py-2 text-sm font-semibold shadow-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600 disabled:opacity-50 sm:justify-center",
                        abierto
                          ? "border-emerald-300 bg-white text-emerald-800 hover:bg-emerald-100/60"
                          : "border-rose-300 bg-white text-rose-800 hover:bg-rose-100/60"
                      )}
                    >
                      <span>
                        {cambiandoEdicion
                          ? "Actualizando..."
                          : abierto
                            ? "Cerrar edición"
                            : "Abrir edición"}
                      </span>
                      <span
                        className={cn(
                          "relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors",
                          abierto ? "bg-emerald-600" : "bg-rose-600"
                        )}
                      >
                        <span
                          className={cn(
                            "inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform",
                            abierto ? "translate-x-6" : "translate-x-1"
                          )}
                        />
                      </span>
                    </button>
                  </div>

                  {/* Interruptor requiere_sired */}
                  <div
                    className={cn(
                      "flex flex-col gap-4 rounded-xl border-2 p-4 sm:flex-row sm:items-center sm:justify-between",
                      requiereSired
                        ? "border-sky-200 bg-sky-50/70"
                        : "border-amber-200 bg-amber-50/70"
                    )}
                  >
                    <div className="flex items-start gap-3">
                      <div
                        className={cn(
                          "mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-lg",
                          requiereSired
                            ? "bg-sky-700 text-white"
                            : "bg-amber-600 text-white"
                        )}
                      >
                        {requiereSired ? (
                          <ShieldCheck className="h-5 w-5" />
                        ) : (
                          <ShieldOff className="h-5 w-5" />
                        )}
                      </div>
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-sm font-bold text-slate-900">
                            Requiere SIRED
                          </p>
                          <Badge variant={requiereSired ? "default" : "warning"}>
                            {requiereSired
                              ? "OBLIGATORIO (FEDERADO)"
                              : "OPCIONAL (PROMOCIONAL)"}
                          </Badge>
                        </div>
                        <p className="text-xs leading-relaxed text-slate-700">
                          {requiereSired
                            ? "Torneo federado: el folio SIRED es obligatorio para validar e imprimir la cédula oficial de cada atleta."
                            : "Torneo promocional/abierto: permite generar e imprimir cédulas incluso con atletas sin folio SIRED capturado."}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      role="switch"
                      aria-checked={requiereSired}
                      aria-label={`Cambiar obligatoriedad de SIRED para ${torneo.nombre}`}
                      disabled={cambiandoSired}
                      onClick={() => handleToggleRequiereSired(torneo)}
                      className={cn(
                        "inline-flex min-h-11 shrink-0 items-center justify-between gap-3 rounded-lg border px-4 py-2 text-sm font-semibold shadow-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600 disabled:opacity-50 sm:justify-center",
                        requiereSired
                          ? "border-sky-300 bg-white text-sky-900 hover:bg-sky-100/60"
                          : "border-amber-300 bg-white text-amber-900 hover:bg-amber-100/60"
                      )}
                    >
                      <span>
                        {cambiandoSired
                          ? "Actualizando..."
                          : requiereSired
                            ? "Requiere SIRED: Sí"
                            : "Requiere SIRED: No"}
                      </span>
                      <span
                        className={cn(
                          "relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors",
                          requiereSired ? "bg-sky-700" : "bg-amber-500"
                        )}
                      >
                        <span
                          className={cn(
                            "inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform",
                            requiereSired ? "translate-x-6" : "translate-x-1"
                          )}
                        />
                      </span>
                    </button>
                  </div>

                  {/* Sección Categorías */}
                  <div className="space-y-3">
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                      <div>
                        <h3 className="text-sm font-bold uppercase tracking-wide text-slate-700">
                          Categorías configuradas
                        </h3>
                        <p className="text-xs text-slate-500">
                          Rama, rango de años de nacimiento, cupos de jugadores y
                          límite de refuerzos.
                        </p>
                      </div>

                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => abrirNuevaCategoria(torneo)}
                        className="w-full sm:w-auto"
                      >
                        <Plus className="h-4 w-4" />
                        Agregar categoría
                      </Button>
                    </div>

                    {torneo.categorias_torneo.length === 0 ? (
                      <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 px-4 py-6 text-center text-sm text-slate-500">
                        Este torneo aún no tiene categorías. Agrega al menos una
                        categoría (ej. Infantil Mayor, Juvenil Menor, Libre).
                      </div>
                    ) : (
                      <>
                        {/* Vista móvil: tarjetas de categorías */}
                        <div className="grid grid-cols-1 gap-3 md:hidden">
                          {torneo.categorias_torneo.map((cat) => (
                            <div
                              key={cat.id}
                              className="rounded-lg border border-slate-200 bg-white p-4 space-y-3"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div>
                                  <p className="font-semibold text-slate-900">
                                    {cat.nombre}
                                  </p>
                                  <p className="text-xs text-slate-500">
                                    Años:{" "}
                                    {formatearRangoAnios(
                                      cat.anio_nacimiento_min,
                                      cat.anio_nacimiento_max
                                    )}
                                  </p>
                                </div>
                                <Badge variant={RAMA_BADGE_VARIANT[cat.rama]}>
                                  {RAMA_LABELS[cat.rama]}
                                </Badge>
                              </div>

                              <div className="grid grid-cols-2 gap-2 rounded-md bg-slate-50 p-2.5 text-xs">
                                <div>
                                  <span className="text-slate-500">Cupo:</span>{" "}
                                  <span className="font-semibold text-slate-800">
                                    {cat.cupo_min_jugadores} –{" "}
                                    {cat.cupo_max_jugadores} jug.
                                  </span>
                                </div>
                                <div>
                                  <span className="text-slate-500">
                                    Refuerzos:
                                  </span>{" "}
                                  <span className="font-semibold text-slate-800">
                                    Máx. {cat.max_refuerzos}
                                  </span>
                                </div>
                                <div className="col-span-2">
                                  <span className="text-slate-500">
                                    Doble participación:
                                  </span>{" "}
                                  <span className="font-semibold text-slate-800">
                                    {cat.permite_doble_participacion
                                      ? "Permitida"
                                      : "No permitida"}
                                  </span>
                                </div>
                              </div>

                              <div className="grid grid-cols-2 gap-2">
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  onClick={() =>
                                    abrirEditarCategoria(torneo, cat)
                                  }
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                  Editar
                                </Button>
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  disabled={eliminandoCategoriaId === cat.id}
                                  onClick={() =>
                                    handleEliminarCategoria(torneo, cat)
                                  }
                                  className="text-rose-700 hover:bg-rose-50 hover:text-rose-800"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                  Eliminar
                                </Button>
                              </div>
                            </div>
                          ))}
                        </div>

                        {/* Vista escritorio: tabla de categorías */}
                        <div className="hidden overflow-x-auto rounded-lg border border-slate-200 md:block">
                          <table className="w-full text-left text-sm">
                            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-600">
                              <tr>
                                <th className="px-3.5 py-3">Categoría</th>
                                <th className="px-3.5 py-3">Rama</th>
                                <th className="px-3.5 py-3">
                                  Años de nacimiento
                                </th>
                                <th className="px-3.5 py-3 text-center">
                                  Cupo jugadores
                                </th>
                                <th className="px-3.5 py-3 text-center">
                                  Máx. refuerzos
                                </th>
                                <th className="px-3.5 py-3">Doble part.</th>
                                <th className="px-3.5 py-3 text-right">
                                  Acciones
                                </th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-200 bg-white">
                              {torneo.categorias_torneo.map((cat) => (
                                <tr
                                  key={cat.id}
                                  className="hover:bg-slate-50/70"
                                >
                                  <td className="px-3.5 py-3 font-semibold text-slate-900">
                                    {cat.nombre}
                                  </td>
                                  <td className="px-3.5 py-3">
                                    <Badge
                                      variant={RAMA_BADGE_VARIANT[cat.rama]}
                                    >
                                      {RAMA_LABELS[cat.rama]}
                                    </Badge>
                                  </td>
                                  <td className="px-3.5 py-3 text-slate-600">
                                    {formatearRangoAnios(
                                      cat.anio_nacimiento_min,
                                      cat.anio_nacimiento_max
                                    )}
                                  </td>
                                  <td className="px-3.5 py-3 text-center font-medium text-slate-800">
                                    {cat.cupo_min_jugadores} –{" "}
                                    {cat.cupo_max_jugadores}
                                  </td>
                                  <td className="px-3.5 py-3 text-center font-medium text-slate-800">
                                    {cat.max_refuerzos}
                                  </td>
                                  <td className="px-3.5 py-3">
                                    <Badge
                                      variant={
                                        cat.permite_doble_participacion
                                          ? "success"
                                          : "secondary"
                                      }
                                    >
                                      {cat.permite_doble_participacion
                                        ? "Sí"
                                        : "No"}
                                    </Badge>
                                  </td>
                                  <td className="px-3.5 py-3">
                                    <div className="flex items-center justify-end gap-2">
                                      <Button
                                        type="button"
                                        variant="outline"
                                        size="sm"
                                        onClick={() =>
                                          abrirEditarCategoria(torneo, cat)
                                        }
                                      >
                                        <Pencil className="h-3.5 w-3.5" />
                                        Editar
                                      </Button>
                                      <Button
                                        type="button"
                                        variant="outline"
                                        size="sm"
                                        disabled={
                                          eliminandoCategoriaId === cat.id
                                        }
                                        onClick={() =>
                                          handleEliminarCategoria(torneo, cat)
                                        }
                                        className="text-rose-700 hover:bg-rose-50 hover:text-rose-800"
                                      >
                                        <Trash2 className="h-3.5 w-3.5" />
                                        Eliminar
                                      </Button>
                                    </div>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </>
                    )}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Modal Crear / Editar Torneo */}
      {torneoModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-torneo-titulo"
        >
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-[1px]"
            onClick={() => setTorneoModalOpen(false)}
          />
          <div className="relative z-10 max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-2xl bg-white p-6 shadow-xl sm:rounded-2xl">
            <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-4">
              <div>
                <h2
                  id="modal-torneo-titulo"
                  className="text-lg font-bold text-slate-900"
                >
                  {torneoForm.id ? "Editar torneo" : "Nuevo torneo"}
                </h2>
                <p className="text-xs text-slate-500">
                  Datos generales del campeonato oficial A.V.E.CH.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setTorneoModalOpen(false)}
                aria-label="Cerrar ventana"
                className="inline-flex h-11 w-11 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleGuardarTorneo} className="mt-4 space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="torneo-nombre">Nombre del torneo *</Label>
                <Input
                  id="torneo-nombre"
                  required
                  value={torneoForm.nombre}
                  onChange={(e) =>
                    setTorneoForm((prev) => ({
                      ...prev,
                      nombre: e.target.value,
                    }))
                  }
                  placeholder="Ej. Campeonato Estatal Juvenil 2026"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="torneo-sede">Sede</Label>
                <Input
                  id="torneo-sede"
                  value={torneoForm.sede}
                  onChange={(e) =>
                    setTorneoForm((prev) => ({ ...prev, sede: e.target.value }))
                  }
                  placeholder="Ej. Tuxtla Gutiérrez, Chiapas"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="torneo-inicio">Fecha de inicio *</Label>
                  <Input
                    id="torneo-inicio"
                    type="date"
                    required
                    value={torneoForm.fecha_inicio}
                    onChange={(e) =>
                      setTorneoForm((prev) => ({
                        ...prev,
                        fecha_inicio: e.target.value,
                      }))
                    }
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="torneo-fin">Fecha de fin</Label>
                  <Input
                    id="torneo-fin"
                    type="date"
                    value={torneoForm.fecha_fin}
                    onChange={(e) =>
                      setTorneoForm((prev) => ({
                        ...prev,
                        fecha_fin: e.target.value,
                      }))
                    }
                  />
                </div>
              </div>

              <label className="flex min-h-11 cursor-pointer items-start gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3">
                <input
                  type="checkbox"
                  checked={torneoForm.edicion_abierta}
                  onChange={(e) =>
                    setTorneoForm((prev) => ({
                      ...prev,
                      edicion_abierta: e.target.checked,
                    }))
                  }
                  className="mt-1 h-4 w-4 rounded border-slate-300 text-sky-600 focus:ring-sky-600"
                />
                <div className="text-sm">
                  <p className="font-semibold text-slate-900">
                    Edición de cédulas abierta
                  </p>
                  <p className="text-xs text-slate-600">
                    Si se desmarca, los entrenadores no podrán modificar cédulas
                    en este torneo.
                  </p>
                </div>
              </label>

              <label className="flex min-h-11 cursor-pointer items-start gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3">
                <input
                  type="checkbox"
                  checked={torneoForm.requiere_sired}
                  onChange={(e) =>
                    setTorneoForm((prev) => ({
                      ...prev,
                      requiere_sired: e.target.checked,
                    }))
                  }
                  className="mt-1 h-4 w-4 rounded border-slate-300 text-sky-600 focus:ring-sky-600"
                />
                <div className="text-sm">
                  <p className="font-semibold text-slate-900">
                    Requiere SIRED (Torneo federado)
                  </p>
                  <p className="text-xs text-slate-600">
                    Activo por defecto. Desmárcalo solo para torneos
                    promocionales o abiertos donde se permita generar cédula sin
                    folio SIRED.
                  </p>
                </div>
              </label>

              <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setTorneoModalOpen(false)}
                >
                  Cancelar
                </Button>
                <Button type="submit" disabled={guardandoTorneo}>
                  <CheckCircle2 className="h-4 w-4" />
                  {guardandoTorneo
                    ? "Guardando..."
                    : torneoForm.id
                      ? "Guardar cambios"
                      : "Crear torneo"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Crear / Editar Categoría */}
      {categoriaModalOpen && categoriaForm && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-categoria-titulo"
        >
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-[1px]"
            onClick={() => setCategoriaModalOpen(false)}
          />
          <div className="relative z-10 max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-2xl bg-white p-6 shadow-xl sm:rounded-2xl">
            <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-4">
              <div>
                <h2
                  id="modal-categoria-titulo"
                  className="text-lg font-bold text-slate-900"
                >
                  {categoriaForm.id ? "Editar categoría" : "Nueva categoría"}
                </h2>
                <p className="text-xs text-slate-500">
                  Torneo: {categoriaForm.torneo_nombre}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCategoriaModalOpen(false)}
                aria-label="Cerrar ventana"
                className="inline-flex h-11 w-11 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleGuardarCategoria} className="mt-4 space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="cat-nombre">Nombre de categoría *</Label>
                  <Input
                    id="cat-nombre"
                    required
                    value={categoriaForm.nombre}
                    onChange={(e) =>
                      setCategoriaForm((prev) =>
                        prev ? { ...prev, nombre: e.target.value } : prev
                      )
                    }
                    placeholder="Ej. Juvenil Menor, Libre"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="cat-rama">Rama *</Label>
                  <select
                    id="cat-rama"
                    value={categoriaForm.rama}
                    onChange={(e) =>
                      setCategoriaForm((prev) =>
                        prev
                          ? { ...prev, rama: e.target.value as RamaTorneo }
                          : prev
                      )
                    }
                    className="flex h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600"
                  >
                    <option value="FEMENIL">Femenil</option>
                    <option value="VARONIL">Varonil</option>
                    <option value="MIXTO">Mixto</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="cat-anio-min">Año nacimiento mín.</Label>
                  <Input
                    id="cat-anio-min"
                    type="number"
                    min={1940}
                    max={2035}
                    value={categoriaForm.anio_nacimiento_min}
                    onChange={(e) =>
                      setCategoriaForm((prev) =>
                        prev
                          ? { ...prev, anio_nacimiento_min: e.target.value }
                          : prev
                      )
                    }
                    placeholder="Ej. 2008"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="cat-anio-max">Año nacimiento máx.</Label>
                  <Input
                    id="cat-anio-max"
                    type="number"
                    min={1940}
                    max={2035}
                    value={categoriaForm.anio_nacimiento_max}
                    onChange={(e) =>
                      setCategoriaForm((prev) =>
                        prev
                          ? { ...prev, anio_nacimiento_max: e.target.value }
                          : prev
                      )
                    }
                    placeholder="Ej. 2010"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div className="space-y-1.5">
                  <Label htmlFor="cat-cupo-min">Cupo mín. *</Label>
                  <Input
                    id="cat-cupo-min"
                    type="number"
                    required
                    min={1}
                    max={20}
                    value={categoriaForm.cupo_min_jugadores}
                    onChange={(e) =>
                      setCategoriaForm((prev) =>
                        prev
                          ? { ...prev, cupo_min_jugadores: e.target.value }
                          : prev
                      )
                    }
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="cat-cupo-max">Cupo máx. *</Label>
                  <Input
                    id="cat-cupo-max"
                    type="number"
                    required
                    min={1}
                    max={20}
                    value={categoriaForm.cupo_max_jugadores}
                    onChange={(e) =>
                      setCategoriaForm((prev) =>
                        prev
                          ? { ...prev, cupo_max_jugadores: e.target.value }
                          : prev
                      )
                    }
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="cat-refuerzos">Máx. refuerzos *</Label>
                  <Input
                    id="cat-refuerzos"
                    type="number"
                    required
                    min={0}
                    max={20}
                    value={categoriaForm.max_refuerzos}
                    onChange={(e) =>
                      setCategoriaForm((prev) =>
                        prev
                          ? { ...prev, max_refuerzos: e.target.value }
                          : prev
                      )
                    }
                  />
                </div>
              </div>

              <label className="flex min-h-11 cursor-pointer items-start gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3">
                <input
                  type="checkbox"
                  checked={categoriaForm.permite_doble_participacion}
                  onChange={(e) =>
                    setCategoriaForm((prev) =>
                      prev
                        ? {
                            ...prev,
                            permite_doble_participacion: e.target.checked,
                          }
                        : prev
                    )
                  }
                  className="mt-1 h-4 w-4 rounded border-slate-300 text-sky-600 focus:ring-sky-600"
                />
                <div className="text-sm">
                  <p className="font-semibold text-slate-900">
                    Permitir doble participación
                  </p>
                  <p className="text-xs text-slate-600">
                    Habilítalo únicamente en categoría Libre autorizada por la
                    asociación.
                  </p>
                </div>
              </label>

              <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setCategoriaModalOpen(false)}
                >
                  Cancelar
                </Button>
                <Button type="submit" disabled={guardandoCategoria}>
                  <CheckCircle2 className="h-4 w-4" />
                  {guardandoCategoria
                    ? "Guardando..."
                    : categoriaForm.id
                      ? "Guardar cambios"
                      : "Agregar categoría"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
