"use client";

import { useState, useTransition } from "react";
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  Edit3,
  Lock,
  RotateCcw,
  Save,
  Search,
  ShieldAlert,
  UserCheck,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { toast } from "sonner";
import type { RolSistema } from "@/lib/supabase/auth";
import {
  actualizarPersonaAdminAction,
  buscarPersonaPorCurpAction,
  buscarPersonasPorNombreAction,
  registrarPersonaAction,
  type LigaSelectOption,
  type PersonaFicha,
} from "@/lib/actions/personas";
import {
  curpSchema,
  ETIQUETAS_ROL_CEDULA,
  extraerFechaNacimientoDesdeCurp,
  extraerGeneroDesdeCurp,
  formatearFechaSoloLectura,
  normalizarCurp,
  ROLES_CEDULA,
  type GeneroNormalizado,
  type RolCedula,
} from "@/lib/personas/curp";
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

interface PersonasBuscadorFichaProps {
  rolUsuario: RolSistema;
  ligas: LigaSelectOption[];
}

type ModoVista =
  | { tipo: "inicial" }
  | { tipo: "ficha"; persona: PersonaFicha }
  | {
      tipo: "alta";
      curp: string;
      fechaSugerida: string;
      generoSugerido: GeneroNormalizado;
    };

interface FormPersonaState {
  curp: string;
  nombres: string;
  apellido_paterno: string;
  apellido_materno: string;
  fecha_nacimiento: string;
  funcion: RolCedula;
  liga_origen_id: string;
  lugar_residencia: string;
  folio_sired: string;
}

const FORM_VACIO: FormPersonaState = {
  curp: "",
  nombres: "",
  apellido_paterno: "",
  apellido_materno: "",
  fecha_nacimiento: "",
  funcion: "JUGADOR",
  liga_origen_id: "",
  lugar_residencia: "",
  folio_sired: "",
};

function nombreCompleto(persona: PersonaFicha): string {
  return [persona.nombres, persona.apellido_paterno, persona.apellido_materno]
    .filter(Boolean)
    .join(" ");
}

function etiquetaGenero(genero: GeneroNormalizado | null): string {
  if (genero === "MASCULINO") return "Masculino (H)";
  if (genero === "FEMENINO") return "Femenino (M)";
  return "No determinado";
}

function selectClasses(disabled?: boolean): string {
  return `flex min-h-11 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-1 ${
    disabled ? "cursor-not-allowed bg-slate-100 text-slate-600 opacity-90" : ""
  }`;
}

