"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Building2,
  CheckCircle2,
  MapPin,
  Pencil,
  Plus,
  Power,
  Search,
  Shield,
  User,
  X,
} from "lucide-react";
import { toast } from "sonner";
import {
  actualizarClubAction,
  actualizarLigaAction,
  crearClubAction,
  crearLigaAction,
  toggleClubActivoAction,
  toggleLigaActivaAction,
  type ClubRow,
  type LigaRow,
} from "@/lib/actions/catalogos";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

type TabCatalogo = "ligas" | "clubes";
type FiltroEstado = "todos" | "activos" | "inactivos";

interface CatalogosManagerProps {
  ligasIniciales: LigaRow[];
  clubesIniciales: ClubRow[];
  errorCarga: string | null;
}

interface LigaFormState {
  id: string | null;
  nombre: string;
  municipio: string;
  presidente_nombre: string;
}

interface ClubFormState {
  id: string | null;
  nombre: string;
  liga_id: string;
  ciudad: string;
}

const EMPTY_LIGA_FORM: LigaFormState = {
  id: null,
  nombre: "",
  municipio: "",
  presidente_nombre: "",
};

const EMPTY_CLUB_FORM: ClubFormState = {
  id: null,
  nombre: "",
  liga_id: "",
  ciudad: "",
};

