"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  CheckCircle2,
  Filter,
  Loader2,
  Save,
  Search,
  X,
} from "lucide-react";
import { toast } from "sonner";
import {
  asignarFolioSiredAction,
  type PersonaPendienteSiredRow,
} from "@/lib/actions/sired-pendientes";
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

interface SiredPendientesManagerProps {
  personasIniciales: PersonaPendienteSiredRow[];
  errorCarga: string | null;
}

const SIN_LIGA_KEY = "__SIN_LIGA__";
const FOLIO_REGEX = /^[A-Za-z0-9-]+$/;

function normalizarTexto(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function obtenerNombreCompleto(persona: PersonaPendienteSiredRow): string {
  return [persona.nombres, persona.apellido_paterno, persona.apellido_materno]
    .filter(Boolean)
    .join(" ");
}

function obtenerEtiquetaLiga(persona: PersonaPendienteSiredRow): string | null {
  const nombre = persona.liga_nombre?.trim() || persona.liga_origen_texto?.trim();
  return nombre && nombre.length > 0 ? nombre : null;
}

function formatearFechaCorta(fechaIso: string): string {
  if (!fechaIso) return "—";
  const partes = fechaIso.split("-");
  if (partes.length !== 3) return fechaIso;
  return `${partes[2]}/${partes[1]}/${partes[0]}`;
}

export function SiredPendientesManager({
  personasIniciales,
  errorCarga,
}: SiredPendientesManagerProps) {
  const router = useRouter();
  const [personas, setPersonas] =
    useState<PersonaPendienteSiredRow[]>(personasIniciales);
  const [busqueda, setBusqueda] = useState("");
  const [filtroLiga, setFiltroLiga] = useState("TODAS");
  const [foliosDraft, setFoliosDraft] = useState<Record<string, string>>({});
  const [erroresFila, setErroresFila] = useState<Record<string, string>>({});
  const [guardandoIds, setGuardandoIds] = useState<Record<string, boolean>>({});

  const opcionesLiga = useMemo(() => {
    const mapa = new Map<string, number>();
    let sinLiga = 0;

    for (const persona of personas) {
      const liga = obtenerEtiquetaLiga(persona);
      if (!liga) {
        sinLiga += 1;
      } else {
        mapa.set(liga, (mapa.get(liga) ?? 0) + 1);
      }
    }

    const ordenadas = Array.from(mapa.entries()).sort((a, b) =>
      a[0].localeCompare(b[0], "es-MX")
    );

    return { ordenadas, sinLiga };
  }, [personas]);

  const personasFiltradas = useMemo(() => {
    const q = normalizarTexto(busqueda);

    return personas.filter((persona) => {
      const liga = obtenerEtiquetaLiga(persona);

      if (filtroLiga === SIN_LIGA_KEY && liga !== null) {
        return false;
      }
      if (
        filtroLiga !== "TODAS" &&
        filtroLiga !== SIN_LIGA_KEY &&
        liga !== filtroLiga
      ) {
        return false;
      }

      if (!q) return true;

      const nombreCompleto = normalizarTexto(obtenerNombreCompleto(persona));
      const curpNorm = normalizarTexto(persona.curp);
      const ligaNorm = normalizarTexto(liga ?? "");

      return (
        nombreCompleto.includes(q) ||
        curpNorm.includes(q) ||
        ligaNorm.includes(q)
      );
    });
  }, [personas, busqueda, filtroLiga]);

  const actualizarDraft = (personaId: string, valor: string) => {
    setFoliosDraft((prev) => ({ ...prev, [personaId]: valor }));
    if (erroresFila[personaId]) {
      setErroresFila((prev) => {
        const next = { ...prev };
        delete next[personaId];
        return next;
      });
    }
  };

  const guardarFolio = async (persona: PersonaPendienteSiredRow) => {
    const valorLimpio = (foliosDraft[persona.id] ?? "").trim().toUpperCase();

    if (valorLimpio.length < 4) {
      setErroresFila((prev) => ({
        ...prev,
        [persona.id]: "Ingresa al menos 4 caracteres.",
      }));
      return;
    }

    if (valorLimpio.length > 30 || !FOLIO_REGEX.test(valorLimpio)) {
      setErroresFila((prev) => ({
        ...prev,
        [persona.id]: "Solo letras, números y guiones (sin espacios).",
      }));
      return;
    }

    setGuardandoIds((prev) => ({ ...prev, [persona.id]: true }));
    setErroresFila((prev) => {
      const next = { ...prev };
      delete next[persona.id];
      return next;
    });

    try {
      const res = await asignarFolioSiredAction({
        persona_id: persona.id,
        folio_sired: valorLimpio,
      });

      if (!res.ok || !res.data) {
        const mensaje =
          res.error ?? "No se pudo asignar el folio SIRED en este momento.";
        setErroresFila((prev) => ({ ...prev, [persona.id]: mensaje }));
        toast.error(mensaje);
        return;
      }

      setPersonas((prev) => prev.filter((item) => item.id !== persona.id));
      setFoliosDraft((prev) => {
        const next = { ...prev };
        delete next[persona.id];
        return next;
      });

      toast.success(
        `Folio SIRED ${res.data.folio_sired} asignado a ${obtenerNombreCompleto(persona)}.`
      );
      router.refresh();
    } catch {
      toast.error("Ocurrió un error de conexión al guardar el folio SIRED.");
    } finally {
      setGuardandoIds((prev) => {
        const next = { ...prev };
        delete next[persona.id];
        return next;
      });
    }
  };

  const limpiarFiltros = () => {
    setBusqueda("");
    setFiltroLiga("TODAS");
  };

  const hayFiltrosActivos = busqueda.trim().length > 0 || filtroLiga !== "TODAS";

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Bandeja de Pendientes SIRED
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Atletas y oficiales registrados sin folio SIRED. Captura el folio en
            línea para actualizar el padrón al instante.
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <Badge
            variant={personas.length > 0 ? "warning" : "success"}
            className="px-3 py-1 text-xs"
          >
            {personas.length.toLocaleString("es-MX")}{" "}
            {personas.length === 1 ? "pendiente" : "pendientes"}
          </Badge>
        </div>
      </div>

      {errorCarga && (
        <div
          role="alert"
          className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900"
        >
          {errorCarga}
        </div>
      )}

      <Card>
        <CardHeader className="pb-4">
          <CardTitle className="text-base">Filtros de búsqueda</CardTitle>
          <CardDescription>
            Ubica rápidamente a los atletas por nombre, CURP o liga de origen.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
            <div className="space-y-1.5 md:col-span-6">
              <Label htmlFor="busqueda-sired">Buscar por nombre o CURP</Label>
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <Input
                  id="busqueda-sired"
                  type="search"
                  value={busqueda}
                  onChange={(e) => setBusqueda(e.target.value)}
                  placeholder="Ej. GARCIA LOPEZ o CURP de 18 caracteres..."
                  className="pl-9"
                />
              </div>
            </div>

            <div className="space-y-1.5 md:col-span-4">
              <Label htmlFor="filtro-liga-sired">Filtrar por liga</Label>
              <div className="relative">
                <Filter className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <select
                  id="filtro-liga-sired"
                  value={filtroLiga}
                  onChange={(e) => setFiltroLiga(e.target.value)}
                  className="flex min-h-11 w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600 focus-visible:ring-offset-1"
                >
                  <option value="TODAS">
                    Todas las ligas ({personas.length})
                  </option>
                  {opcionesLiga.ordenadas.map(([liga, conteo]) => (
                    <option key={liga} value={liga}>
                      {liga} ({conteo})
                    </option>
                  ))}
                  {opcionesLiga.sinLiga > 0 && (
                    <option value={SIN_LIGA_KEY}>
                      Sin liga registrada ({opcionesLiga.sinLiga})
                    </option>
                  )}
                </select>
              </div>
            </div>

            <div className="flex items-end md:col-span-2">
              <Button
                type="button"
                variant="outline"
                onClick={limpiarFiltros}
                disabled={!hayFiltrosActivos}
                className="w-full"
              >
                <X className="h-4 w-4" />
                Limpiar
              </Button>
            </div>
          </div>

          {hayFiltrosActivos && (
            <p className="mt-3 text-xs text-slate-500">
              Mostrando{" "}
              <span className="font-semibold text-slate-700">
                {personasFiltradas.length.toLocaleString("es-MX")}
              </span>{" "}
              de{" "}
              <span className="font-semibold text-slate-700">
                {personas.length.toLocaleString("es-MX")}
              </span>{" "}
              registros pendientes.
            </p>
          )}
        </CardContent>
      </Card>

      {personas.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-12 text-center">
            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
              <CheckCircle2 className="h-6 w-6" />
            </div>
            <h2 className="text-lg font-semibold text-slate-900">
              ¡Sin pendientes de SIRED!
            </h2>
            <p className="mt-1 max-w-md text-sm text-slate-600">
              Todas las personas registradas en el padrón maestro ya cuentan con
              su folio SIRED asignado.
            </p>
          </CardContent>
        </Card>
      ) : personasFiltradas.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-10 text-center">
            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-500">
              <AlertTriangle className="h-6 w-6" />
            </div>
            <h2 className="text-base font-semibold text-slate-900">
              Sin coincidencias para los filtros actuales
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Prueba con otro nombre, CURP o selecciona todas las ligas.
            </p>
            <Button
              type="button"
              variant="outline"
              onClick={limpiarFiltros}
              className="mt-4"
            >
              Mostrar todos los pendientes
            </Button>
          </CardContent>
        </Card>
      ) : (
        <>
          {/* Vista móvil (< 768px): Tarjetas apiladas con controles >= 44px */}
          <div className="space-y-3 md:hidden">
            {personasFiltradas.map((persona) => {
              const nombreCompleto = obtenerNombreCompleto(persona);
              const liga = obtenerEtiquetaLiga(persona);
              const draft = foliosDraft[persona.id] ?? "";
              const errorFila = erroresFila[persona.id];
              const guardando = Boolean(guardandoIds[persona.id]);

              return (
                <Card key={persona.id}>
                  <CardContent className="space-y-3 p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-900">
                          {nombreCompleto}
                        </p>
                        <p className="mt-0.5 font-mono text-xs text-slate-600">
                          {persona.curp}
                        </p>
                      </div>
                      <Badge variant="warning" className="shrink-0">
                        Pendiente
                      </Badge>
                    </div>

                    <div className="grid grid-cols-2 gap-2 rounded-lg bg-slate-50 p-2.5 text-xs text-slate-600">
                      <div>
                        <span className="block text-[11px] text-slate-400">
                          Liga origen
                        </span>
                        <span className="font-medium text-slate-800">
                          {liga ?? "Sin liga"}
                        </span>
                      </div>
                      <div>
                        <span className="block text-[11px] text-slate-400">
                          Nacimiento
                        </span>
                        <span className="font-medium text-slate-800">
                          {formatearFechaCorta(persona.fecha_nacimiento)}
                        </span>
                      </div>
                      {persona.lugar_residencia && (
                        <div className="col-span-2">
                          <span className="block text-[11px] text-slate-400">
                            Residencia
                          </span>
                          <span className="font-medium text-slate-800">
                            {persona.lugar_residencia}
                          </span>
                        </div>
                      )}
                    </div>

                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        void guardarFolio(persona);
                      }}
                      className="space-y-2"
                    >
                      <Label
                        htmlFor={`folio-mobile-${persona.id}`}
                        className="text-xs"
                      >
                        Folio SIRED
                      </Label>
                      <Input
                        id={`folio-mobile-${persona.id}`}
                        value={draft}
                        onChange={(e) =>
                          actualizarDraft(persona.id, e.target.value)
                        }
                        placeholder="Ej. 20261234"
                        autoCapitalize="characters"
                        autoCorrect="off"
                        spellCheck={false}
                        disabled={guardando}
                        className="font-mono uppercase"
                      />
                      {errorFila && (
                        <p className="text-xs font-medium text-red-600">
                          {errorFila}
                        </p>
                      )}
                      <Button
                        type="submit"
                        disabled={guardando || draft.trim().length === 0}
                        className="w-full"
                      >
                        {guardando ? (
                          <>
                            <Loader2 className="h-4 w-4 animate-spin" />
                            Guardando...
                          </>
                        ) : (
                          <>
                            <Save className="h-4 w-4" />
                            Guardar folio SIRED
                          </>
                        )}
                      </Button>
                    </form>
                  </CardContent>
                </Card>
              );
            })}
          </div>

          {/* Vista escritorio (>= 768px): Tabla limpia con captura en línea */}
          <Card className="hidden md:block">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-600">
                    <th className="px-4 py-3">Atleta / CURP</th>
                    <th className="px-4 py-3">Liga de origen</th>
                    <th className="px-4 py-3">Nacimiento / Residencia</th>
                    <th className="w-80 px-4 py-3">Asignar Folio SIRED</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {personasFiltradas.map((persona) => {
                    const nombreCompleto = obtenerNombreCompleto(persona);
                    const liga = obtenerEtiquetaLiga(persona);
                    const draft = foliosDraft[persona.id] ?? "";
                    const errorFila = erroresFila[persona.id];
                    const guardando = Boolean(guardandoIds[persona.id]);

                    return (
                      <tr
                        key={persona.id}
                        className="transition-colors hover:bg-slate-50/70"
                      >
                        <td className="px-4 py-3 align-top">
                          <p className="font-semibold text-slate-900">
                            {nombreCompleto}
                          </p>
                          <p className="mt-0.5 font-mono text-xs text-slate-600">
                            {persona.curp}
                          </p>
                        </td>
                        <td className="px-4 py-3 align-top">
                          {liga ? (
                            <Badge variant="secondary">{liga}</Badge>
                          ) : (
                            <span className="text-xs text-slate-400">
                              Sin liga
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 align-top text-xs text-slate-600">
                          <p className="font-medium text-slate-800">
                            {formatearFechaCorta(persona.fecha_nacimiento)}
                          </p>
                          {persona.lugar_residencia && (
                            <p className="mt-0.5 text-slate-500">
                              {persona.lugar_residencia}
                            </p>
                          )}
                        </td>
                        <td className="px-4 py-3 align-top">
                          <form
                            onSubmit={(e) => {
                              e.preventDefault();
                              void guardarFolio(persona);
                            }}
                            className="space-y-1.5"
                          >
                            <div className="flex items-center gap-2">
                              <Input
                                aria-label={`Folio SIRED para ${nombreCompleto}`}
                                value={draft}
                                onChange={(e) =>
                                  actualizarDraft(persona.id, e.target.value)
                                }
                                placeholder="Ej. 20261234"
                                autoCapitalize="characters"
                                autoCorrect="off"
                                spellCheck={false}
                                disabled={guardando}
                                className="font-mono uppercase"
                              />
                              <Button
                                type="submit"
                                disabled={
                                  guardando || draft.trim().length === 0
                                }
                                className="shrink-0"
                              >
                                {guardando ? (
                                  <Loader2 className="h-4 w-4 animate-spin" />
                                ) : (
                                  <Save className="h-4 w-4" />
                                )}
                                Guardar
                              </Button>
                            </div>
                            {errorFila && (
                              <p className="text-xs font-medium text-red-600">
                                {errorFila}
                              </p>
                            )}
                          </form>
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
    </div>
  );
}