export function PersonasBuscadorFicha({
  rolUsuario,
  ligas,
}: PersonasBuscadorFichaProps) {
  const esAdmin = rolUsuario === "ADMIN";

  // Estado buscador CURP
  const [curpInput, setCurpInput] = useState("");
  const [errorCurp, setErrorCurp] = useState<string | null>(null);

  // Estado búsqueda secundaria por nombre
  const [mostrarBusquedaNombre, setMostrarBusquedaNombre] = useState(false);
  const [nombreInput, setNombreInput] = useState("");
  const [resultadosNombre, setResultadosNombre] = useState<PersonaFicha[]>([]);
  const [busquedaNombreRealizada, setBusquedaNombreRealizada] = useState(false);

  // Estado de vista activa (inicial, ficha existente o alta nueva)
  const [vista, setVista] = useState<ModoVista>({ tipo: "inicial" });

  // Estado de edición (solo ADMIN sobre ficha existente)
  const [editandoAdmin, setEditandoAdmin] = useState(false);
  const [formState, setFormState] = useState<FormPersonaState>(FORM_VACIO);
  const [fotoConError, setFotoConError] = useState(false);

  const [isSearchingCurp, startSearchCurp] = useTransition();
  const [isSearchingNombre, startSearchNombre] = useTransition();
  const [isSaving, startSaving] = useTransition();

  const cargarFichaEnEstado = (persona: PersonaFicha) => {
    setCurpInput(persona.curp);
    setErrorCurp(null);
    setEditandoAdmin(false);
    setFotoConError(false);
    setVista({ tipo: "ficha", persona });
    setFormState({
      curp: persona.curp,
      nombres: persona.nombres,
      apellido_paterno: persona.apellido_paterno,
      apellido_materno: persona.apellido_materno ?? "",
      fecha_nacimiento: persona.fecha_nacimiento,
      funcion: persona.funcion,
      liga_origen_id: persona.liga_origen_id ?? "",
      lugar_residencia: persona.lugar_residencia ?? "",
      folio_sired: persona.folio_sired ?? "",
    });
  };

  const handleBuscarCurp = (event: React.FormEvent) => {
    event.preventDefault();
    const curpLimpia = normalizarCurp(curpInput);
    setCurpInput(curpLimpia);

    const validacion = curpSchema.safeParse(curpLimpia);
    if (!validacion.success) {
      const mensaje =
        validacion.error.issues[0]?.message ??
        "Ingresa una CURP válida de 18 caracteres.";
      setErrorCurp(mensaje);
      toast.error(mensaje);
      return;
    }

    setErrorCurp(null);

    startSearchCurp(async () => {
      const res = await buscarPersonaPorCurpAction(validacion.data);
      if (!res.ok || !res.data) {
        const msg = res.error ?? "No se pudo consultar la CURP.";
        setErrorCurp(msg);
        toast.error(msg);
        return;
      }

      if (res.data.encontrada) {
        cargarFichaEnEstado(res.data.persona);
        toast.success("Persona encontrada en el padrón oficial A.V.E.CH.");
      } else {
        setEditandoAdmin(false);
        setFotoConError(false);
        setVista({
          tipo: "alta",
          curp: res.data.curp,
          fechaSugerida: res.data.fecha_nacimiento_sugerida,
          generoSugerido: res.data.genero_sugerido,
        });
        setFormState({
          curp: res.data.curp,
          nombres: "",
          apellido_paterno: "",
          apellido_materno: "",
          fecha_nacimiento: res.data.fecha_nacimiento_sugerida,
          funcion: "JUGADOR",
          liga_origen_id: "",
          lugar_residencia: "",
          folio_sired: "",
        });
        toast.info(
          "CURP no registrada en padrón. Completa el formulario de Alta Nueva."
        );
      }
    });
  };

  const handleBuscarNombre = (event: React.FormEvent) => {
    event.preventDefault();
    const termino = nombreInput.trim();
    if (termino.length < 2) {
      toast.error("Escribe al menos 2 caracteres para buscar por nombre.");
      return;
    }

    startSearchNombre(async () => {
      const res = await buscarPersonasPorNombreAction(termino);
      if (!res.ok || !res.data) {
        toast.error(res.error ?? "No se pudo realizar la búsqueda por nombre.");
        return;
      }
      setResultadosNombre(res.data);
      setBusquedaNombreRealizada(true);
      if (res.data.length === 0) {
        toast.info("No se encontraron coincidencias por ese nombre.");
      }
    });
  };

  const handleRegistrarPersona = (event: React.FormEvent) => {
    event.preventDefault();
    if (vista.tipo !== "alta") return;

    startSaving(async () => {
      const res = await registrarPersonaAction({
        curp: formState.curp,
        nombres: formState.nombres,
        apellido_paterno: formState.apellido_paterno,
        apellido_materno: formState.apellido_materno || null,
        fecha_nacimiento: formState.fecha_nacimiento,
        funcion: formState.funcion,
        liga_origen_id: formState.liga_origen_id || null,
        lugar_residencia: formState.lugar_residencia || null,
        folio_sired: esAdmin ? formState.folio_sired || null : null,
      });

      if (!res.ok || !res.data) {
        toast.error(res.error ?? "No se pudo registrar la persona.");
        return;
      }

      cargarFichaEnEstado(res.data);
      toast.success(
        res.data.folio_sired
          ? "Persona registrada correctamente en el padrón oficial."
          : "Persona registrada en padrón con estatus Pendiente SIRED."
      );
    });
  };

  const handleGuardarEdicionAdmin = (event: React.FormEvent) => {
    event.preventDefault();
    if (!esAdmin || vista.tipo !== "ficha") return;

    startSaving(async () => {
      const res = await actualizarPersonaAdminAction({
        persona_id: vista.persona.id,
        curp: formState.curp,
        nombres: formState.nombres,
        apellido_paterno: formState.apellido_paterno,
        apellido_materno: formState.apellido_materno || null,
        fecha_nacimiento: formState.fecha_nacimiento,
        funcion: formState.funcion,
        liga_origen_id: formState.liga_origen_id || null,
        lugar_residencia: formState.lugar_residencia || null,
        folio_sired: formState.folio_sired || null,
      });

      if (!res.ok || !res.data) {
        toast.error(res.error ?? "No se pudieron guardar los cambios.");
        return;
      }

      cargarFichaEnEstado(res.data);
      toast.success("Ficha oficial actualizada correctamente.");
    });
  };

  const handleLimpiarBusqueda = () => {
    setCurpInput("");
    setErrorCurp(null);
    setEditandoAdmin(false);
    setFotoConError(false);
    setVista({ tipo: "inicial" });
    setFormState(FORM_VACIO);
  };

  const handleCurpEdicionAdminChange = (valor: string) => {
    const normalizada = normalizarCurp(valor);
    const fechaAuto = extraerFechaNacimientoDesdeCurp(normalizada);
    setFormState((prev) => ({
      ...prev,
      curp: normalizada,
      fecha_nacimiento: fechaAuto ?? prev.fecha_nacimiento,
    }));
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      {/* Encabezado */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              Buscador y Ficha de Persona
            </h1>
            <Badge variant={esAdmin ? "default" : "success"}>
              {esAdmin ? "Modo Administrador" : "Modo Entrenador"}
            </Badge>
          </div>
          <p className="mt-1 text-sm text-slate-600">
            Consulta una CURP en el padrón maestro SIRED o da de alta a un nuevo
            atleta o integrante del cuerpo técnico.
          </p>
        </div>

        {vista.tipo !== "inicial" && (
          <Button
            type="button"
            variant="outline"
            onClick={handleLimpiarBusqueda}
            className="min-h-11 self-start sm:self-auto"
          >
            <RotateCcw className="h-4 w-4" />
            Nueva consulta
          </Button>
        )}
      </div>

      {/* Buscador principal por CURP + búsqueda secundaria por nombre */}
      <Card>
        <CardHeader className="pb-4">
          <CardTitle className="flex items-center gap-2 text-lg">
            <Search className="h-5 w-5 text-emerald-600" />
            Búsqueda instantánea por CURP
          </CardTitle>
          <CardDescription>
            Captura los 18 caracteres de la CURP oficial. Se normaliza
            automáticamente a mayúsculas.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <form
            onSubmit={handleBuscarCurp}
            className="flex flex-col gap-3 sm:flex-row sm:items-end"
          >
            <div className="flex-1 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <Label htmlFor="buscador-curp">CURP (18 caracteres)</Label>
                <span className="text-xs font-mono text-slate-500">
                  {curpInput.length}/18
                </span>
              </div>
              <Input
                id="buscador-curp"
                name="curp"
                type="text"
                inputMode="text"
                autoComplete="off"
                spellCheck={false}
                maxLength={18}
                placeholder="EJ. ABCD990101HCSXYZ01"
                value={curpInput}
                onChange={(e) => {
                  const limpia = normalizarCurp(e.target.value);
                  setCurpInput(limpia);
                  if (errorCurp) setErrorCurp(null);
                }}
                aria-invalid={Boolean(errorCurp)}
                className="min-h-11 font-mono text-base tracking-wider uppercase"
              />
            </div>

            <Button
              type="submit"
              disabled={isSearchingCurp}
              className="min-h-11 w-full bg-emerald-600 text-white hover:bg-emerald-700 sm:w-auto sm:px-6"
            >
              <Search className="h-4 w-4" />
              {isSearchingCurp ? "Consultando..." : "Consultar CURP"}
            </Button>
          </form>

          {errorCurp && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
              <span>{errorCurp}</span>
            </div>
          )}

          {/* Toggle de búsqueda secundaria por nombre */}
          <div className="border-t border-slate-100 pt-3">
            <button
              type="button"
              onClick={() => setMostrarBusquedaNombre((prev) => !prev)}
              className="inline-flex min-h-11 items-center gap-2 rounded-lg px-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100 hover:text-slate-900"
            >
              <Users className="h-4 w-4 text-slate-500" />
              <span>
                {mostrarBusquedaNombre
                  ? "Ocultar búsqueda secundaria por nombre"
                  : "¿No tienes la CURP a la mano? Buscar por nombre para evitar duplicados"}
              </span>
            </button>

            {mostrarBusquedaNombre && (
              <div className="mt-3 space-y-3 rounded-lg border border-slate-200 bg-slate-50/80 p-4">
                <form
                  onSubmit={handleBuscarNombre}
                  className="flex flex-col gap-3 sm:flex-row sm:items-end"
                >
                  <div className="flex-1 space-y-1.5">
                    <Label htmlFor="buscador-nombre">
                      Nombre completo o apellidos
                    </Label>
                    <Input
                      id="buscador-nombre"
                      type="text"
                      placeholder="Ej. María López Hernández"
                      value={nombreInput}
                      onChange={(e) => setNombreInput(e.target.value)}
                      className="min-h-11 bg-white"
                    />
                  </div>
                  <Button
                    type="submit"
                    variant="secondary"
                    disabled={isSearchingNombre}
                    className="min-h-11 w-full sm:w-auto"
                  >
                    <Search className="h-4 w-4" />
                    {isSearchingNombre ? "Buscando..." : "Buscar por nombre"}
                  </Button>
                </form>

                {busquedaNombreRealizada && resultadosNombre.length === 0 && (
                  <p className="text-sm text-slate-600">
                    No se encontraron personas registradas con ese nombre. Si es
                    un integrante nuevo, consulta su CURP arriba para darlo de
                    alta.
                  </p>
                )}

                {resultadosNombre.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-xs font-medium text-slate-600">
                      Coincidencias encontradas ({resultadosNombre.length}
                      {resultadosNombre.length === 12 ? ", máx. 12 mostradas" : ""}
                      ): selecciona una para abrir su Ficha Oficial.
                    </p>
                    <ul className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white">
                      {resultadosNombre.map((item) => (
                        <li
                          key={item.id}
                          className="flex flex-col gap-2 p-3 sm:flex-row sm:items-center sm:justify-between"
                        >
                          <div className="min-w-0 space-y-1">
                            <p className="truncate text-sm font-semibold text-slate-900">
                              {nombreCompleto(item)}
                            </p>
                            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                              <span className="font-mono font-medium text-slate-800">
                                {item.curp}
                              </span>
                              <span>·</span>
                              <span>{ETIQUETAS_ROL_CEDULA[item.funcion]}</span>
                              <Badge
                                variant={
                                  item.folio_sired ? "success" : "warning"
                                }
                              >
                                {item.folio_sired
                                  ? `SIRED: ${item.folio_sired}`
                                  : "Pendiente SIRED"}
                              </Badge>
                            </div>
                          </div>
                          <Button
                            type="button"
                            variant="outline"
                            onClick={() => {
                              cargarFichaEnEstado(item);
                              toast.success("Ficha oficial cargada.");
                            }}
                            className="min-h-11 w-full shrink-0 sm:w-auto"
                          >
                            Ver ficha
                          </Button>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {/* VISTA 1: FICHA OFICIAL (PERSONA YA EXISTENTE) */}
      {vista.tipo === "ficha" && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          {/* Columna principal: Datos biográficos y oficiales */}
          <Card className="lg:col-span-2">
            <CardHeader className="border-b border-slate-100 pb-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="default" className="gap-1">
                      <UserCheck className="h-3.5 w-3.5" />
                      Registrado en Padrón
                    </Badge>
                    <Badge
                      variant={
                        vista.persona.folio_sired ? "success" : "warning"
                      }
                    >
                      {vista.persona.folio_sired
                        ? "SIRED Asignado"
                        : "Pendiente SIRED"}
                    </Badge>
                  </div>
                  <CardTitle className="pt-1 text-xl text-slate-900">
                    {nombreCompleto(vista.persona)}
                  </CardTitle>
                  <CardDescription className="font-mono text-xs text-slate-600">
                    CURP: {vista.persona.curp}
                  </CardDescription>
                </div>

                {esAdmin && !editandoAdmin && (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setEditandoAdmin(true)}
                    className="min-h-11 w-full shrink-0 border-sky-300 text-sky-700 hover:bg-sky-50 sm:w-auto"
                  >
                    <Edit3 className="h-4 w-4" />
                    Editar ficha
                  </Button>
                )}

                {esAdmin && editandoAdmin && (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => cargarFichaEnEstado(vista.persona)}
                    className="min-h-11 w-full shrink-0 sm:w-auto"
                  >
                    <X className="h-4 w-4" />
                    Cancelar edición
                  </Button>
                )}
              </div>

              {/* Aviso obligatorio de protección para ENTRENADOR */}
              {!esAdmin && (
                <div
                  role="status"
                  className="mt-4 flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 p-3.5 text-sm text-amber-950"
                >
                  <Lock className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                  <p className="font-medium leading-snug">
                    Datos oficiales protegidos. Solo un Administrador puede
                    modificar información biográfica.
                  </p>
                </div>
              )}
            </CardHeader>

            <CardContent className="pt-5">
              {/* Modo solo lectura (siempre para ENTRENADOR, o vista inicial para ADMIN) */}
              {!editandoAdmin ? (
                <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3">
                    <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">
                      CURP
                    </dt>
                    <dd className="mt-1 font-mono text-sm font-semibold text-slate-900">
                      {vista.persona.curp}
                    </dd>
                  </div>

                  <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3">
                    <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">
                      Folio SIRED
                    </dt>
                    <dd className="mt-1 flex flex-wrap items-center gap-2 text-sm font-semibold text-slate-900">
                      {vista.persona.folio_sired ? (
                        <>
                          <span className="font-mono">
                            {vista.persona.folio_sired}
                          </span>
                          <Badge variant="success">Asignado</Badge>
                        </>
                      ) : (
                        <Badge variant="warning">Pendiente SIRED</Badge>
                      )}
                    </dd>
                  </div>

                  <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3">
                    <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">
                      Nombre(s)
                    </dt>
                    <dd className="mt-1 text-sm font-semibold text-slate-900">
                      {vista.persona.nombres}
                    </dd>
                  </div>

                  <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3">
                    <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">
                      Apellido paterno
                    </dt>
                    <dd className="mt-1 text-sm font-semibold text-slate-900">
                      {vista.persona.apellido_paterno}
                    </dd>
                  </div>

                  <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3">
                    <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">
                      Apellido materno
                    </dt>
                    <dd className="mt-1 text-sm font-semibold text-slate-900">
                      {vista.persona.apellido_materno || "—"}
                    </dd>
                  </div>

                  <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3">
                    <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">
                      Fecha de nacimiento / Género
                    </dt>
                    <dd className="mt-1 text-sm font-semibold text-slate-900">
                      {formatearFechaSoloLectura(vista.persona.fecha_nacimiento)}{" "}
                      <span className="font-normal text-slate-500">
                        · {etiquetaGenero(vista.persona.genero)}
                      </span>
                    </dd>
                  </div>

                  <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3">
                    <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">
                      Función en padrón
                    </dt>
                    <dd className="mt-1 text-sm font-semibold text-slate-900">
                      {ETIQUETAS_ROL_CEDULA[vista.persona.funcion]}
                    </dd>
                  </div>

                  <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3">
                    <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">
                      Liga de origen
                    </dt>
                    <dd className="mt-1 text-sm font-semibold text-slate-900">
                      {vista.persona.liga_nombre ||
                        vista.persona.liga_origen_texto ||
                        "Sin liga asignada"}
                    </dd>
                  </div>

                  <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 sm:col-span-2">
                    <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">
                      Lugar de residencia / Ciudad
                    </dt>
                    <dd className="mt-1 text-sm font-semibold text-slate-900">
                      {vista.persona.lugar_residencia || "No especificado"}
                    </dd>
                  </div>
                </dl>
              ) : (
                /* Formulario de edición exclusiva para ADMIN */
                <form
                  onSubmit={handleGuardarEdicionAdmin}
                  className="space-y-4"
                >
                  <div className="rounded-lg border border-sky-200 bg-sky-50 p-3 text-xs text-sky-900">
                    Modo edición de Administrador habilitado. Los cambios se
                    guardarán directamente en el padrón oficial{" "}
                    <code className="font-mono">public.personas</code>.
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label htmlFor="edit-curp">CURP *</Label>
                      <Input
                        id="edit-curp"
                        required
                        maxLength={18}
                        value={formState.curp}
                        onChange={(e) =>
                          handleCurpEdicionAdminChange(e.target.value)
                        }
                        className="min-h-11 font-mono uppercase"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="edit-folio-sired">
                        Folio SIRED (vacío = Pendiente)
                      </Label>
                      <Input
                        id="edit-folio-sired"
                        maxLength={40}
                        placeholder="Ej. CHIS-2026-0123"
                        value={formState.folio_sired}
                        onChange={(e) =>
                          setFormState((prev) => ({
                            ...prev,
                            folio_sired: e.target.value.toUpperCase(),
                          }))
                        }
                        className="min-h-11 font-mono uppercase"
                      />
                    </div>

                    <div className="space-y-1.5 sm:col-span-2">
                      <Label htmlFor="edit-nombres">Nombre(s) *</Label>
                      <Input
                        id="edit-nombres"
                        required
                        maxLength={120}
                        value={formState.nombres}
                        onChange={(e) =>
                          setFormState((prev) => ({
                            ...prev,
                            nombres: e.target.value,
                          }))
                        }
                        className="min-h-11 uppercase"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="edit-ap-paterno">
                        Apellido paterno *
                      </Label>
                      <Input
                        id="edit-ap-paterno"
                        required
                        maxLength={120}
                        value={formState.apellido_paterno}
                        onChange={(e) =>
                          setFormState((prev) => ({
                            ...prev,
                            apellido_paterno: e.target.value,
                          }))
                        }
                        className="min-h-11 uppercase"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="edit-ap-materno">Apellido materno</Label>
                      <Input
                        id="edit-ap-materno"
                        maxLength={120}
                        value={formState.apellido_materno}
                        onChange={(e) =>
                          setFormState((prev) => ({
                            ...prev,
                            apellido_materno: e.target.value,
                          }))
                        }
                        className="min-h-11 uppercase"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="edit-fecha-nac">
                        Fecha de nacimiento *
                      </Label>
                      <Input
                        id="edit-fecha-nac"
                        type="date"
                        required
                        value={formState.fecha_nacimiento}
                        onChange={(e) =>
                          setFormState((prev) => ({
                            ...prev,
                            fecha_nacimiento: e.target.value,
                          }))
                        }
                        className="min-h-11"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="edit-funcion">Función *</Label>
                      <select
                        id="edit-funcion"
                        value={formState.funcion}
                        onChange={(e) =>
                          setFormState((prev) => ({
                            ...prev,
                            funcion: e.target.value as RolCedula,
                          }))
                        }
                        className={selectClasses()}
                      >
                        {ROLES_CEDULA.map((rol) => (
                          <option key={rol} value={rol}>
                            {ETIQUETAS_ROL_CEDULA[rol]}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="edit-liga">Liga de origen</Label>
                      <select
                        id="edit-liga"
                        value={formState.liga_origen_id}
                        onChange={(e) =>
                          setFormState((prev) => ({
                            ...prev,
                            liga_origen_id: e.target.value,
                          }))
                        }
                        className={selectClasses()}
                      >
                        <option value="">Sin liga vinculada</option>
                        {ligas.map((liga) => (
                          <option key={liga.id} value={liga.id}>
                            {liga.nombre}
                            {liga.municipio ? ` (${liga.municipio})` : ""}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="edit-residencia">
                        Lugar de residencia
                      </Label>
                      <Input
                        id="edit-residencia"
                        maxLength={120}
                        placeholder="Ej. Tuxtla Gutiérrez, Chiapas"
                        value={formState.lugar_residencia}
                        onChange={(e) =>
                          setFormState((prev) => ({
                            ...prev,
                            lugar_residencia: e.target.value,
                          }))
                        }
                        className="min-h-11"
                      />
                    </div>
                  </div>

                  <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
                    <Button
                      type="button"
                      variant="outline"
                      disabled={isSaving}
                      onClick={() => cargarFichaEnEstado(vista.persona)}
                      className="min-h-11"
                    >
                      Cancelar
                    </Button>
                    <Button
                      type="submit"
                      disabled={isSaving}
                      className="min-h-11 bg-sky-600 text-white hover:bg-sky-700"
                    >
                      <Save className="h-4 w-4" />
                      {isSaving ? "Guardando..." : "Guardar cambios"}
                    </Button>
                  </div>
                </form>
              )}
            </CardContent>
          </Card>

          {/* Columna lateral: Bloque Fotografía Oficial del Atleta (preparado para 2.2) */}
          <Card className="h-fit">
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-base">
                <Camera className="h-4 w-4 text-emerald-600" />
                Fotografía Oficial del Atleta
              </CardTitle>
              <CardDescription className="text-xs">
                Imagen utilizada en Cédula Oficial y validación en mesa.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex aspect-square w-full flex-col items-center justify-center overflow-hidden rounded-xl border-2 border-dashed border-slate-200 bg-slate-50">
                {vista.persona.foto_url && !fotoConError ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={vista.persona.foto_url}
                    alt={`Fotografía oficial de ${nombreCompleto(vista.persona)}`}
                    onError={() => setFotoConError(true)}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex flex-col items-center justify-center px-4 text-center">
                    <div className="flex h-14 w-14 items-center justify-center rounded-full bg-slate-200/80 text-slate-500">
                      <Camera className="h-7 w-7" />
                    </div>
                    <p className="mt-3 text-sm font-semibold text-slate-700">
                      Sin fotografía
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      Aún no se ha cargado una fotografía oficial para este
                      registro.
                    </p>
                  </div>
                )}
              </div>

              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600">
                <p className="font-medium text-slate-800">
                  Carga y compresión WebP (Próximamente — 2.2)
                </p>
                <p className="mt-1 leading-relaxed">
                  Aquí podrás tomar o seleccionar la foto del atleta con
                  compresión automática en navegador (&le; 150 KB, máx. 600x600
                  px).
                </p>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* VISTA 2: ALTA NUEVA EN PADRÓN (CURP NO ENCONTRADA) */}
      {vista.tipo === "alta" && (
        <Card className="border-emerald-200">
          <CardHeader className="border-b border-slate-100 pb-4">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="success" className="gap-1">
                <UserPlus className="h-3.5 w-3.5" />
                Alta Nueva en Padrón
              </Badge>
              <Badge variant="warning">
                {esAdmin ? "SIRED Opcional" : "Entrará como Pendiente SIRED"}
              </Badge>
            </div>
            <CardTitle className="pt-1 text-xl text-slate-900">
              Registrar nueva persona en A.V.E.CH.
            </CardTitle>
            <CardDescription>
              La CURP{" "}
              <span className="font-mono font-semibold text-slate-800">
                {vista.curp}
              </span>{" "}
              no existe aún en el padrón. Verifica los datos derivados y
              completa el registro.
            </CardDescription>
          </CardHeader>

          <CardContent className="pt-5">
            <form onSubmit={handleRegistrarPersona} className="space-y-5">
              {/* Resumen auto-calculado desde CURP */}
              <div className="grid grid-cols-1 gap-3 rounded-lg border border-emerald-200 bg-emerald-50/70 p-3.5 sm:grid-cols-3">
                <div>
                  <p className="text-xs font-medium text-emerald-800">
                    CURP validada
                  </p>
                  <p className="mt-0.5 font-mono text-sm font-bold text-emerald-950">
                    {vista.curp}
                  </p>
                </div>
                <div>
                  <p className="text-xs font-medium text-emerald-800">
                    Fecha nacimiento sugerida
                  </p>
                  <p className="mt-0.5 text-sm font-bold text-emerald-950">
                    {formatearFechaSoloLectura(vista.fechaSugerida)}
                  </p>
                </div>
                <div>
                  <p className="text-xs font-medium text-emerald-800">
                    Género sugerido (CURP)
                  </p>
                  <p className="mt-0.5 text-sm font-bold text-emerald-950">
                    {etiquetaGenero(vista.generoSugerido)}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="alta-nombres">Nombre(s) *</Label>
                  <Input
                    id="alta-nombres"
                    required
                    maxLength={120}
                    placeholder="Ej. MARÍA FERNANDA"
                    value={formState.nombres}
                    onChange={(e) =>
                      setFormState((prev) => ({
                        ...prev,
                        nombres: e.target.value,
                      }))
                    }
                    className="min-h-11 uppercase"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="alta-ap-paterno">Apellido paterno *</Label>
                  <Input
                    id="alta-ap-paterno"
                    required
                    maxLength={120}
                    placeholder="Ej. LÓPEZ"
                    value={formState.apellido_paterno}
                    onChange={(e) =>
                      setFormState((prev) => ({
                        ...prev,
                        apellido_paterno: e.target.value,
                      }))
                    }
                    className="min-h-11 uppercase"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="alta-ap-materno">Apellido materno</Label>
                  <Input
                    id="alta-ap-materno"
                    maxLength={120}
                    placeholder="Ej. HERNÁNDEZ (opcional)"
                    value={formState.apellido_materno}
                    onChange={(e) =>
                      setFormState((prev) => ({
                        ...prev,
                        apellido_materno: e.target.value,
                      }))
                    }
                    className="min-h-11 uppercase"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="alta-fecha-nac">
                    Fecha de nacimiento * (calculada desde CURP)
                  </Label>
                  <Input
                    id="alta-fecha-nac"
                    type="date"
                    required
                    value={formState.fecha_nacimiento}
                    onChange={(e) =>
                      setFormState((prev) => ({
                        ...prev,
                        fecha_nacimiento: e.target.value,
                      }))
                    }
                    className="min-h-11"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="alta-funcion">Función *</Label>
                  <select
                    id="alta-funcion"
                    value={formState.funcion}
                    onChange={(e) =>
                      setFormState((prev) => ({
                        ...prev,
                        funcion: e.target.value as RolCedula,
                      }))
                    }
                    className={selectClasses()}
                  >
                    {ROLES_CEDULA.map((rol) => (
                      <option key={rol} value={rol}>
                        {ETIQUETAS_ROL_CEDULA[rol]}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="alta-liga">Liga de origen</Label>
                  <select
                    id="alta-liga"
                    value={formState.liga_origen_id}
                    onChange={(e) =>
                      setFormState((prev) => ({
                        ...prev,
                        liga_origen_id: e.target.value,
                      }))
                    }
                    className={selectClasses()}
                  >
                    <option value="">Seleccionar liga (opcional)</option>
                    {ligas.map((liga) => (
                      <option key={liga.id} value={liga.id}>
                        {liga.nombre}
                        {liga.municipio ? ` (${liga.municipio})` : ""}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="alta-residencia">
                    Lugar de residencia / Ciudad
                  </Label>
                  <Input
                    id="alta-residencia"
                    maxLength={120}
                    placeholder="Ej. Tuxtla Gutiérrez, Chiapas"
                    value={formState.lugar_residencia}
                    onChange={(e) =>
                      setFormState((prev) => ({
                        ...prev,
                        lugar_residencia: e.target.value,
                      }))
                    }
                    className="min-h-11"
                  />
                </div>

                {esAdmin && (
                  <div className="space-y-1.5 sm:col-span-2">
                    <Label htmlFor="alta-folio-sired">
                      Folio SIRED (opcional — dejar vacío si está pendiente)
                    </Label>
                    <Input
                      id="alta-folio-sired"
                      maxLength={40}
                      placeholder="Ej. CHIS-2026-0123"
                      value={formState.folio_sired}
                      onChange={(e) =>
                        setFormState((prev) => ({
                          ...prev,
                          folio_sired: e.target.value.toUpperCase(),
                        }))
                      }
                      className="min-h-11 font-mono uppercase"
                    />
                  </div>
                )}
              </div>

              {!esAdmin && (
                <div className="flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-950">
                  <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                  <p className="leading-relaxed">
                    Este registro se guardará automáticamente con{" "}
                    <strong>Folio SIRED Pendiente</strong> y aparecerá en la
                    bandeja de la Directiva para su validación. Una vez
                    guardado, los datos biográficos quedarán protegidos contra
                    edición.
                  </p>
                </div>
              )}

              <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
                <Button
                  type="button"
                  variant="outline"
                  disabled={isSaving}
                  onClick={handleLimpiarBusqueda}
                  className="min-h-11"
                >
                  Cancelar
                </Button>
                <Button
                  type="submit"
                  disabled={isSaving}
                  className="min-h-11 bg-emerald-600 text-white hover:bg-emerald-700"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  {isSaving ? "Registrando..." : "Registrar en Padrón"}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