export function CatalogosManager({
  ligasIniciales,
  clubesIniciales,
  errorCarga,
}: CatalogosManagerProps) {
  const [tab, setTab] = useState<TabCatalogo>("ligas");
  const [ligas, setLigas] = useState<LigaRow[]>(ligasIniciales);
  const [clubes, setClubes] = useState<ClubRow[]>(clubesIniciales);

  const [busqueda, setBusqueda] = useState("");
  const [filtroEstado, setFiltroEstado] = useState<FiltroEstado>("todos");
  const [filtroLigaClub, setFiltroLigaClub] = useState<string>("todas");

  // Modal Liga
  const [ligaModalOpen, setLigaModalOpen] = useState(false);
  const [ligaForm, setLigaForm] = useState<LigaFormState>(EMPTY_LIGA_FORM);
  const [guardandoLiga, setGuardandoLiga] = useState(false);
  const [togglingLigaId, setTogglingLigaId] = useState<string | null>(null);

  // Modal Club
  const [clubModalOpen, setClubModalOpen] = useState(false);
  const [clubForm, setClubForm] = useState<ClubFormState>(EMPTY_CLUB_FORM);
  const [guardandoClub, setGuardandoClub] = useState(false);
  const [togglingClubId, setTogglingClubId] = useState<string | null>(null);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setLigaModalOpen(false);
        setClubModalOpen(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  const mapaLigas = useMemo(() => {
    const map = new Map<string, LigaRow>();
    for (const liga of ligas) {
      map.set(liga.id, liga);
    }
    return map;
  }, [ligas]);

  const conteoClubesPorLiga = useMemo(() => {
    const counts = new Map<string, number>();
    for (const club of clubes) {
      if (club.liga_id) {
        counts.set(club.liga_id, (counts.get(club.liga_id) ?? 0) + 1);
      }
    }
    return counts;
  }, [clubes]);

  const ligasFiltradas = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    return ligas.filter((liga) => {
      if (filtroEstado === "activos" && !liga.activa) return false;
      if (filtroEstado === "inactivos" && liga.activa) return false;
      if (!q) return true;
      return (
        liga.nombre.toLowerCase().includes(q) ||
        (liga.municipio ?? "").toLowerCase().includes(q) ||
        (liga.presidente_nombre ?? "").toLowerCase().includes(q)
      );
    });
  }, [ligas, busqueda, filtroEstado]);

  const clubesFiltrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    return clubes.filter((club) => {
      if (filtroEstado === "activos" && !club.activo) return false;
      if (filtroEstado === "inactivos" && club.activo) return false;
      if (filtroLigaClub === "sin_liga" && club.liga_id !== null) return false;
      if (
        filtroLigaClub !== "todas" &&
        filtroLigaClub !== "sin_liga" &&
        club.liga_id !== filtroLigaClub
      ) {
        return false;
      }
      if (!q) return true;
      const ligaNombre = club.liga_id
        ? (mapaLigas.get(club.liga_id)?.nombre ?? "")
        : "";
      return (
        club.nombre.toLowerCase().includes(q) ||
        (club.ciudad ?? "").toLowerCase().includes(q) ||
        ligaNombre.toLowerCase().includes(q)
      );
    });
  }, [clubes, busqueda, filtroEstado, filtroLigaClub, mapaLigas]);

  // Handlers Liga
  const abrirNuevaLiga = () => {
    setLigaForm(EMPTY_LIGA_FORM);
    setLigaModalOpen(true);
  };

  const abrirEditarLiga = (liga: LigaRow) => {
    setLigaForm({
      id: liga.id,
      nombre: liga.nombre,
      municipio: liga.municipio ?? "",
      presidente_nombre: liga.presidente_nombre ?? "",
    });
    setLigaModalOpen(true);
  };

  const handleGuardarLiga = async (e: React.FormEvent) => {
    e.preventDefault();
    setGuardandoLiga(true);
    try {
      const payload = {
        nombre: ligaForm.nombre,
        municipio: ligaForm.municipio || null,
        presidente_nombre: ligaForm.presidente_nombre || null,
      };

      const res = ligaForm.id
        ? await actualizarLigaAction({ id: ligaForm.id, ...payload })
        : await crearLigaAction(payload);

      if (!res.ok || !res.data) {
        toast.error(res.error ?? "No se pudo guardar la liga.");
        return;
      }

      const guardada = res.data;
      setLigas((prev) => {
        const next = ligaForm.id
          ? prev.map((item) => (item.id === guardada.id ? guardada : item))
          : [...prev, guardada];
        return next.sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
      });

      toast.success(
        ligaForm.id
          ? `Liga "${guardada.nombre}" actualizada.`
          : `Liga "${guardada.nombre}" creada correctamente.`
      );
      setLigaModalOpen(false);
    } finally {
      setGuardandoLiga(false);
    }
  };

  const handleToggleLiga = async (liga: LigaRow) => {
    setTogglingLigaId(liga.id);
    try {
      const nuevoEstado = !liga.activa;
      const res = await toggleLigaActivaAction({
        id: liga.id,
        activa: nuevoEstado,
      });

      if (!res.ok || !res.data) {
        toast.error(res.error ?? "No se pudo cambiar el estado de la liga.");
        return;
      }

      const actualizada = res.data;
      setLigas((prev) =>
        prev.map((item) => (item.id === actualizada.id ? actualizada : item))
      );
      toast.success(
        nuevoEstado
          ? `Liga "${actualizada.nombre}" activada.`
          : `Liga "${actualizada.nombre}" desactivada.`
      );
    } finally {
      setTogglingLigaId(null);
    }
  };

  // Handlers Club
  const abrirNuevoClub = () => {
    setClubForm(EMPTY_CLUB_FORM);
    setClubModalOpen(true);
  };

  const abrirEditarClub = (club: ClubRow) => {
    setClubForm({
      id: club.id,
      nombre: club.nombre,
      liga_id: club.liga_id ?? "",
      ciudad: club.ciudad ?? "",
    });
    setClubModalOpen(true);
  };

  const handleGuardarClub = async (e: React.FormEvent) => {
    e.preventDefault();
    setGuardandoClub(true);
    try {
      const payload = {
        nombre: clubForm.nombre,
        liga_id: clubForm.liga_id || null,
        ciudad: clubForm.ciudad || null,
      };

      const res = clubForm.id
        ? await actualizarClubAction({ id: clubForm.id, ...payload })
        : await crearClubAction(payload);

      if (!res.ok || !res.data) {
        toast.error(res.error ?? "No se pudo guardar el club.");
        return;
      }

      const guardado = res.data;
      setClubes((prev) => {
        const next = clubForm.id
          ? prev.map((item) => (item.id === guardado.id ? guardado : item))
          : [...prev, guardado];
        return next.sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
      });

      toast.success(
        clubForm.id
          ? `Club "${guardado.nombre}" actualizado.`
          : `Club "${guardado.nombre}" creado correctamente.`
      );
      setClubModalOpen(false);
    } finally {
      setGuardandoClub(false);
    }
  };

  const handleToggleClub = async (club: ClubRow) => {
    setTogglingClubId(club.id);
    try {
      const nuevoEstado = !club.activo;
      const res = await toggleClubActivoAction({
        id: club.id,
        activo: nuevoEstado,
      });

      if (!res.ok || !res.data) {
        toast.error(res.error ?? "No se pudo cambiar el estado del club.");
        return;
      }

      const actualizado = res.data;
      setClubes((prev) =>
        prev.map((item) => (item.id === actualizado.id ? actualizado : item))
      );
      toast.success(
        nuevoEstado
          ? `Club "${actualizado.nombre}" activado.`
          : `Club "${actualizado.nombre}" desactivado.`
      );
    } finally {
      setTogglingClubId(null);
    }
  };

  const ligasActivasCount = ligas.filter((l) => l.activa).length;
  const clubesActivosCount = clubes.filter((c) => c.activo).length;

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      {/* Encabezado */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Catálogos Maestros
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Administra las ligas afiliadas y los clubes registrados en A.V.E.CH.
          </p>
        </div>

        <Button
          type="button"
          onClick={tab === "ligas" ? abrirNuevaLiga : abrirNuevoClub}
          className="w-full sm:w-auto"
        >
          <Plus className="h-4 w-4" />
          {tab === "ligas" ? "Nueva liga" : "Nuevo club"}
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

      {/* Pestañas */}
      <div
        role="tablist"
        aria-label="Secciones de catálogos"
        className="grid grid-cols-2 gap-2 rounded-xl border border-slate-200 bg-white p-1.5 sm:inline-grid sm:w-auto"
      >
        <button
          type="button"
          role="tab"
          aria-selected={tab === "ligas"}
          onClick={() => {
            setTab("ligas");
            setBusqueda("");
            setFiltroEstado("todos");
          }}
          className={cn(
            "inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition-colors",
            tab === "ligas"
              ? "bg-sky-600 text-white shadow-xs"
              : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
          )}
        >
          <Building2 className="h-4 w-4" />
          <span>Ligas</span>
          <span
            className={cn(
              "rounded-full px-2 py-0.5 text-xs",
              tab === "ligas"
                ? "bg-sky-500/40 text-white"
                : "bg-slate-100 text-slate-700"
            )}
          >
            {ligasActivasCount}/{ligas.length}
          </span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={tab === "clubes"}
          onClick={() => {
            setTab("clubes");
            setBusqueda("");
            setFiltroEstado("todos");
          }}
          className={cn(
            "inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition-colors",
            tab === "clubes"
              ? "bg-sky-600 text-white shadow-xs"
              : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
          )}
        >
          <Shield className="h-4 w-4" />
          <span>Clubes</span>
          <span
            className={cn(
              "rounded-full px-2 py-0.5 text-xs",
              tab === "clubes"
                ? "bg-sky-500/40 text-white"
                : "bg-slate-100 text-slate-700"
            )}
          >
            {clubesActivosCount}/{clubes.length}
          </span>
        </button>
      </div>

      {/* Filtros */}
      <Card>
        <CardContent className="pt-5">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
            <div className="relative md:col-span-6">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
                placeholder={
                  tab === "ligas"
                    ? "Buscar por nombre, municipio o presidente..."
                    : "Buscar por club, ciudad o liga..."
                }
                aria-label="Buscar en catálogo"
                className="pl-9"
              />
            </div>

            <div className="md:col-span-3">
              <select
                value={filtroEstado}
                onChange={(e) => setFiltroEstado(e.target.value as FiltroEstado)}
                aria-label="Filtrar por estado"
                className="flex h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600"
              >
                <option value="todos">Todos los estados</option>
                <option value="activos">Solo activos</option>
                <option value="inactivos">Solo inactivos</option>
              </select>
            </div>

            {tab === "clubes" && (
              <div className="md:col-span-3">
                <select
                  value={filtroLigaClub}
                  onChange={(e) => setFiltroLigaClub(e.target.value)}
                  aria-label="Filtrar clubes por liga"
                  className="flex h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600"
                >
                  <option value="todas">Todas las ligas</option>
                  <option value="sin_liga">Sin liga asignada</option>
                  {ligas.map((liga) => (
                    <option key={liga.id} value={liga.id}>
                      {liga.nombre}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Contenido Pestaña LIGAS */}
      {tab === "ligas" && (
        <section aria-label="Listado de ligas" className="space-y-4">
          {ligasFiltradas.length === 0 ? (
            <Card>
              <CardContent className="flex flex-col items-center justify-center py-12 text-center">
                <Building2 className="h-10 w-10 text-slate-300" />
                <p className="mt-3 text-base font-semibold text-slate-800">
                  No se encontraron ligas
                </p>
                <p className="mt-1 max-w-md text-sm text-slate-500">
                  {ligas.length === 0
                    ? "Registra la primera liga afiliada para vincular clubes y atletas."
                    : "Prueba ajustando los filtros o el texto de búsqueda."}
                </p>
                {ligas.length === 0 && (
                  <Button
                    type="button"
                    onClick={abrirNuevaLiga}
                    className="mt-4"
                  >
                    <Plus className="h-4 w-4" />
                    Crear primera liga
                  </Button>
                )}
              </CardContent>
            </Card>
          ) : (
            <>
              {/* Vista móvil: tarjetas apiladas */}
              <div className="grid grid-cols-1 gap-3 md:hidden">
                {ligasFiltradas.map((liga) => (
                  <Card key={liga.id}>
                    <CardHeader className="pb-3">
                      <div className="flex items-start justify-between gap-2">
                        <CardTitle className="text-base">{liga.nombre}</CardTitle>
                        <Badge variant={liga.activa ? "success" : "secondary"}>
                          {liga.activa ? "Activa" : "Inactiva"}
                        </Badge>
                      </div>
                    </CardHeader>
                    <CardContent className="space-y-3 pt-0 text-sm text-slate-600">
                      <div className="space-y-1.5">
                        <p className="flex items-center gap-2">
                          <MapPin className="h-4 w-4 shrink-0 text-slate-400" />
                          <span>{liga.municipio || "Municipio no especificado"}</span>
                        </p>
                        <p className="flex items-center gap-2">
                          <User className="h-4 w-4 shrink-0 text-slate-400" />
                          <span>
                            {liga.presidente_nombre || "Presidente sin capturar"}
                          </span>
                        </p>
                        <p className="flex items-center gap-2">
                          <Shield className="h-4 w-4 shrink-0 text-slate-400" />
                          <span>
                            {conteoClubesPorLiga.get(liga.id) ?? 0} club(es)
                            vinculados
                          </span>
                        </p>
                      </div>

                      <div className="grid grid-cols-2 gap-2 pt-2">
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => abrirEditarLiga(liga)}
                        >
                          <Pencil className="h-4 w-4" />
                          Editar
                        </Button>
                        <Button
                          type="button"
                          variant={liga.activa ? "secondary" : "default"}
                          disabled={togglingLigaId === liga.id}
                          onClick={() => handleToggleLiga(liga)}
                        >
                          <Power className="h-4 w-4" />
                          {liga.activa ? "Desactivar" : "Activar"}
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>

              {/* Vista escritorio: tabla */}
              <Card className="hidden overflow-hidden md:block">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-600">
                      <tr>
                        <th className="px-4 py-3.5">Liga</th>
                        <th className="px-4 py-3.5">Municipio</th>
                        <th className="px-4 py-3.5">Presidente de Liga</th>
                        <th className="px-4 py-3.5 text-center">Clubes</th>
                        <th className="px-4 py-3.5">Estado</th>
                        <th className="px-4 py-3.5 text-right">Acciones</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 bg-white">
                      {ligasFiltradas.map((liga) => (
                        <tr key={liga.id} className="hover:bg-slate-50/70">
                          <td className="px-4 py-3.5 font-semibold text-slate-900">
                            {liga.nombre}
                          </td>
                          <td className="px-4 py-3.5 text-slate-600">
                            {liga.municipio || "—"}
                          </td>
                          <td className="px-4 py-3.5 text-slate-600">
                            {liga.presidente_nombre || "—"}
                          </td>
                          <td className="px-4 py-3.5 text-center font-medium text-slate-700">
                            {conteoClubesPorLiga.get(liga.id) ?? 0}
                          </td>
                          <td className="px-4 py-3.5">
                            <Badge
                              variant={liga.activa ? "success" : "secondary"}
                            >
                              {liga.activa ? "Activa" : "Inactiva"}
                            </Badge>
                          </td>
                          <td className="px-4 py-3.5">
                            <div className="flex items-center justify-end gap-2">
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => abrirEditarLiga(liga)}
                              >
                                <Pencil className="h-3.5 w-3.5" />
                                Editar
                              </Button>
                              <Button
                                type="button"
                                variant={liga.activa ? "secondary" : "default"}
                                size="sm"
                                disabled={togglingLigaId === liga.id}
                                onClick={() => handleToggleLiga(liga)}
                              >
                                <Power className="h-3.5 w-3.5" />
                                {liga.activa ? "Desactivar" : "Activar"}
                              </Button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Card>
            </>
          )}
        </section>
      )}

      {/* Contenido Pestaña CLUBES */}
      {tab === "clubes" && (
        <section aria-label="Listado de clubes" className="space-y-4">
          {clubesFiltrados.length === 0 ? (
            <Card>
              <CardContent className="flex flex-col items-center justify-center py-12 text-center">
                <Shield className="h-10 w-10 text-slate-300" />
                <p className="mt-3 text-base font-semibold text-slate-800">
                  No se encontraron clubes
                </p>
                <p className="mt-1 max-w-md text-sm text-slate-500">
                  {clubes.length === 0
                    ? "Registra el primer club y vincúlalo a su liga correspondiente."
                    : "Prueba ajustando los filtros o el texto de búsqueda."}
                </p>
                {clubes.length === 0 && (
                  <Button
                    type="button"
                    onClick={abrirNuevoClub}
                    className="mt-4"
                  >
                    <Plus className="h-4 w-4" />
                    Crear primer club
                  </Button>
                )}
              </CardContent>
            </Card>
          ) : (
            <>
              {/* Vista móvil: tarjetas apiladas */}
              <div className="grid grid-cols-1 gap-3 md:hidden">
                {clubesFiltrados.map((club) => {
                  const liga = club.liga_id
                    ? mapaLigas.get(club.liga_id)
                    : undefined;
                  return (
                    <Card key={club.id}>
                      <CardHeader className="pb-3">
                        <div className="flex items-start justify-between gap-2">
                          <CardTitle className="text-base">
                            {club.nombre}
                          </CardTitle>
                          <Badge variant={club.activo ? "success" : "secondary"}>
                            {club.activo ? "Activo" : "Inactivo"}
                          </Badge>
                        </div>
                      </CardHeader>
                      <CardContent className="space-y-3 pt-0 text-sm text-slate-600">
                        <div className="space-y-1.5">
                          <p className="flex items-center gap-2">
                            <Building2 className="h-4 w-4 shrink-0 text-slate-400" />
                            <span>
                              {liga ? liga.nombre : "Sin liga vinculada"}
                            </span>
                          </p>
                          <p className="flex items-center gap-2">
                            <MapPin className="h-4 w-4 shrink-0 text-slate-400" />
                            <span>{club.ciudad || "Ciudad no especificada"}</span>
                          </p>
                        </div>

                        <div className="grid grid-cols-2 gap-2 pt-2">
                          <Button
                            type="button"
                            variant="outline"
                            onClick={() => abrirEditarClub(club)}
                          >
                            <Pencil className="h-4 w-4" />
                            Editar
                          </Button>
                          <Button
                            type="button"
                            variant={club.activo ? "secondary" : "default"}
                            disabled={togglingClubId === club.id}
                            onClick={() => handleToggleClub(club)}
                          >
                            <Power className="h-4 w-4" />
                            {club.activo ? "Desactivar" : "Activar"}
                          </Button>
                        </div>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>

              {/* Vista escritorio: tabla */}
              <Card className="hidden overflow-hidden md:block">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-600">
                      <tr>
                        <th className="px-4 py-3.5">Club</th>
                        <th className="px-4 py-3.5">Liga vinculada</th>
                        <th className="px-4 py-3.5">Ciudad</th>
                        <th className="px-4 py-3.5">Estado</th>
                        <th className="px-4 py-3.5 text-right">Acciones</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 bg-white">
                      {clubesFiltrados.map((club) => {
                        const liga = club.liga_id
                          ? mapaLigas.get(club.liga_id)
                          : undefined;
                        return (
                          <tr key={club.id} className="hover:bg-slate-50/70">
                            <td className="px-4 py-3.5 font-semibold text-slate-900">
                              {club.nombre}
                            </td>
                            <td className="px-4 py-3.5 text-slate-600">
                              {liga ? (
                                <span className="inline-flex items-center gap-1.5">
                                  <span>{liga.nombre}</span>
                                  {!liga.activa && (
                                    <Badge variant="warning">Liga inactiva</Badge>
                                  )}
                                </span>
                              ) : (
                                <span className="text-slate-400">
                                  Sin liga asignada
                                </span>
                              )}
                            </td>
                            <td className="px-4 py-3.5 text-slate-600">
                              {club.ciudad || "—"}
                            </td>
                            <td className="px-4 py-3.5">
                              <Badge
                                variant={club.activo ? "success" : "secondary"}
                              >
                                {club.activo ? "Activo" : "Inactivo"}
                              </Badge>
                            </td>
                            <td className="px-4 py-3.5">
                              <div className="flex items-center justify-end gap-2">
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  onClick={() => abrirEditarClub(club)}
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                  Editar
                                </Button>
                                <Button
                                  type="button"
                                  variant={club.activo ? "secondary" : "default"}
                                  size="sm"
                                  disabled={togglingClubId === club.id}
                                  onClick={() => handleToggleClub(club)}
                                >
                                  <Power className="h-3.5 w-3.5" />
                                  {club.activo ? "Desactivar" : "Activar"}
                                </Button>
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
        </section>
      )}

      {/* Modal Crear / Editar Liga */}
      {ligaModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-liga-titulo"
        >
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-[1px]"
            onClick={() => setLigaModalOpen(false)}
          />
          <div className="relative z-10 w-full max-w-lg rounded-t-2xl bg-white p-6 shadow-xl sm:rounded-2xl">
            <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-4">
              <div>
                <h2
                  id="modal-liga-titulo"
                  className="text-lg font-bold text-slate-900"
                >
                  {ligaForm.id ? "Editar liga" : "Nueva liga"}
                </h2>
                <p className="text-xs text-slate-500">
                  Información oficial usada en padrón, clubes y cédulas.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setLigaModalOpen(false)}
                aria-label="Cerrar ventana"
                className="inline-flex h-11 w-11 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleGuardarLiga} className="mt-4 space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="liga-nombre">Nombre de la liga *</Label>
                <Input
                  id="liga-nombre"
                  required
                  value={ligaForm.nombre}
                  onChange={(e) =>
                    setLigaForm((prev) => ({ ...prev, nombre: e.target.value }))
                  }
                  placeholder="Ej. Liga Municipal de Tuxtla Gutiérrez"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="liga-municipio">Municipio</Label>
                <Input
                  id="liga-municipio"
                  value={ligaForm.municipio}
                  onChange={(e) =>
                    setLigaForm((prev) => ({
                      ...prev,
                      municipio: e.target.value,
                    }))
                  }
                  placeholder="Ej. Tuxtla Gutiérrez"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="liga-presidente">Nombre del Presidente</Label>
                <Input
                  id="liga-presidente"
                  value={ligaForm.presidente_nombre}
                  onChange={(e) =>
                    setLigaForm((prev) => ({
                      ...prev,
                      presidente_nombre: e.target.value,
                    }))
                  }
                  placeholder="Nombre para firma en cédulas oficiales"
                />
              </div>

              <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setLigaModalOpen(false)}
                >
                  Cancelar
                </Button>
                <Button type="submit" disabled={guardandoLiga}>
                  <CheckCircle2 className="h-4 w-4" />
                  {guardandoLiga
                    ? "Guardando..."
                    : ligaForm.id
                      ? "Guardar cambios"
                      : "Crear liga"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Crear / Editar Club */}
      {clubModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-club-titulo"
        >
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-[1px]"
            onClick={() => setClubModalOpen(false)}
          />
          <div className="relative z-10 w-full max-w-lg rounded-t-2xl bg-white p-6 shadow-xl sm:rounded-2xl">
            <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-4">
              <div>
                <h2
                  id="modal-club-titulo"
                  className="text-lg font-bold text-slate-900"
                >
                  {clubForm.id ? "Editar club" : "Nuevo club"}
                </h2>
                <p className="text-xs text-slate-500">
                  Vincula cada club a su liga correspondiente.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setClubModalOpen(false)}
                aria-label="Cerrar ventana"
                className="inline-flex h-11 w-11 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleGuardarClub} className="mt-4 space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="club-nombre">Nombre del club *</Label>
                <Input
                  id="club-nombre"
                  required
                  value={clubForm.nombre}
                  onChange={(e) =>
                    setClubForm((prev) => ({ ...prev, nombre: e.target.value }))
                  }
                  placeholder="Ej. Club Jaguares Voleibol"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="club-liga">Liga afiliada</Label>
                <select
                  id="club-liga"
                  value={clubForm.liga_id}
                  onChange={(e) =>
                    setClubForm((prev) => ({ ...prev, liga_id: e.target.value }))
                  }
                  className="flex h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600"
                >
                  <option value="">Sin liga asignada</option>
                  {ligas.map((liga) => (
                    <option key={liga.id} value={liga.id}>
                      {liga.nombre}
                      {!liga.activa ? " (Inactiva)" : ""}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="club-ciudad">Ciudad / Localidad</Label>
                <Input
                  id="club-ciudad"
                  value={clubForm.ciudad}
                  onChange={(e) =>
                    setClubForm((prev) => ({ ...prev, ciudad: e.target.value }))
                  }
                  placeholder="Ej. San Cristóbal de Las Casas"
                />
              </div>

              <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setClubModalOpen(false)}
                >
                  Cancelar
                </Button>
                <Button type="submit" disabled={guardandoClub}>
                  <CheckCircle2 className="h-4 w-4" />
                  {guardandoClub
                    ? "Guardando..."
                    : clubForm.id
                      ? "Guardar cambios"
                      : "Crear club"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
