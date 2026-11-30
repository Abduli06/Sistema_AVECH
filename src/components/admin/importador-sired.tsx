"use client";

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  FileSpreadsheet,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Upload,
  XCircle,
} from "lucide-react";
import {
  parsearLibroSired,
  type FilaSiredError,
  type PersonaSiredValida,
  type ResultadoParseoLibro,
} from "@/lib/sired/parser";
import { importarLotePersonasSiredAction } from "@/lib/actions/importar-sired";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

const TAMANO_LOTE = 150;
const FILAS_POR_PAGINA = 25;

interface ReporteImportacion {
  insertados: number;
  actualizados: number;
  ligasVinculadas: number;
  erroresValidacion: number;
  erroresGuardado: FilaSiredError[];
  errorGeneral?: string;
}

export function ImportadorSired() {
  const inputRef = useRef<HTMLInputElement>(null);

  const [arrastrando, setArrastrando] = useState(false);
  const [leyendoArchivo, setLeyendoArchivo] = useState(false);
  const [errorArchivo, setErrorArchivo] = useState<string | null>(null);
  const [libro, setLibro] = useState<ResultadoParseoLibro | null>(null);
  const [hojasSeleccionadas, setHojasSeleccionadas] = useState<string[]>([]);

  const [tabPreview, setTabPreview] = useState<"validas" | "errores">("validas");
  const [paginaPreview, setPaginaPreview] = useState(1);

  const [importando, setImportando] = useState(false);
  const [progreso, setProgreso] = useState<{
    loteActual: number;
    totalLotes: number;
    procesados: number;
    total: number;
  } | null>(null);
  const [reporte, setReporte] = useState<ReporteImportacion | null>(null);

  const procesarArchivo = async (file: File) => {
    setErrorArchivo(null);
    setReporte(null);

    if (!file.name.toLowerCase().endsWith(".xlsx")) {
      setErrorArchivo(
        "Formato no soportado. Selecciona un libro de Excel con extensión .xlsx."
      );
      return;
    }

    setLeyendoArchivo(true);
    try {
      const buffer = await file.arrayBuffer();
      const resultado = parsearLibroSired(buffer, file.name);

      if (resultado.hojas.length === 0) {
        setErrorArchivo("El archivo Excel no contiene pestañas legibles.");
        setLibro(null);
        setHojasSeleccionadas([]);
        return;
      }

      setLibro(resultado);
      const hojasConDatos = resultado.hojas
        .filter((h) => h.filaEncabezado !== null)
        .map((h) => h.nombreHoja);
      setHojasSeleccionadas(hojasConDatos);
      setTabPreview("validas");
      setPaginaPreview(1);
    } catch {
      setErrorArchivo(
        "No se pudo leer el archivo .xlsx. Verifica que no esté dañado ni protegido con contraseña."
      );
      setLibro(null);
      setHojasSeleccionadas([]);
    } finally {
      setLeyendoArchivo(false);
    }
  };

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      void procesarArchivo(file);
    }
    event.target.value = "";
  };

  const handleDrop = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setArrastrando(false);
    const file = event.dataTransfer.files?.[0];
    if (file) {
      void procesarArchivo(file);
    }
  };

  const toggleHoja = (nombreHoja: string) => {
    setHojasSeleccionadas((prev) =>
      prev.includes(nombreHoja)
        ? prev.filter((item) => item !== nombreHoja)
        : [...prev, nombreHoja]
    );
    setPaginaPreview(1);
    setReporte(null);
  };

  const seleccionarTodas = () => {
    if (!libro) return;
    setHojasSeleccionadas(
      libro.hojas
        .filter((h) => h.filaEncabezado !== null)
        .map((h) => h.nombreHoja)
    );
    setPaginaPreview(1);
    setReporte(null);
  };

  const deseleccionarTodas = () => {
    setHojasSeleccionadas([]);
    setPaginaPreview(1);
    setReporte(null);
  };

  const resumenSeleccion = useMemo(() => {
    if (!libro) {
      return {
        validasUnicas: [] as PersonaSiredValida[],
        errores: [] as FilaSiredError[],
        duplicadosCurp: 0,
        sinFolioSired: 0,
      };
    }

    const seleccionSet = new Set(hojasSeleccionadas);
    const mapaPorCurp = new Map<string, PersonaSiredValida>();
    const errores: FilaSiredError[] = [];
    let duplicadosCurp = 0;

    for (const hoja of libro.hojas) {
      if (!seleccionSet.has(hoja.nombreHoja)) continue;

      errores.push(...hoja.errores);

      for (const persona of hoja.validas) {
        const previa = mapaPorCurp.get(persona.curp);
        if (previa) {
          duplicadosCurp++;
          // Conserva la más reciente o la que sí tenga folio SIRED
          if (previa.folio_sired && !persona.folio_sired) {
            continue;
          }
        }
        mapaPorCurp.set(persona.curp, persona);
      }
    }

    const validasUnicas = Array.from(mapaPorCurp.values());
    const sinFolioSired = validasUnicas.filter((p) => !p.folio_sired).length;

    return {
      validasUnicas,
      errores,
      duplicadosCurp,
      sinFolioSired,
    };
  }, [libro, hojasSeleccionadas]);

  const listaActiva =
    tabPreview === "validas"
      ? resumenSeleccion.validasUnicas
      : resumenSeleccion.errores;

  const totalPaginas = Math.max(
    1,
    Math.ceil(listaActiva.length / FILAS_POR_PAGINA)
  );
  const paginaSegura = Math.min(paginaPreview, totalPaginas);
  const indiceInicio = (paginaSegura - 1) * FILAS_POR_PAGINA;
  const validasPagina = resumenSeleccion.validasUnicas.slice(
    indiceInicio,
    indiceInicio + FILAS_POR_PAGINA
  );
  const erroresPagina = resumenSeleccion.errores.slice(
    indiceInicio,
    indiceInicio + FILAS_POR_PAGINA
  );

  const ejecutarImportacion = async () => {
    const registros = resumenSeleccion.validasUnicas;
    if (registros.length === 0 || importando) return;

    setImportando(true);
    setReporte(null);

    const totalLotes = Math.ceil(registros.length / TAMANO_LOTE);
    let totalInsertados = 0;
    let totalActualizados = 0;
    let totalLigasVinculadas = 0;
    const erroresGuardado: FilaSiredError[] = [];
    let errorGeneral: string | undefined;

    for (let i = 0; i < totalLotes; i++) {
      const inicio = i * TAMANO_LOTE;
      const lote = registros.slice(inicio, inicio + TAMANO_LOTE);

      setProgreso({
        loteActual: i + 1,
        totalLotes,
        procesados: inicio,
        total: registros.length,
      });

      const res = await importarLotePersonasSiredAction({
        registros: lote,
        revalidar: i === totalLotes - 1,
      });

      if (!res.ok) {
        errorGeneral =
          res.errorGeneral ?? "Ocurrió un error al guardar el lote en Supabase.";
        break;
      }

      totalInsertados += res.insertados;
      totalActualizados += res.actualizados;
      totalLigasVinculadas += res.ligasVinculadas;
      erroresGuardado.push(...res.errores);
    }

    setProgreso(null);
    setImportando(false);
    setReporte({
      insertados: totalInsertados,
      actualizados: totalActualizados,
      ligasVinculadas: totalLigasVinculadas,
      erroresValidacion: resumenSeleccion.errores.length,
      erroresGuardado,
      errorGeneral,
    });
  };

  const reiniciar = () => {
    setLibro(null);
    setHojasSeleccionadas([]);
    setErrorArchivo(null);
    setReporte(null);
    setProgreso(null);
    setTabPreview("validas");
    setPaginaPreview(1);
  };

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      {/* Encabezado */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Importador Masivo SIRED
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Carga el padrón multi-pestaña en formato <code>.xlsx</code>, revisa
            la vista previa y actualiza <code>public.personas</code> de forma
            idempotente por CURP.
          </p>
        </div>

        {libro && (
          <Button
            type="button"
            variant="outline"
            onClick={reiniciar}
            disabled={importando}
          >
            <RefreshCw className="h-4 w-4" />
            Cargar otro archivo
          </Button>
        )}
      </div>

      {/* Nota de privacidad y reglas */}
      <div className="flex items-start gap-3 rounded-xl border border-sky-200 bg-sky-50/70 p-4 text-sm text-sky-950">
        <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-sky-700" />
        <div className="space-y-1">
          <p className="font-semibold">
            Privacidad y limpieza automática habilitadas
          </p>
          <p className="text-xs leading-relaxed text-sky-900 sm:text-sm">
            Se ignoran por completo domicilios, CP, teléfono, correo, RFC de la
            asociación, escolaridad y rutas locales de fotos. La fecha de
            nacimiento se calcula automáticamente desde la CURP y los folios
            vacíos o consecutivos cortos (&lt; 4 dígitos) se envían a Pendientes
            SIRED sin sobrescribir fotografías existentes.
          </p>
        </div>
      </div>

      {/* Zona de carga */}
      {!libro && (
        <Card>
          <CardHeader>
            <CardTitle>Seleccionar archivo Excel (.xlsx)</CardTitle>
            <CardDescription>
              Compatible con libros multi-pestaña por liga. Los encabezados se
              detectan automáticamente buscando la columna CURP.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setArrastrando(true);
              }}
              onDragLeave={() => setArrastrando(false)}
              onDrop={handleDrop}
              className={cn(
                "flex flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-12 text-center transition-colors",
                arrastrando
                  ? "border-sky-500 bg-sky-50"
                  : "border-slate-300 bg-slate-50/60 hover:border-slate-400"
              )}
            >
              <div className="flex h-14 w-14 items-center justify-center rounded-full bg-sky-100 text-sky-700">
                {leyendoArchivo ? (
                  <Loader2 className="h-7 w-7 animate-spin" />
                ) : (
                  <FileSpreadsheet className="h-7 w-7" />
                )}
              </div>

              <p className="mt-4 text-base font-semibold text-slate-900">
                {leyendoArchivo
                  ? "Analizando pestañas del libro Excel..."
                  : "Arrastra y suelta tu archivo .xlsx aquí"}
              </p>
              <p className="mt-1 text-sm text-slate-500">
                o selecciona el archivo desde tu computadora o celular
              </p>

              <input
                ref={inputRef}
                type="file"
                accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                onChange={handleFileChange}
                className="hidden"
                aria-label="Seleccionar archivo Excel SIRED"
              />

              <Button
                type="button"
                className="mt-5"
                disabled={leyendoArchivo}
                onClick={() => inputRef.current?.click()}
              >
                <Upload className="h-4 w-4" />
                Elegir archivo .xlsx
              </Button>
            </div>

            {errorArchivo && (
              <div
                role="alert"
                className="mt-4 flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 p-3.5 text-sm text-red-800"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{errorArchivo}</span>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Reporte final después de importar */}
      {reporte && (
        <Card className="border-emerald-200 bg-emerald-50/40">
          <CardHeader>
            <div className="flex items-center gap-2.5">
              {reporte.errorGeneral ? (
                <XCircle className="h-6 w-6 text-red-600" />
              ) : (
                <CheckCircle2 className="h-6 w-6 text-emerald-600" />
              )}
              <div>
                <CardTitle>
                  {reporte.errorGeneral
                    ? "Importación interrumpida"
                    : "Importación finalizada"}
                </CardTitle>
                <CardDescription>
                  Resultado del upsert en <code>public.personas</code> (las
                  fotografías existentes se conservaron intactas).
                </CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            {reporte.errorGeneral && (
              <div
                role="alert"
                className="rounded-lg border border-red-200 bg-red-50 p-3.5 text-sm text-red-800"
              >
                {reporte.errorGeneral}
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="rounded-lg border border-emerald-200 bg-white p-4">
                <p className="text-xs font-medium text-slate-500">Insertados</p>
                <p className="mt-1 text-2xl font-bold text-emerald-700">
                  {reporte.insertados.toLocaleString("es-MX")}
                </p>
              </div>
              <div className="rounded-lg border border-sky-200 bg-white p-4">
                <p className="text-xs font-medium text-slate-500">
                  Actualizados
                </p>
                <p className="mt-1 text-2xl font-bold text-sky-700">
                  {reporte.actualizados.toLocaleString("es-MX")}
                </p>
              </div>
              <div className="rounded-lg border border-red-200 bg-white p-4">
                <p className="text-xs font-medium text-slate-500">Errores</p>
                <p className="mt-1 text-2xl font-bold text-red-700">
                  {(
                    reporte.erroresValidacion + reporte.erroresGuardado.length
                  ).toLocaleString("es-MX")}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  {reporte.erroresValidacion} de validación ·{" "}
                  {reporte.erroresGuardado.length} al guardar
                </p>
              </div>
            </div>

            {reporte.ligasVinculadas > 0 && (
              <p className="text-xs text-slate-600">
                Se vincularon automáticamente{" "}
                <strong>{reporte.ligasVinculadas}</strong> registros con ligas
                existentes en el catálogo <code>public.ligas</code>.
              </p>
            )}

            {reporte.erroresGuardado.length > 0 && (
              <div className="space-y-2 rounded-lg border border-red-200 bg-white p-4">
                <p className="text-sm font-semibold text-red-800">
                  Errores devueltos por base de datos (
                  {reporte.erroresGuardado.length})
                </p>
                <ul className="max-h-60 space-y-2 overflow-y-auto text-xs text-slate-700">
                  {reporte.erroresGuardado.map((err, idx) => (
                    <li
                      key={`${err.hoja}-${err.fila}-${idx}`}
                      className="rounded-md bg-red-50/70 p-2.5"
                    >
                      <span className="font-semibold text-red-900">
                        {err.hoja} · Fila {err.fila}
                      </span>{" "}
                      — <code>{err.curp}</code> ({err.nombreReferencia}):{" "}
                      {err.motivo}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="flex flex-col gap-2 sm:flex-row">
              <Link
                href="/admin"
                className="inline-flex min-h-11 items-center justify-center rounded-lg bg-sky-700 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-sky-800"
              >
                Volver al Dashboard
              </Link>
              <Button type="button" variant="outline" onClick={reiniciar}>
                Importar otro archivo
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Desglose por pestañas y vista previa */}
      {libro && (
        <>
          <Card>
            <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <FileSpreadsheet className="h-5 w-5 text-sky-700" />
                  <span className="break-all">{libro.nombreArchivo}</span>
                </CardTitle>
                <CardDescription>
                  {libro.hojas.length} pestaña(s) detectada(s). Elige cuáles
                  deseas incluir en la importación.
                </CardDescription>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={seleccionarTodas}
                  disabled={importando}
                >
                  Seleccionar todas
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={deseleccionarTodas}
                  disabled={importando}
                >
                  Deseleccionar todas
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {libro.hojas.map((hoja) => {
                  const seleccionable = hoja.filaEncabezado !== null;
                  const seleccionada = hojasSeleccionadas.includes(
                    hoja.nombreHoja
                  );

                  return (
                    <label
                      key={hoja.nombreHoja}
                      className={cn(
                        "flex min-h-11 cursor-pointer flex-col justify-between gap-2 rounded-xl border p-3.5 transition-colors",
                        !seleccionable
                          ? "cursor-not-allowed border-slate-200 bg-slate-100/70 opacity-75"
                          : seleccionada
                            ? "border-sky-500 bg-sky-50/50 ring-1 ring-sky-500/30"
                            : "border-slate-200 bg-white hover:bg-slate-50"
                      )}
                    >
                      <div className="flex items-start gap-2.5">
                        <input
                          type="checkbox"
                          checked={seleccionada}
                          disabled={!seleccionable || importando}
                          onChange={() => toggleHoja(hoja.nombreHoja)}
                          className="mt-1 h-4 w-4 rounded border-slate-300 text-sky-700 focus:ring-sky-600"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-semibold text-slate-900">
                            {hoja.nombreHoja}
                          </p>
                          <p className="text-xs text-slate-500">
                            {hoja.filaEncabezado !== null
                              ? `Encabezados: fila ${hoja.filaEncabezado}`
                              : "Sin columna CURP"}
                          </p>
                        </div>
                      </div>

                      {hoja.advertencia ? (
                        <p className="text-xs text-amber-800">
                          {hoja.advertencia}
                        </p>
                      ) : (
                        <div className="flex flex-wrap items-center gap-1.5 pt-1">
                          <Badge variant="success">
                            {hoja.validas.length} válidas
                          </Badge>
                          <Badge
                            variant={
                              hoja.errores.length > 0
                                ? "destructive"
                                : "secondary"
                            }
                          >
                            {hoja.errores.length} errores
                          </Badge>
                        </div>
                      )}
                    </label>
                  );
                })}
              </div>
            </CardContent>
          </Card>

          {/* Resumen de selección y acción de guardado */}
          <Card>
            <CardContent className="p-5 sm:p-6">
              <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                    <p className="text-xs text-slate-500">Listos (CURP única)</p>
                    <p className="text-xl font-bold text-slate-900">
                      {resumenSeleccion.validasUnicas.length.toLocaleString(
                        "es-MX"
                      )}
                    </p>
                  </div>
                  <div className="rounded-lg border border-amber-200 bg-amber-50/60 p-3">
                    <p className="text-xs text-amber-800">Pendientes SIRED</p>
                    <p className="text-xl font-bold text-amber-900">
                      {resumenSeleccion.sinFolioSired.toLocaleString("es-MX")}
                    </p>
                  </div>
                  <div className="rounded-lg border border-red-200 bg-red-50/60 p-3">
                    <p className="text-xs text-red-800">Filas con error</p>
                    <p className="text-xl font-bold text-red-900">
                      {resumenSeleccion.errores.length.toLocaleString("es-MX")}
                    </p>
                  </div>
                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                    <p className="text-xs text-slate-500">
                      CURPs repetidas en Excel
                    </p>
                    <p className="text-xl font-bold text-slate-700">
                      {resumenSeleccion.duplicadosCurp.toLocaleString("es-MX")}
                    </p>
                  </div>
                </div>

                <div className="flex flex-col gap-2 sm:items-end">
                  <Button
                    type="button"
                    size="lg"
                    className="w-full sm:w-auto"
                    disabled={
                      importando || resumenSeleccion.validasUnicas.length === 0
                    }
                    onClick={() => void ejecutarImportacion()}
                  >
                    {importando ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Importando lote {progreso?.loteActual ?? 1} de{" "}
                        {progreso?.totalLotes ?? 1}...
                      </>
                    ) : (
                      <>
                        <Upload className="h-4 w-4" />
                        Confirmar e importar{" "}
                        {resumenSeleccion.validasUnicas.length.toLocaleString(
                          "es-MX"
                        )}{" "}
                        registros
                      </>
                    )}
                  </Button>
                  {progreso && (
                    <div className="w-full sm:w-64">
                      <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
                        <div
                          className="h-full bg-sky-600 transition-all"
                          style={{
                            width: `${Math.round(
                              (progreso.loteActual / progreso.totalLotes) * 100
                            )}%`,
                          }}
                        />
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Vista previa detallada (Válidos / Errores) */}
          <Card>
            <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle>Vista previa de registros</CardTitle>
                <CardDescription>
                  Verifica los datos limpios antes de confirmar el guardado en
                  Supabase.
                </CardDescription>
              </div>
              <div className="flex gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant={tabPreview === "validas" ? "default" : "outline"}
                  onClick={() => {
                    setTabPreview("validas");
                    setPaginaPreview(1);
                  }}
                >
                  Válidos ({resumenSeleccion.validasUnicas.length})
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={tabPreview === "errores" ? "destructive" : "outline"}
                  onClick={() => {
                    setTabPreview("errores");
                    setPaginaPreview(1);
                  }}
                >
                  Errores ({resumenSeleccion.errores.length})
                </Button>
              </div>
            </CardHeader>

            <CardContent className="space-y-4">
              {tabPreview === "validas" ? (
                validasPagina.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-slate-200 p-8 text-center text-sm text-slate-500">
                    No hay registros válidos en las pestañas seleccionadas.
                  </p>
                ) : (
                  <>
                    {/* Tabla en escritorio */}
                    <div className="hidden overflow-x-auto rounded-lg border border-slate-200 md:block">
                      <table className="w-full text-left text-sm">
                        <thead className="bg-slate-50 text-xs uppercase text-slate-600">
                          <tr>
                            <th className="px-3.5 py-3">Hoja / Fila</th>
                            <th className="px-3.5 py-3">CURP</th>
                            <th className="px-3.5 py-3">Nombre completo</th>
                            <th className="px-3.5 py-3">Nacimiento</th>
                            <th className="px-3.5 py-3">Género</th>
                            <th className="px-3.5 py-3">Rol</th>
                            <th className="px-3.5 py-3">Folio SIRED</th>
                            <th className="px-3.5 py-3">Liga</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200 bg-white">
                          {validasPagina.map((row) => (
                            <tr key={row.curp} className="hover:bg-slate-50/80">
                              <td className="whitespace-nowrap px-3.5 py-2.5 text-xs text-slate-500">
                                <span className="font-medium text-slate-700">
                                  {row.hoja}
                                </span>{" "}
                                · #{row.fila}
                              </td>
                              <td className="whitespace-nowrap px-3.5 py-2.5 font-mono text-xs font-semibold text-slate-900">
                                {row.curp}
                              </td>
                              <td className="px-3.5 py-2.5 text-slate-900">
                                {[
                                  row.nombres,
                                  row.apellido_paterno,
                                  row.apellido_materno,
                                ]
                                  .filter(Boolean)
                                  .join(" ")}
                              </td>
                              <td className="whitespace-nowrap px-3.5 py-2.5 text-xs text-slate-700">
                                {row.fecha_nacimiento}
                              </td>
                              <td className="whitespace-nowrap px-3.5 py-2.5 text-xs">
                                <Badge variant="secondary">{row.genero}</Badge>
                              </td>
                              <td className="whitespace-nowrap px-3.5 py-2.5 text-xs">
                                <Badge variant="default">
                                  {row.rol_funcion}
                                </Badge>
                              </td>
                              <td className="whitespace-nowrap px-3.5 py-2.5 text-xs">
                                {row.folio_sired ? (
                                  <span className="font-mono font-medium text-slate-900">
                                    {row.folio_sired}
                                  </span>
                                ) : (
                                  <Badge variant="warning">Pendiente</Badge>
                                )}
                              </td>
                              <td className="px-3.5 py-2.5 text-xs text-slate-700">
                                {row.liga_origen_texto ?? "—"}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    {/* Tarjetas apiladas en móvil */}
                    <div className="space-y-3 md:hidden">
                      {validasPagina.map((row) => (
                        <div
                          key={row.curp}
                          className="rounded-xl border border-slate-200 bg-white p-4 space-y-2"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <p className="font-semibold text-slate-900">
                              {[
                                row.nombres,
                                row.apellido_paterno,
                                row.apellido_materno,
                              ]
                                .filter(Boolean)
                                .join(" ")}
                            </p>
                            {row.folio_sired ? (
                              <Badge variant="success">
                                SIRED {row.folio_sired}
                              </Badge>
                            ) : (
                              <Badge variant="warning">Pendiente SIRED</Badge>
                            )}
                          </div>
                          <p className="font-mono text-xs font-semibold text-sky-800">
                            {row.curp}
                          </p>
                          <div className="flex flex-wrap gap-1.5 text-xs">
                            <Badge variant="secondary">
                              Nac: {row.fecha_nacimiento}
                            </Badge>
                            <Badge variant="secondary">{row.genero}</Badge>
                            <Badge variant="default">{row.rol_funcion}</Badge>
                          </div>
                          <p className="text-xs text-slate-500">
                            Liga:{" "}
                            <span className="font-medium text-slate-700">
                              {row.liga_origen_texto ?? "—"}
                            </span>{" "}
                            · {row.hoja} (Fila {row.fila})
                          </p>
                        </div>
                      ))}
                    </div>
                  </>
                )
              ) : erroresPagina.length === 0 ? (
                <p className="rounded-lg border border-dashed border-emerald-200 bg-emerald-50/40 p-8 text-center text-sm text-emerald-800">
                  No se detectaron errores de validación en las pestañas
                  seleccionadas.
                </p>
              ) : (
                <>
                  {/* Tabla de errores en escritorio */}
                  <div className="hidden overflow-x-auto rounded-lg border border-red-200 md:block">
                    <table className="w-full text-left text-sm">
                      <thead className="bg-red-50 text-xs uppercase text-red-900">
                        <tr>
                          <th className="px-3.5 py-3">Hoja</th>
                          <th className="px-3.5 py-3">Fila</th>
                          <th className="px-3.5 py-3">CURP leída</th>
                          <th className="px-3.5 py-3">Persona</th>
                          <th className="px-3.5 py-3">Motivo del error</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-red-100 bg-white">
                        {erroresPagina.map((err, idx) => (
                          <tr
                            key={`${err.hoja}-${err.fila}-${idx}`}
                            className="hover:bg-red-50/40"
                          >
                            <td className="whitespace-nowrap px-3.5 py-2.5 text-xs font-medium text-slate-800">
                              {err.hoja}
                            </td>
                            <td className="whitespace-nowrap px-3.5 py-2.5 text-xs font-semibold text-red-700">
                              #{err.fila}
                            </td>
                            <td className="whitespace-nowrap px-3.5 py-2.5 font-mono text-xs text-slate-800">
                              {err.curp}
                            </td>
                            <td className="px-3.5 py-2.5 text-xs text-slate-700">
                              {err.nombreReferencia}
                            </td>
                            <td className="px-3.5 py-2.5 text-xs text-red-800">
                              {err.motivo}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* Tarjetas de errores en móvil */}
                  <div className="space-y-3 md:hidden">
                    {erroresPagina.map((err, idx) => (
                      <div
                        key={`${err.hoja}-${err.fila}-${idx}`}
                        className="rounded-xl border border-red-200 bg-red-50/40 p-4 space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-red-900">
                            {err.hoja} · Fila {err.fila}
                          </span>
                          <AlertTriangle className="h-4 w-4 text-red-600" />
                        </div>
                        <p className="font-mono text-xs font-semibold text-slate-900">
                          {err.curp}
                        </p>
                        <p className="text-xs text-slate-700">
                          {err.nombreReferencia}
                        </p>
                        <p className="text-xs font-medium text-red-800">
                          {err.motivo}
                        </p>
                      </div>
                    ))}
                  </div>
                </>
              )}

              {/* Controles de paginación */}
              {listaActiva.length > FILAS_POR_PAGINA && (
                <div className="flex flex-col items-center justify-between gap-3 border-t border-slate-200 pt-4 sm:flex-row">
                  <p className="text-xs text-slate-500">
                    Mostrando {indiceInicio + 1}–
                    {Math.min(
                      indiceInicio + FILAS_POR_PAGINA,
                      listaActiva.length
                    )}{" "}
                    de {listaActiva.length.toLocaleString("es-MX")} registros
                  </p>
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={paginaSegura <= 1}
                      onClick={() =>
                        setPaginaPreview((p) => Math.max(1, p - 1))
                      }
                    >
                      <ChevronLeft className="h-4 w-4" />
                      Anterior
                    </Button>
                    <span className="text-xs font-medium text-slate-700">
                      Página {paginaSegura} de {totalPaginas}
                    </span>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={paginaSegura >= totalPaginas}
                      onClick={() =>
                        setPaginaPreview((p) => Math.min(totalPaginas, p + 1))
                      }
                    >
                      Siguiente
                      <ChevronRight className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
