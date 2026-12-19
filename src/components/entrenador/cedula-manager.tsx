"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { toast } from "sonner";
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Building2,
  Camera,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Edit3,
  Info,
  Lock,
  Shield,
  Shirt,
  Trash2,
  Trophy,
  UserCheck,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import {
  actualizarIntegranteCedulaAction,
  agregarIntegranteCedulaAction,
  eliminarIntegranteCedulaAction,
  type CedulaEquipoContext,
  type IntegranteCedulaView,
} from "@/lib/actions/cedula";
import type { LigaSelectOption, PersonaFicha } from "@/lib/actions/personas";
import {
  esRolJugadorCedula,
  ETIQUETAS_ROL_CEDULA,
  formatearFechaSoloLectura,
  validarGeneroParaRamaCategoria,
  type RolCedula,
} from "@/lib/personas/curp";
import { BuscadorCurpFicha } from "@/components/personas/buscador-curp-ficha";
import {
  FotoPersonaUploader,
  type FotoActualizadaPayload,
} from "@/components/personas/foto-persona-uploader";
import { DescargarCedulaPdfButton } from "@/components/pdf/descargar-cedula-pdf-button";
import { DescargarRosterPdfButton } from "@/components/pdf/descargar-roster-pdf-button";
import { evaluarElegibilidadCedulaPdf } from "@/lib/pdf/cedula-elegibilidad";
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

interface CedulaManagerProps {
  equipo: CedulaEquipoContext;
  integrantesIniciales: IntegranteCedulaView[];
  ligasActivas: LigaSelectOption[];
}

const ROLES_JUGADOR: RolCedula[] = ["JUGADOR", "CAPITAN", "LIBERO"];
const ROLES_OFICIALES: RolCedula[] = [
  "COACH",
  "ASISTENTE",
  "DELEGADO",
  "REPRESENTANTE",
  "MEDICO",
  "AUX_MEDICO",
];

const ORDEN_OFICIALES: Record<RolCedula, number> = {
  COACH: 1,
  ASISTENTE: 2,
  DELEGADO: 3,
  REPRESENTANTE: 4,
  MEDICO: 5,
  AUX_MEDICO: 6,
  CAPITAN: 99,
  LIBERO: 99,
  JUGADOR: 99,
};

function esRolJugador(rol: RolCedula): boolean {
  return esRolJugadorCedula(rol);
}

function nombreCompletoPersona(persona: PersonaFicha): string {
  return [persona.nombres, persona.apellido_paterno, persona.apellido_materno]
    .filter(Boolean)
    .join(" ");
}

function formatRama(rama: string): string {
  if (rama === "VARONIL") return "Varonil";
  if (rama === "FEMENIL") return "Femenil";
  if (rama === "MIXTO") return "Mixto";
  return rama;
}

function formatUniformes(equipo: CedulaEquipoContext): string | null {
  const parts: string[] = [];
  if (equipo.uniforme_playera_1) {
    parts.push(`1a. Playera: ${equipo.uniforme_playera_1}`);
  }
  if (equipo.uniforme_playera_2) {
    parts.push(`2a. Playera: ${equipo.uniforme_playera_2}`);
  }
  if (equipo.uniforme_short) {
    parts.push(`Short: ${equipo.uniforme_short}`);
  }
  return parts.length > 0 ? parts.join(" · ") : null;
}

function obtenerSiguienteDorsalLibre(
  integrantes: IntegranteCedulaView[]
): string {
  const ocupados = new Set(
    integrantes
      .map((item) => item.numero_playera)
      .filter((n): n is number => n !== null)
  );
  for (let n = 1; n <= 99; n += 1) {
    if (!ocupados.has(n)) return String(n);
  }
  return "";
}

function AvatarIntegrante({
  fotoUrl,
  nombre,
}: {
  fotoUrl: string | null;
  nombre: string;
}) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);

  if (fotoUrl && failedUrl !== fotoUrl) {
    return (
      /* eslint-disable-next-line @next/next/no-img-element */
      <img
        src={fotoUrl}
        alt={`Fotografía oficial de ${nombre}`}
        onError={() => setFailedUrl(fotoUrl)}
        className="h-12 w-12 shrink-0 rounded-lg border border-slate-200 bg-slate-100 object-cover"
      />
    );
  }

  return (
    <div
      aria-label="Sin fotografía oficial"
      className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg border border-dashed border-slate-300 bg-slate-100 text-slate-400"
    >
      <Camera className="h-5 w-5" />
    </div>
  );
}

export function CedulaManager({
  equipo,
  integrantesIniciales,
  ligasActivas,
}: CedulaManagerProps) {
  const edicionAbierta = equipo.torneo.edicion_abierta;
  const requiereSired = equipo.torneo.requiere_sired;
  const cupoMin = equipo.categoria.cupo_min_jugadores;
  const cupoMaxEfectivo = Math.min(equipo.categoria.cupo_max_jugadores, 14);
  const maxRefuerzos = equipo.categoria.max_refuerzos;

  const [integrantes, setIntegrantes] =
    useState<IntegranteCedulaView[]>(integrantesIniciales);

  // Panel buscador CURP
  const [mostrarBuscador, setMostrarBuscador] = useState(edicionAbierta);
  const [personaEnFicha, setPersonaEnFicha] = useState<PersonaFicha | null>(
    null
  );
  const [rolAgregar, setRolAgregar] = useState<RolCedula>("JUGADOR");
  const [dorsalAgregar, setDorsalAgregar] = useState<string>(() =>
    obtenerSiguienteDorsalLibre(integrantesIniciales)
  );
  const [errorAgregar, setErrorAgregar] = useState<string | null>(null);
  const [isAdding, startAdding] = useTransition();

  // Modal de edición de rol / dorsal
  const [editTarget, setEditTarget] = useState<IntegranteCedulaView | null>(
    null
  );
  const [rolEditar, setRolEditar] = useState<RolCedula>("JUGADOR");
  const [dorsalEditar, setDorsalEditar] = useState<string>("");
  const [errorEditar, setErrorEditar] = useState<string | null>(null);
  const [isUpdating, startUpdating] = useTransition();

  // Modal de confirmación de baja
  const [deleteTarget, setDeleteTarget] = useState<IntegranteCedulaView | null>(
    null
  );
  const [isDeleting, startDeleting] = useTransition();

  // Modal de gestión de fotografía oficial
  const [fotoTarget, setFotoTarget] = useState<IntegranteCedulaView | null>(
    null
  );

  const esRefuerzoPersona = (persona: PersonaFicha): boolean => {
    return Boolean(
      equipo.liga_id &&
        persona.liga_origen_id &&
        persona.liga_origen_id !== equipo.liga_id
    );
  };

  const jugadores = useMemo(() => {
    return integrantes
      .filter((item) => esRolJugador(item.rol_en_equipo))
      .sort((a, b) => {
        const na = a.numero_playera ?? 999;
        const nb = b.numero_playera ?? 999;
        if (na !== nb) return na - nb;
        return a.persona.apellido_paterno.localeCompare(
          b.persona.apellido_paterno,
          "es"
        );
      });
  }, [integrantes]);

  const oficiales = useMemo(() => {
    return integrantes
      .filter((item) => !esRolJugador(item.rol_en_equipo))
      .sort((a, b) => {
        const oa = ORDEN_OFICIALES[a.rol_en_equipo] ?? 50;
        const ob = ORDEN_OFICIALES[b.rol_en_equipo] ?? 50;
        if (oa !== ob) return oa - ob;
        return a.persona.apellido_paterno.localeCompare(
          b.persona.apellido_paterno,
          "es"
        );
      });
  }, [integrantes]);

  const integrantePorPersonaId = useMemo(() => {
    const map = new Map<string, IntegranteCedulaView>();
    for (const item of integrantes) {
      map.set(item.persona_id, item);
    }
    return map;
  }, [integrantes]);

  const refuerzosActuales = useMemo(() => {
    if (!equipo.liga_id) return 0;
    return jugadores.filter(
      (item) =>
        item.persona.liga_origen_id !== null &&
        item.persona.liga_origen_id !== equipo.liga_id
    ).length;
  }, [equipo.liga_id, jugadores]);

  const conteoSinFoto = useMemo(
    () => integrantes.filter((item) => !item.persona.foto_url).length,
    [integrantes]
  );

  const conteoPendientesSired = useMemo(
    () => integrantes.filter((item) => !item.persona.folio_sired).length,
    [integrantes]
  );

  const conteoJugadoresPendientesSired = useMemo(
    () => jugadores.filter((item) => !item.persona.folio_sired).length,
    [jugadores]
  );

  const personaEnFichaIntegrante = personaEnFicha
    ? (integrantePorPersonaId.get(personaEnFicha.id) ?? null)
    : null;

  const porcentajeCupo = Math.min(
    100,
    Math.round((jugadores.length / Math.max(cupoMaxEfectivo, 1)) * 100)
  );
  const cupoLleno = jugadores.length >= cupoMaxEfectivo;
  const faltanMinimo = Math.max(0, cupoMin - jugadores.length);

  const elegibilidadPdf = useMemo(
    () =>
      evaluarElegibilidadCedulaPdf({
        jugadores: jugadores.map((item) => ({
          nombreCompleto: nombreCompletoPersona(item.persona),
          numeroPlayera: item.numero_playera,
          fotoPath: item.persona.foto_path,
          folioSired: item.persona.folio_sired,
        })),
        cupoMinJugadores: cupoMin,
        cupoMaxJugadores: cupoMaxEfectivo,
        requiereSired,
      }),
    [jugadores, cupoMin, cupoMaxEfectivo, requiereSired]
  );

  const uniformesTexto = formatUniformes(equipo);

  const handleVistaBuscadorChange = (persona: PersonaFicha | null) => {
    setPersonaEnFicha(persona);
    setErrorAgregar(null);
    if (!persona) return;

    const validacionRama = validarGeneroParaRamaCategoria(
      persona.curp,
      equipo.categoria.rama
    );
    const bloqueadoJugador =
      !validacionRama.valido || jugadores.length >= cupoMaxEfectivo;

    const rolSugerido: RolCedula =
      esRolJugador(persona.funcion) && bloqueadoJugador
        ? "COACH"
        : persona.funcion;
    setRolAgregar(rolSugerido);
    if (esRolJugador(rolSugerido)) {
      setDorsalAgregar(obtenerSiguienteDorsalLibre(integrantes));
    } else {
      setDorsalAgregar("");
    }
  };

  const handlePersonaEncontradaBuscador = (persona: PersonaFicha) => {
    if (integrantePorPersonaId.has(persona.id)) return;
    const validacionRama = validarGeneroParaRamaCategoria(
      persona.curp,
      equipo.categoria.rama
    );
    if (!validacionRama.valido && validacionRama.mensajeError) {
      toast.warning(
        `${validacionRama.mensajeError} Solo puedes asignarlo(a) con un rol de Cuerpo Técnico / Oficiales.`
      );
    }
  };

  const handleFotoActualizada = (
    personaId: string,
    payload: FotoActualizadaPayload
  ) => {
    setIntegrantes((prev) =>
      prev.map((item) =>
        item.persona_id === personaId
          ? {
              ...item,
              persona: {
                ...item.persona,
                foto_path: payload.foto_path,
                foto_url: payload.foto_url,
              },
            }
          : item
      )
    );

    setFotoTarget((prev) => {
      if (!prev || prev.persona_id !== personaId) return prev;
      return {
        ...prev,
        persona: {
          ...prev.persona,
          foto_path: payload.foto_path,
          foto_url: payload.foto_url,
        },
      };
    });
  };

  const handleAgregarACedula = (
    event: React.FormEvent<HTMLFormElement>,
    persona: PersonaFicha
  ) => {
    event.preventDefault();
    if (!edicionAbierta) return;
    setErrorAgregar(null);

    const esJugador = esRolJugador(rolAgregar);

    if (esJugador) {
      const validacionRama = validarGeneroParaRamaCategoria(
        persona.curp,
        equipo.categoria.rama
      );
      if (!validacionRama.valido) {
        const msg =
          validacionRama.mensajeError ??
          "El género de la CURP no coincide con la rama de esta categoría.";
        setErrorAgregar(msg);
        toast.error(msg);
        return;
      }
    }

    const numeroPlayera = esJugador ? Number.parseInt(dorsalAgregar, 10) : null;

    if (
      esJugador &&
      (numeroPlayera === null ||
        Number.isNaN(numeroPlayera) ||
        numeroPlayera < 1 ||
        numeroPlayera > 99)
    ) {
      const msg = "Ingresa un número de playera válido entre 1 y 99.";
      setErrorAgregar(msg);
      toast.error(msg);
      return;
    }

    startAdding(async () => {
      const res = await agregarIntegranteCedulaAction({
        equipo_id: equipo.id,
        persona_id: persona.id,
        rol_en_equipo: rolAgregar,
        numero_playera: numeroPlayera,
      });

      if (!res.ok || !res.data) {
        const msg =
          res.error ?? "No se pudo agregar al integrante en la cédula.";
        setErrorAgregar(msg);
        toast.error(msg);
        return;
      }

      const nuevo = res.data;
      const listaActualizada = [...integrantes, nuevo];
      setIntegrantes(listaActualizada);
      setDorsalAgregar(obtenerSiguienteDorsalLibre(listaActualizada));
      toast.success(
        `${nombreCompletoPersona(nuevo.persona)} agregado(a) como ${ETIQUETAS_ROL_CEDULA[nuevo.rol_en_equipo]}${
          nuevo.numero_playera ? ` (#${nuevo.numero_playera})` : ""
        }.`
      );
    });
  };

  const abrirModalEditar = (item: IntegranteCedulaView) => {
    if (!edicionAbierta) return;
    setEditTarget(item);
    setRolEditar(item.rol_en_equipo);
    setDorsalEditar(
      item.numero_playera !== null ? String(item.numero_playera) : ""
    );
    setErrorEditar(null);
  };

  const handleGuardarEdicion = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!editTarget || !edicionAbierta) return;
    setErrorEditar(null);

    const esJugador = esRolJugador(rolEditar);

    if (esJugador) {
      const validacionRama = validarGeneroParaRamaCategoria(
        editTarget.persona.curp,
        equipo.categoria.rama
      );
      if (!validacionRama.valido) {
        const msg =
          validacionRama.mensajeError ??
          "El género de la CURP no coincide con la rama de esta categoría.";
        setErrorEditar(msg);
        toast.error(msg);
        return;
      }
    }

    const numeroPlayera = esJugador ? Number.parseInt(dorsalEditar, 10) : null;

    if (
      esJugador &&
      (numeroPlayera === null ||
        Number.isNaN(numeroPlayera) ||
        numeroPlayera < 1 ||
        numeroPlayera > 99)
    ) {
      const msg = "Ingresa un número de playera válido entre 1 y 99.";
      setErrorEditar(msg);
      toast.error(msg);
      return;
    }

    startUpdating(async () => {
      const res = await actualizarIntegranteCedulaAction({
        integrante_id: editTarget.id,
        equipo_id: equipo.id,
        rol_en_equipo: rolEditar,
        numero_playera: numeroPlayera,
      });

      if (!res.ok || !res.data) {
        const msg = res.error ?? "No se pudieron guardar los cambios.";
        setErrorEditar(msg);
        toast.error(msg);
        return;
      }

      const actualizado = res.data;
      setIntegrantes((prev) =>
        prev.map((item) => (item.id === actualizado.id ? actualizado : item))
      );
      setEditTarget(null);
      toast.success(
        `Integrante actualizado: ${ETIQUETAS_ROL_CEDULA[actualizado.rol_en_equipo]}${
          actualizado.numero_playera ? ` (#${actualizado.numero_playera})` : ""
        }.`
      );
    });
  };

  const handleConfirmarEliminar = () => {
    if (!deleteTarget || !edicionAbierta) return;
    const objetivo = deleteTarget;

    startDeleting(async () => {
      const res = await eliminarIntegranteCedulaAction({
        integrante_id: objetivo.id,
        equipo_id: equipo.id,
      });

      if (!res.ok) {
        toast.error(res.error ?? "No se pudo quitar al integrante.");
        return;
      }

      setIntegrantes((prev) => prev.filter((item) => item.id !== objetivo.id));
      setDeleteTarget(null);
      toast.success(
        `${nombreCompletoPersona(objetivo.persona)} fue retirado(a) de la cédula.`
      );
    });
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {/* Barra superior de navegación y acción informativa PDF */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Link
          href="/entrenador/equipos"
          className="inline-flex min-h-11 w-fit items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 shadow-xs transition-colors hover:bg-slate-100 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4 text-emerald-600" />
          Volver a Mis Equipos
        </Link>

        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
          <DescargarCedulaPdfButton
            equipoId={equipo.id}
            equipoNombre={equipo.nombre}
            label="Descargar Cédula Oficial (PDF)"
            disabled={!elegibilidadPdf.elegible}
            disabledReason={
              elegibilidadPdf.motivosBloqueo[0] ??
              "Completa los requisitos obligatorios para habilitar la descarga."
            }
            className={
              elegibilidadPdf.elegible
                ? "w-full bg-sky-700 text-white hover:bg-sky-800 sm:w-auto"
                : "w-full cursor-not-allowed bg-slate-200 text-slate-600 hover:bg-slate-200 sm:w-auto"
            }
          />
          <DescargarRosterPdfButton
            equipoId={equipo.id}
            equipoNombre={equipo.nombre}
            label="Descargar Roster Oficial (PDF)"
            variant={elegibilidadPdf.elegible ? "outline" : "secondary"}
            disabled={!elegibilidadPdf.elegible}
            disabledReason={
              elegibilidadPdf.motivosBloqueo[0] ??
              "Completa los requisitos obligatorios para habilitar la descarga."
            }
            className={
              elegibilidadPdf.elegible
                ? "w-full border-slate-300 bg-white text-slate-800 hover:bg-slate-100 hover:text-slate-950 sm:w-auto"
                : "w-full cursor-not-allowed bg-slate-200 text-slate-600 hover:bg-slate-200 sm:w-auto"
            }
          />
        </div>
      </div>

      {/* Encabezado resumido del equipo */}
      <Card className="border-slate-200">
        <CardHeader className="pb-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="success" className="gap-1">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Equipo Aprobado
                </Badge>
                <Badge
                  variant={edicionAbierta ? "success" : "secondary"}
                  className="gap-1"
                >
                  {edicionAbierta ? (
                    <CheckCircle2 className="h-3.5 w-3.5" />
                  ) : (
                    <Lock className="h-3.5 w-3.5" />
                  )}
                  Torneo {edicionAbierta ? "Abierto" : "Cerrado"}
                </Badge>
                <Badge variant={requiereSired ? "default" : "secondary"}>
                  {requiereSired
                    ? "SIRED Obligatorio"
                    : "SIRED Opcional (Promocional)"}
                </Badge>
                {equipo.categoria.permite_doble_participacion && (
                  <Badge variant="default">Doble participación permitida</Badge>
                )}
              </div>

              <CardTitle className="pt-1 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
                {equipo.nombre}
              </CardTitle>

              <CardDescription className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-slate-600">
                <span className="inline-flex items-center gap-1.5 font-medium text-slate-800">
                  <Trophy className="h-4 w-4 text-sky-600" />
                  {equipo.torneo.nombre}
                </span>
                <span>·</span>
                <span className="inline-flex items-center gap-1 font-medium text-slate-800">
                  <Shield className="h-4 w-4 text-emerald-600" />
                  {equipo.categoria.nombre} ({formatRama(equipo.categoria.rama)})
                </span>
                {(equipo.categoria.anio_nacimiento_min ||
                  equipo.categoria.anio_nacimiento_max) && (
                  <>
                    <span>·</span>
                    <span>
                      Nac.{" "}
                      {equipo.categoria.anio_nacimiento_min ?? "—"} a{" "}
                      {equipo.categoria.anio_nacimiento_max ?? "—"}
                    </span>
                  </>
                )}
              </CardDescription>
            </div>
          </div>

          <div className="mt-3 flex flex-wrap gap-x-6 gap-y-2 border-t border-slate-100 pt-3 text-xs text-slate-600">
            <div className="flex items-center gap-1.5">
              <Building2 className="h-4 w-4 shrink-0 text-slate-400" />
              <span>
                <strong>Liga:</strong> {equipo.liga?.nombre ?? "Sin liga"}
                {" · "}
                <strong>Club:</strong> {equipo.club?.nombre ?? "Sin club"}
              </span>
            </div>

            {uniformesTexto && (
              <div className="flex items-center gap-1.5">
                <Shirt className="h-4 w-4 shrink-0 text-slate-400" />
                <span>{uniformesTexto}</span>
              </div>
            )}

            {equipo.liga_id && (
              <div className="flex items-center gap-1.5">
                <Info className="h-4 w-4 shrink-0 text-slate-400" />
                <span>
                  <strong>Refuerzos de otra liga:</strong> {refuerzosActuales} /{" "}
                  {maxRefuerzos}
                </span>
              </div>
            )}
          </div>
        </CardHeader>
      </Card>

      {/* Banner estricto de solo lectura cuando torneo.edicion_abierta === false */}
      {!edicionAbierta && (
        <div
          role="status"
          className="flex items-start gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950"
        >
          <Lock className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
          <div className="space-y-1">
            <p className="font-semibold">
              Edición cerrada por la Directiva — Cédula en modo solo lectura
            </p>
            <p className="text-xs leading-relaxed text-amber-900">
              El Administrador cerró las modificaciones para{" "}
              <strong>{equipo.torneo.nombre}</strong>. Puedes consultar la
              integración actual de tu equipo y descargar la Cédula y el Roster
              Oficial (PDF) si cumple los requisitos, pero no es posible agregar,
              editar, quitar integrantes ni modificar fotografías hasta que el
              torneo vuelva a abrirse.
            </p>
          </div>
        </div>
      )}

      {/* Checklist de elegibilidad para emisión de Cédula Oficial PDF */}
      {!elegibilidadPdf.elegible && (
        <div
          role="region"
          aria-label="Requisitos para descargar Cédula Oficial PDF"
          className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 text-sm text-amber-950"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
            <div className="min-w-0 flex-1 space-y-2.5">
              <div>
                <p className="font-semibold text-amber-950">
                  Descarga de Cédula y Roster Oficial (PDF) bloqueada hasta
                  cumplir requisitos de elegibilidad
                </p>
                <p className="mt-0.5 text-xs text-amber-900">
                  Los puestos de Cuerpo Técnico / Oficiales son opcionales y no
                  bloquean la descarga.
                </p>
              </div>

              <ul className="space-y-1.5 text-xs">
                {elegibilidadPdf.requisitos.map((req) => (
                  <li
                    key={req.id}
                    className={`flex items-start gap-2 rounded-lg border px-3 py-2 ${
                      req.cumplido
                        ? "border-emerald-200 bg-emerald-50/80 text-emerald-900"
                        : "border-amber-300 bg-white text-slate-800"
                    }`}
                  >
                    {req.cumplido ? (
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                    ) : (
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                    )}
                    <div className="min-w-0">
                      <p className="font-semibold">{req.titulo}</p>
                      <p className="mt-0.5 leading-relaxed text-slate-600">
                        {req.detalle}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}

      {/* Aviso de obligatoriedad SIRED si hay integrantes pendientes */}
      {requiereSired && conteoPendientesSired > 0 && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50/80 p-4 text-sm text-amber-950"
        >
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
          <div className="space-y-0.5">
            <p className="font-semibold">
              Atención SIRED obligatorio: tienes {conteoPendientesSired}{" "}
              integrante(s) con Folio SIRED pendiente
              {conteoJugadoresPendientesSired > 0
                ? ` (${conteoJugadoresPendientesSired} jugador(es))`
                : ""}
            </p>
            <p className="text-xs leading-relaxed text-amber-900">
              Este torneo es federado (SIRED obligatorio). Los integrantes sin
              folio aparecen automáticamente en la bandeja de la Directiva para
              su validación y asignación antes de emitir la cédula oficial.
            </p>
          </div>
        </div>
      )}

      {/* Tarjetas resumen de cupo, oficiales y completitud */}
      <section
        aria-label="Resumen de la cédula"
        className="grid grid-cols-1 gap-4 sm:grid-cols-3"
      >
        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="text-sm font-medium text-slate-600">
                Jugadores en cancha
              </CardTitle>
              <Badge
                variant={
                  cupoLleno
                    ? "success"
                    : faltanMinimo === 0
                      ? "default"
                      : "warning"
                }
              >
                {cupoLleno
                  ? "Cupo completo"
                  : faltanMinimo === 0
                    ? "Mínimo cubierto"
                    : `Faltan ${faltanMinimo}`}
              </Badge>
            </div>
            <div className="flex items-baseline gap-1.5 pt-1">
              <span className="text-3xl font-bold tracking-tight text-slate-900">
                {jugadores.length}
              </span>
              <span className="text-sm font-medium text-slate-500">
                / {cupoMaxEfectivo} máx.
              </span>
            </div>
            <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className={`h-full rounded-full transition-all ${
                  faltanMinimo === 0 ? "bg-emerald-600" : "bg-amber-500"
                }`}
                style={{ width: `${porcentajeCupo}%` }}
              />
            </div>
            <CardDescription className="pt-1 text-xs">
              Cupo requerido: mín. {cupoMin} · máx. {cupoMaxEfectivo} jugadores
              {equipo.liga_id
                ? ` · Refuerzos ${refuerzosActuales}/${maxRefuerzos}`
                : ""}
            </CardDescription>
          </CardHeader>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="text-sm font-medium text-slate-600">
                Cuerpo Técnico / Oficiales
              </CardTitle>
              <Badge variant="secondary">Oficiales</Badge>
            </div>
            <div className="pt-1 text-3xl font-bold tracking-tight text-slate-900">
              {oficiales.length}
            </div>
            <CardDescription className="text-xs">
              Coach (ET), Asistente (AE), Delegado, Representante, Médico y Aux.
              Médico.
            </CardDescription>
          </CardHeader>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="text-sm font-medium text-slate-600">
                SIRED y Fotografías
              </CardTitle>
              <Badge
                variant={
                  (requiereSired && conteoPendientesSired > 0) ||
                  conteoSinFoto > 0
                    ? "warning"
                    : "success"
                }
              >
                {integrantes.length === 0
                  ? "Sin integrantes"
                  : conteoSinFoto === 0 &&
                      (!requiereSired || conteoPendientesSired === 0)
                    ? "Al día"
                    : "Por completar"}
              </Badge>
            </div>
            <div className="space-y-1 pt-1 text-sm text-slate-700">
              <p>
                <strong className="text-slate-900">
                  {conteoPendientesSired}
                </strong>{" "}
                pendiente(s) de Folio SIRED
              </p>
              <p>
                <strong className="text-slate-900">{conteoSinFoto}</strong> sin
                fotografía oficial
              </p>
            </div>
            <CardDescription className="text-xs">
              {requiereSired
                ? "Folio SIRED obligatorio en este torneo."
                : "Torneo promocional: se permite sin folio SIRED."}
            </CardDescription>
          </CardHeader>
        </Card>
      </section>

      {/* Sección de incorporación por CURP exacta (solo cuando torneo está abierto) */}
      {edicionAbierta && (
        <Card className="border-emerald-200 bg-white">
          <CardHeader className="pb-3">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-1">
                <CardTitle className="flex items-center gap-2 text-lg text-slate-900">
                  <UserPlus className="h-5 w-5 text-emerald-600" />
                  Incorporar integrante por CURP exacta
                </CardTitle>
                <CardDescription>
                  Verifica por CURP de 18 caracteres. Si ya existe en el padrón
                  verás sus datos protegidos en solo lectura; si es nueva podrás
                  registrarla como Pendiente SIRED e inscribirla al equipo.
                </CardDescription>
              </div>
              <Button
                type="button"
                variant="outline"
                onClick={() => setMostrarBuscador((prev) => !prev)}
                className="min-h-11 w-full shrink-0 sm:w-auto"
              >
                {mostrarBuscador ? (
                  <>
                    <ChevronUp className="h-4 w-4" />
                    Ocultar buscador
                  </>
                ) : (
                  <>
                    <ChevronDown className="h-4 w-4" />
                    Agregar por CURP
                  </>
                )}
              </Button>
            </div>
          </CardHeader>

          {mostrarBuscador && (
            <CardContent className="border-t border-slate-100 pt-5">
              <BuscadorCurpFicha
                rolUsuario="ENTRENADOR"
                ligas={ligasActivas}
                ramaRestriccion={equipo.categoria.rama}
                permitirBusquedaNombre={false}
                permitirGestionFoto={
                  edicionAbierta && Boolean(personaEnFichaIntegrante)
                }
                syncUrl={false}
                onPersonaEncontrada={handlePersonaEncontradaBuscador}
                onVistaChange={handleVistaBuscadorChange}
                onFotoPersonaActualizada={handleFotoActualizada}
                renderSeccionInferiorFicha={(persona) => {
                  const yaEnEquipo = integrantePorPersonaId.get(persona.id);

                  if (yaEnEquipo) {
                    return (
                      <div className="flex flex-col gap-3 rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 sm:flex-row sm:items-center sm:justify-between">
                        <div className="flex items-start gap-2.5 text-sm text-emerald-950">
                          <UserCheck className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700" />
                          <div>
                            <p className="font-semibold">
                              Ya inscrito(a) en esta cédula como{" "}
                              {ETIQUETAS_ROL_CEDULA[yaEnEquipo.rol_en_equipo]}
                              {yaEnEquipo.numero_playera !== null
                                ? ` · Playera #${yaEnEquipo.numero_playera}`
                                : ""}
                            </p>
                            <p className="mt-0.5 text-xs text-emerald-800">
                              Puedes subir o actualizar su fotografía oficial en
                              el panel contiguo, o editar su rol/dorsal desde el
                              listado inferior.
                            </p>
                          </div>
                        </div>
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => abrirModalEditar(yaEnEquipo)}
                          className="min-h-11 shrink-0 border-emerald-300 bg-white text-emerald-800 hover:bg-emerald-100"
                        >
                          <Edit3 className="h-4 w-4" />
                          Editar en cédula
                        </Button>
                      </div>
                    );
                  }

                  const esJugadorSeleccionado = esRolJugador(rolAgregar);
                  const validacionRama = validarGeneroParaRamaCategoria(
                    persona.curp,
                    equipo.categoria.rama
                  );
                  const bloqueadoPorRama = !validacionRama.valido;
                  const rolBloqueadoPorRama =
                    esJugadorSeleccionado && bloqueadoPorRama;
                  const esRefuerzo = esRefuerzoPersona(persona);
                  const bloqueadoPorCupo =
                    esJugadorSeleccionado && !bloqueadoPorRama && cupoLleno;
                  const bloqueadoPorRefuerzos =
                    esJugadorSeleccionado &&
                    !bloqueadoPorRama &&
                    esRefuerzo &&
                    refuerzosActuales >= maxRefuerzos;

                  return (
                    <form
                      onSubmit={(e) => handleAgregarACedula(e, persona)}
                      className="space-y-4 rounded-xl border border-emerald-200 bg-emerald-50/40 p-4"
                    >
                      <div className="space-y-0.5">
                        <h3 className="text-sm font-bold text-slate-900">
                          Asignar a la cédula de {equipo.nombre}
                        </h3>
                        <p className="text-xs text-slate-600">
                          Una vez inscrito(a) en el equipo se habilitará de
                          inmediato la carga de su fotografía oficial.
                        </p>
                      </div>

                      {errorAgregar && (
                        <div
                          role="alert"
                          className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-800"
                        >
                          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                          <span>{errorAgregar}</span>
                        </div>
                      )}

                      {bloqueadoPorRama && (
                        <div
                          role="alert"
                          className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-900"
                        >
                          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                          <div className="space-y-0.5">
                            <p className="font-semibold">
                              {validacionRama.mensajeError}
                            </p>
                            <p className="leading-relaxed text-red-800">
                              Por el género registrado en su CURP, los roles de
                              jugador (Jugador, Capitán y Líbero) están
                              bloqueados en esta categoría{" "}
                              <strong>{formatRama(equipo.categoria.rama)}</strong>
                              . Puedes incorporarlo(a) únicamente con un rol de{" "}
                              <strong>Cuerpo Técnico / Oficiales</strong> si
                              aplica.
                            </p>
                          </div>
                        </div>
                      )}

                      {bloqueadoPorCupo && (
                        <div
                          role="alert"
                          className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900"
                        >
                          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                          <span>
                            El equipo ya alcanzó el cupo máximo de{" "}
                            <strong>{cupoMaxEfectivo} jugadores</strong>. Solo
                            puedes agregarlo(a) con un rol de Cuerpo Técnico /
                            Oficiales o quitar primero a un jugador.
                          </span>
                        </div>
                      )}

                      {esJugadorSeleccionado && esRefuerzo && (
                        <div
                          role="status"
                          className={`flex items-start gap-2 rounded-lg border p-3 text-xs ${
                            bloqueadoPorRefuerzos
                              ? "border-red-200 bg-red-50 text-red-800"
                              : "border-sky-200 bg-sky-50 text-sky-900"
                          }`}
                        >
                          <Info className="mt-0.5 h-4 w-4 shrink-0" />
                          <span>
                            {maxRefuerzos === 0
                              ? `Esta persona pertenece a otra liga (${persona.liga_nombre ?? "otra liga"}) y la categoría no permite refuerzos (máx. 0).`
                              : bloqueadoPorRefuerzos
                                ? `Se alcanzó el límite de ${maxRefuerzos} refuerzo(s) de otra liga permitidos en esta categoría.`
                                : `Contará como refuerzo de otra liga (${refuerzosActuales + 1} de ${maxRefuerzos} permitidos).`}
                          </span>
                        </div>
                      )}

                      {!persona.folio_sired && requiereSired && (
                        <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                          <span>
                            Esta persona tiene estatus{" "}
                            <strong>Pendiente SIRED</strong>. Puedes inscribirla
                            ahora en tu cédula, pero necesitará folio SIRED
                            asignado por la Directiva por ser torneo federado.
                          </span>
                        </div>
                      )}

                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div className="space-y-1.5">
                          <Label htmlFor="cedula-rol-agregar">
                            Rol en el equipo *
                          </Label>
                          <select
                            id="cedula-rol-agregar"
                            value={rolAgregar}
                            onChange={(e) => {
                              const nuevoRol = e.target.value as RolCedula;
                              if (bloqueadoPorRama && esRolJugador(nuevoRol)) {
                                const msg =
                                  validacionRama.mensajeError ??
                                  "El género de la CURP no coincide con la rama de esta categoría.";
                                setErrorAgregar(msg);
                                toast.error(msg);
                                return;
                              }
                              setRolAgregar(nuevoRol);
                              setErrorAgregar(null);
                              if (esRolJugador(nuevoRol) && !dorsalAgregar) {
                                setDorsalAgregar(
                                  obtenerSiguienteDorsalLibre(integrantes)
                                );
                              }
                            }}
                            className="flex min-h-11 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
                          >
                            <optgroup
                              label={
                                bloqueadoPorRama
                                  ? "Jugadores de cancha (bloqueado por rama)"
                                  : "Jugadores de cancha"
                              }
                              disabled={bloqueadoPorRama}
                            >
                              {ROLES_JUGADOR.map((rol) => (
                                <option
                                  key={rol}
                                  value={rol}
                                  disabled={bloqueadoPorRama}
                                >
                                  {ETIQUETAS_ROL_CEDULA[rol]}
                                </option>
                              ))}
                            </optgroup>
                            <optgroup label="Cuerpo Técnico / Oficiales">
                              {ROLES_OFICIALES.map((rol) => (
                                <option key={rol} value={rol}>
                                  {ETIQUETAS_ROL_CEDULA[rol]}
                                </option>
                              ))}
                            </optgroup>
                          </select>
                        </div>

                        {esJugadorSeleccionado ? (
                          <div className="space-y-1.5">
                            <Label htmlFor="cedula-dorsal-agregar">
                              Número de playera (1–99) *
                            </Label>
                            <Input
                              id="cedula-dorsal-agregar"
                              type="number"
                              inputMode="numeric"
                              min={1}
                              max={99}
                              required
                              placeholder="Ej. 7"
                              value={dorsalAgregar}
                              onChange={(e) => {
                                setDorsalAgregar(e.target.value);
                                setErrorAgregar(null);
                              }}
                              className="min-h-11 bg-white font-mono text-base"
                            />
                          </div>
                        ) : (
                          <div className="flex items-end">
                            <p className="rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-xs text-slate-600">
                              Los roles de Cuerpo Técnico / Oficiales no llevan
                              número de playera.
                            </p>
                          </div>
                        )}
                      </div>

                      <div className="flex justify-end">
                        <Button
                          type="submit"
                          disabled={
                            isAdding ||
                            rolBloqueadoPorRama ||
                            bloqueadoPorCupo ||
                            bloqueadoPorRefuerzos
                          }
                          className="min-h-11 w-full bg-emerald-600 text-white hover:bg-emerald-700 sm:w-auto sm:px-6"
                        >
                          <UserPlus className="h-4 w-4" />
                          {isAdding ? "Agregando..." : "Agregar a la Cédula"}
                        </Button>
                      </div>
                    </form>
                  );
                }}
              />
            </CardContent>
          )}
        </Card>
      )}

      {/* SECCIÓN 1: JUGADORES */}
      <section aria-labelledby="titulo-jugadores" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Users className="h-5 w-5 text-emerald-600" />
            <h2
              id="titulo-jugadores"
              className="text-lg font-bold tracking-tight text-slate-900 sm:text-xl"
            >
              Jugadores ({jugadores.length} / {cupoMaxEfectivo})
            </h2>
          </div>
          <p className="text-xs text-slate-500">
            Mín. {cupoMin} · Máx. {cupoMaxEfectivo} · Dorsales únicos 1–99
          </p>
        </div>

        {jugadores.length === 0 ? (
          <Card>
            <CardContent className="flex flex-col items-center justify-center py-10 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-slate-100 text-slate-400">
                <Users className="h-6 w-6" />
              </div>
              <p className="mt-3 text-sm font-semibold text-slate-800">
                Aún no hay jugadores registrados en esta cédula
              </p>
              <p className="mt-1 max-w-md text-xs text-slate-500">
                {edicionAbierta
                  ? "Usa el buscador por CURP exacta arriba para verificar atletas del padrón o dar de alta nuevos jugadores."
                  : "El torneo se encuentra cerrado para edición."}
              </p>
            </CardContent>
          </Card>
        ) : (
          <>
            {/* Vista móvil (< 768px): Tarjetas */}
            <div className="space-y-3 md:hidden">
              {jugadores.map((item) => {
                const nombre = nombreCompletoPersona(item.persona);
                const esRefuerzo = esRefuerzoPersona(item.persona);

                return (
                  <Card key={item.id} className="overflow-hidden">
                    <CardContent className="space-y-3 p-4">
                      <div className="flex items-start gap-3">
                        <AvatarIntegrante
                          fotoUrl={item.persona.foto_url}
                          nombre={nombre}
                        />
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex items-start justify-between gap-2">
                            <p className="font-semibold leading-snug text-slate-900">
                              {nombre}
                            </p>
                            <span className="inline-flex h-8 min-w-10 shrink-0 items-center justify-center rounded-lg bg-slate-900 px-2 font-mono text-sm font-bold text-white">
                              #{item.numero_playera}
                            </span>
                          </div>
                          <p className="font-mono text-xs text-slate-600">
                            {item.persona.curp}
                          </p>
                          <p className="text-xs text-slate-500">
                            Nac.{" "}
                            {formatearFechaSoloLectura(
                              item.persona.fecha_nacimiento
                            )}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge
                          variant={
                            item.rol_en_equipo === "CAPITAN"
                              ? "default"
                              : item.rol_en_equipo === "LIBERO"
                                ? "warning"
                                : "secondary"
                          }
                        >
                          {ETIQUETAS_ROL_CEDULA[item.rol_en_equipo]}
                        </Badge>

                        {item.persona.folio_sired ? (
                          <Badge variant="success">
                            SIRED: {item.persona.folio_sired}
                          </Badge>
                        ) : (
                          <Badge variant="warning">
                            Pendiente SIRED
                            {requiereSired ? " (Obligatorio)" : ""}
                          </Badge>
                        )}

                        {esRefuerzo && (
                          <Badge variant="default">Refuerzo</Badge>
                        )}

                        {!item.persona.foto_url && (
                          <Badge variant="secondary">Sin foto</Badge>
                        )}
                      </div>

                      {edicionAbierta && (
                        <div className="grid grid-cols-3 gap-2 border-t border-slate-100 pt-3">
                          <Button
                            type="button"
                            variant="outline"
                            onClick={() => setFotoTarget(item)}
                            className="min-h-11 px-2 text-xs"
                          >
                            <Camera className="h-4 w-4 text-emerald-600" />
                            Foto
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            onClick={() => abrirModalEditar(item)}
                            className="min-h-11 px-2 text-xs"
                          >
                            <Edit3 className="h-4 w-4 text-sky-600" />
                            Editar
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            onClick={() => setDeleteTarget(item)}
                            className="min-h-11 border-red-200 px-2 text-xs text-red-700 hover:bg-red-50 hover:text-red-800"
                          >
                            <Trash2 className="h-4 w-4" />
                            Quitar
                          </Button>
                        </div>
                      )}
                    </CardContent>
                  </Card>
                );
              })}
            </div>

            {/* Vista escritorio (>= 768px): Tabla */}
            <Card className="hidden overflow-hidden md:block">
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-600">
                      <th className="w-16 px-4 py-3 text-center">No.</th>
                      <th className="px-4 py-3">Jugador(a)</th>
                      <th className="px-4 py-3">CURP / Nac.</th>
                      <th className="px-4 py-3">Rol</th>
                      <th className="px-4 py-3">Estatus SIRED</th>
                      {edicionAbierta && (
                        <th className="px-4 py-3 text-right">Acciones</th>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 bg-white">
                    {jugadores.map((item) => {
                      const nombre = nombreCompletoPersona(item.persona);
                      const esRefuerzo = esRefuerzoPersona(item.persona);

                      return (
                        <tr
                          key={item.id}
                          className="transition-colors hover:bg-slate-50/70"
                        >
                          <td className="px-4 py-3 text-center align-middle">
                            <span className="inline-flex h-9 min-w-10 items-center justify-center rounded-lg bg-slate-900 px-2 font-mono text-sm font-bold text-white">
                              #{item.numero_playera}
                            </span>
                          </td>

                          <td className="px-4 py-3 align-middle">
                            <div className="flex items-center gap-3">
                              <AvatarIntegrante
                                fotoUrl={item.persona.foto_url}
                                nombre={nombre}
                              />
                              <div className="min-w-0">
                                <p className="font-semibold text-slate-900">
                                  {nombre}
                                </p>
                                <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                                  <span>
                                    {item.persona.liga_nombre ||
                                      item.persona.liga_origen_texto ||
                                      "Sin liga"}
                                  </span>
                                  {esRefuerzo && (
                                    <Badge variant="default">Refuerzo</Badge>
                                  )}
                                  {!item.persona.foto_url && (
                                    <Badge variant="secondary">Sin foto</Badge>
                                  )}
                                </div>
                              </div>
                            </div>
                          </td>

                          <td className="px-4 py-3 align-middle">
                            <p className="font-mono text-xs font-medium text-slate-800">
                              {item.persona.curp}
                            </p>
                            <p className="mt-0.5 text-xs text-slate-500">
                              {formatearFechaSoloLectura(
                                item.persona.fecha_nacimiento
                              )}
                            </p>
                          </td>

                          <td className="px-4 py-3 align-middle">
                            <Badge
                              variant={
                                item.rol_en_equipo === "CAPITAN"
                                  ? "default"
                                  : item.rol_en_equipo === "LIBERO"
                                    ? "warning"
                                    : "secondary"
                              }
                            >
                              {ETIQUETAS_ROL_CEDULA[item.rol_en_equipo]}
                            </Badge>
                          </td>

                          <td className="px-4 py-3 align-middle">
                            {item.persona.folio_sired ? (
                              <Badge variant="success" className="font-mono">
                                {item.persona.folio_sired}
                              </Badge>
                            ) : (
                              <div className="space-y-0.5">
                                <Badge variant="warning">Pendiente SIRED</Badge>
                                {requiereSired && (
                                  <p className="text-[11px] font-medium text-amber-800">
                                    Obligatorio en este torneo
                                  </p>
                                )}
                              </div>
                            )}
                          </td>

                          {edicionAbierta && (
                            <td className="px-4 py-3 text-right align-middle">
                              <div className="inline-flex items-center justify-end gap-1.5">
                                <Button
                                  type="button"
                                  variant="outline"
                                  onClick={() => setFotoTarget(item)}
                                  className="min-h-11 px-3 text-xs"
                                  title="Gestionar fotografía oficial"
                                >
                                  <Camera className="h-4 w-4 text-emerald-600" />
                                  Foto
                                </Button>
                                <Button
                                  type="button"
                                  variant="outline"
                                  onClick={() => abrirModalEditar(item)}
                                  className="min-h-11 px-3 text-xs"
                                  title="Editar rol o número de playera"
                                >
                                  <Edit3 className="h-4 w-4 text-sky-600" />
                                  Editar
                                </Button>
                                <Button
                                  type="button"
                                  variant="outline"
                                  onClick={() => setDeleteTarget(item)}
                                  className="min-h-11 border-red-200 px-3 text-xs text-red-700 hover:bg-red-50 hover:text-red-800"
                                  title="Quitar de la cédula"
                                >
                                  <Trash2 className="h-4 w-4" />
                                  Quitar
                                </Button>
                              </div>
                            </td>
                          )}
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

      {/* SECCIÓN 2: CUERPO TÉCNICO / OFICIALES */}
      <section aria-labelledby="titulo-oficiales" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <UserCheck className="h-5 w-5 text-sky-600" />
            <h2
              id="titulo-oficiales"
              className="text-lg font-bold tracking-tight text-slate-900 sm:text-xl"
            >
              Cuerpo Técnico / Oficiales ({oficiales.length})
            </h2>
          </div>
          <p className="text-xs text-slate-500">
            Coach (ET), Asistente (AE), Delegado, Representante, Médico y Aux.
            Médico
          </p>
        </div>

        {oficiales.length === 0 ? (
          <Card>
            <CardContent className="flex flex-col items-center justify-center py-8 text-center">
              <p className="text-sm font-semibold text-slate-700">
                Sin integrantes de Cuerpo Técnico registrados
              </p>
              <p className="mt-1 max-w-md text-xs text-slate-500">
                {edicionAbierta
                  ? "Puedes agregar Coach, Asistente, Delegado, Representante o personal médico buscándolos por su CURP exacta."
                  : "No se registraron oficiales antes del cierre del torneo."}
              </p>
            </CardContent>
          </Card>
        ) : (
          <>
            {/* Vista móvil (< 768px): Tarjetas */}
            <div className="space-y-3 md:hidden">
              {oficiales.map((item) => {
                const nombre = nombreCompletoPersona(item.persona);

                return (
                  <Card key={item.id} className="overflow-hidden">
                    <CardContent className="space-y-3 p-4">
                      <div className="flex items-start gap-3">
                        <AvatarIntegrante
                          fotoUrl={item.persona.foto_url}
                          nombre={nombre}
                        />
                        <div className="min-w-0 flex-1 space-y-1">
                          <p className="font-semibold leading-snug text-slate-900">
                            {nombre}
                          </p>
                          <p className="font-mono text-xs text-slate-600">
                            {item.persona.curp}
                          </p>
                          <p className="text-xs text-slate-500">
                            Nac.{" "}
                            {formatearFechaSoloLectura(
                              item.persona.fecha_nacimiento
                            )}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge variant="default">
                          {ETIQUETAS_ROL_CEDULA[item.rol_en_equipo]}
                        </Badge>

                        {item.persona.folio_sired ? (
                          <Badge variant="success">
                            SIRED: {item.persona.folio_sired}
                          </Badge>
                        ) : (
                          <Badge variant="warning">Pendiente SIRED</Badge>
                        )}

                        {!item.persona.foto_url && (
                          <Badge variant="secondary">Sin foto</Badge>
                        )}
                      </div>

                      {edicionAbierta && (
                        <div className="grid grid-cols-3 gap-2 border-t border-slate-100 pt-3">
                          <Button
                            type="button"
                            variant="outline"
                            onClick={() => setFotoTarget(item)}
                            className="min-h-11 px-2 text-xs"
                          >
                            <Camera className="h-4 w-4 text-emerald-600" />
                            Foto
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            onClick={() => abrirModalEditar(item)}
                            className="min-h-11 px-2 text-xs"
                          >
                            <Edit3 className="h-4 w-4 text-sky-600" />
                            Editar
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            onClick={() => setDeleteTarget(item)}
                            className="min-h-11 border-red-200 px-2 text-xs text-red-700 hover:bg-red-50 hover:text-red-800"
                          >
                            <Trash2 className="h-4 w-4" />
                            Quitar
                          </Button>
                        </div>
                      )}
                    </CardContent>
                  </Card>
                );
              })}
            </div>

            {/* Vista escritorio (>= 768px): Tabla */}
            <Card className="hidden overflow-hidden md:block">
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-600">
                      <th className="px-4 py-3">Oficial</th>
                      <th className="px-4 py-3">CURP / Nac.</th>
                      <th className="px-4 py-3">Rol Técnico</th>
                      <th className="px-4 py-3">Estatus SIRED</th>
                      {edicionAbierta && (
                        <th className="px-4 py-3 text-right">Acciones</th>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 bg-white">
                    {oficiales.map((item) => {
                      const nombre = nombreCompletoPersona(item.persona);

                      return (
                        <tr
                          key={item.id}
                          className="transition-colors hover:bg-slate-50/70"
                        >
                          <td className="px-4 py-3 align-middle">
                            <div className="flex items-center gap-3">
                              <AvatarIntegrante
                                fotoUrl={item.persona.foto_url}
                                nombre={nombre}
                              />
                              <div className="min-w-0">
                                <p className="font-semibold text-slate-900">
                                  {nombre}
                                </p>
                                {!item.persona.foto_url && (
                                  <Badge
                                    variant="secondary"
                                    className="mt-0.5"
                                  >
                                    Sin foto
                                  </Badge>
                                )}
                              </div>
                            </div>
                          </td>

                          <td className="px-4 py-3 align-middle">
                            <p className="font-mono text-xs font-medium text-slate-800">
                              {item.persona.curp}
                            </p>
                            <p className="mt-0.5 text-xs text-slate-500">
                              {formatearFechaSoloLectura(
                                item.persona.fecha_nacimiento
                              )}
                            </p>
                          </td>

                          <td className="px-4 py-3 align-middle">
                            <Badge variant="default">
                              {ETIQUETAS_ROL_CEDULA[item.rol_en_equipo]}
                            </Badge>
                          </td>

                          <td className="px-4 py-3 align-middle">
                            {item.persona.folio_sired ? (
                              <Badge variant="success" className="font-mono">
                                {item.persona.folio_sired}
                              </Badge>
                            ) : (
                              <Badge variant="warning">Pendiente SIRED</Badge>
                            )}
                          </td>

                          {edicionAbierta && (
                            <td className="px-4 py-3 text-right align-middle">
                              <div className="inline-flex items-center justify-end gap-1.5">
                                <Button
                                  type="button"
                                  variant="outline"
                                  onClick={() => setFotoTarget(item)}
                                  className="min-h-11 px-3 text-xs"
                                >
                                  <Camera className="h-4 w-4 text-emerald-600" />
                                  Foto
                                </Button>
                                <Button
                                  type="button"
                                  variant="outline"
                                  onClick={() => abrirModalEditar(item)}
                                  className="min-h-11 px-3 text-xs"
                                >
                                  <Edit3 className="h-4 w-4 text-sky-600" />
                                  Editar
                                </Button>
                                <Button
                                  type="button"
                                  variant="outline"
                                  onClick={() => setDeleteTarget(item)}
                                  className="min-h-11 border-red-200 px-3 text-xs text-red-700 hover:bg-red-50 hover:text-red-800"
                                >
                                  <Trash2 className="h-4 w-4" />
                                  Quitar
                                </Button>
                              </div>
                            </td>
                          )}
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

      {/* MODAL: EDITAR ROL / NÚMERO DE PLAYERA */}
      {editTarget && edicionAbierta && (() => {
        const validacionRamaEditar = validarGeneroParaRamaCategoria(
          editTarget.persona.curp,
          equipo.categoria.rama
        );
        const bloqueadoPorRamaEditar = !validacionRamaEditar.valido;
        const rolEditarBloqueado =
          esRolJugador(rolEditar) && bloqueadoPorRamaEditar;

        return (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 p-0 sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-editar-integrante-titulo"
        >
          <div className="w-full rounded-t-2xl bg-white shadow-xl sm:max-w-md sm:rounded-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <div className="min-w-0">
                <h2
                  id="modal-editar-integrante-titulo"
                  className="text-lg font-bold text-slate-900"
                >
                  Editar rol y dorsal
                </h2>
                <p className="truncate text-xs text-slate-500">
                  {nombreCompletoPersona(editTarget.persona)} ·{" "}
                  <span className="font-mono">{editTarget.persona.curp}</span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => !isUpdating && setEditTarget(null)}
                aria-label="Cerrar modal"
                className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form
              onSubmit={handleGuardarEdicion}
              className="space-y-4 px-5 py-5"
            >
              {errorEditar && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-800"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                  <span>{errorEditar}</span>
                </div>
              )}

              {bloqueadoPorRamaEditar && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950"
                >
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                  <span>
                    <strong>{validacionRamaEditar.mensajeError}</strong> Solo
                    puedes mantener roles de Cuerpo Técnico / Oficiales para
                    esta persona en categoría{" "}
                    <strong>{formatRama(equipo.categoria.rama)}</strong>.
                  </span>
                </div>
              )}

              <div className="space-y-1.5">
                <Label htmlFor="editar-rol-equipo">Rol en el equipo *</Label>
                <select
                  id="editar-rol-equipo"
                  value={rolEditar}
                  onChange={(e) => {
                    const nuevoRol = e.target.value as RolCedula;
                    if (bloqueadoPorRamaEditar && esRolJugador(nuevoRol)) {
                      const msg =
                        validacionRamaEditar.mensajeError ??
                        "El género de la CURP no coincide con la rama de esta categoría.";
                      setErrorEditar(msg);
                      toast.error(msg);
                      return;
                    }
                    setRolEditar(nuevoRol);
                    setErrorEditar(null);
                    if (esRolJugador(nuevoRol) && !dorsalEditar) {
                      setDorsalEditar(obtenerSiguienteDorsalLibre(integrantes));
                    }
                  }}
                  className="flex min-h-11 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
                >
                  <optgroup
                    label={
                      bloqueadoPorRamaEditar
                        ? "Jugadores de cancha (bloqueado por rama)"
                        : "Jugadores de cancha"
                    }
                    disabled={bloqueadoPorRamaEditar}
                  >
                    {ROLES_JUGADOR.map((rol) => (
                      <option
                        key={rol}
                        value={rol}
                        disabled={bloqueadoPorRamaEditar}
                      >
                        {ETIQUETAS_ROL_CEDULA[rol]}
                      </option>
                    ))}
                  </optgroup>
                  <optgroup label="Cuerpo Técnico / Oficiales">
                    {ROLES_OFICIALES.map((rol) => (
                      <option key={rol} value={rol}>
                        {ETIQUETAS_ROL_CEDULA[rol]}
                      </option>
                    ))}
                  </optgroup>
                </select>
              </div>

              {esRolJugador(rolEditar) ? (
                <div className="space-y-1.5">
                  <Label htmlFor="editar-dorsal">
                    Número de playera (1–99) *
                  </Label>
                  <Input
                    id="editar-dorsal"
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={99}
                    required
                    value={dorsalEditar}
                    onChange={(e) => {
                      setDorsalEditar(e.target.value);
                      setErrorEditar(null);
                    }}
                    className="min-h-11 font-mono text-base"
                  />
                </div>
              ) : (
                <p className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600">
                  Al asignar un rol de Cuerpo Técnico / Oficiales, el número de
                  playera se libera automáticamente.
                </p>
              )}

              <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
                <Button
                  type="button"
                  variant="outline"
                  disabled={isUpdating}
                  onClick={() => setEditTarget(null)}
                  className="min-h-11"
                >
                  Cancelar
                </Button>
                <Button
                  type="submit"
                  disabled={isUpdating || rolEditarBloqueado}
                  className="min-h-11 bg-emerald-600 text-white hover:bg-emerald-700"
                >
                  {isUpdating ? "Guardando..." : "Guardar cambios"}
                </Button>
              </div>
            </form>
          </div>
        </div>
        );
      })()}

      {/* MODAL: CONFIRMAR ELIMINACIÓN DE INTEGRANTE */}
      {deleteTarget && edicionAbierta && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 p-0 sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-quitar-integrante-titulo"
        >
          <div className="w-full rounded-t-2xl bg-white shadow-xl sm:max-w-md sm:rounded-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <h2
                id="modal-quitar-integrante-titulo"
                className="text-lg font-bold text-slate-900"
              >
                Quitar de la cédula
              </h2>
              <button
                type="button"
                onClick={() => !isDeleting && setDeleteTarget(null)}
                aria-label="Cerrar modal"
                className="inline-flex h-11 w-11 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-4 px-5 py-5">
              <p className="text-sm leading-relaxed text-slate-700">
                ¿Confirmas que deseas retirar a{" "}
                <strong>{nombreCompletoPersona(deleteTarget.persona)}</strong> (
                {ETIQUETAS_ROL_CEDULA[deleteTarget.rol_en_equipo]}
                {deleteTarget.numero_playera !== null
                  ? ` #${deleteTarget.numero_playera}`
                  : ""}
                ) de la cédula de <strong>{equipo.nombre}</strong>?
              </p>
              <p className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600">
                Esta acción solo lo(a) quita de este equipo; su registro oficial
                permanece intacto en el padrón de A.V.E.CH.
              </p>

              <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
                <Button
                  type="button"
                  variant="outline"
                  disabled={isDeleting}
                  onClick={() => setDeleteTarget(null)}
                  className="min-h-11"
                >
                  Cancelar
                </Button>
                <Button
                  type="button"
                  variant="destructive"
                  disabled={isDeleting}
                  onClick={handleConfirmarEliminar}
                  className="min-h-11"
                >
                  <Trash2 className="h-4 w-4" />
                  {isDeleting ? "Quitando..." : "Sí, quitar de cédula"}
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: FOTOGRAFÍA OFICIAL DEL INTEGRANTE */}
      {fotoTarget && edicionAbierta && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 p-0 sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-foto-integrante-titulo"
        >
          <div className="max-h-[92vh] w-full overflow-y-auto rounded-t-2xl bg-white shadow-xl sm:max-w-lg sm:rounded-2xl">
            <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-200 bg-white px-5 py-4">
              <div className="min-w-0">
                <h2
                  id="modal-foto-integrante-titulo"
                  className="text-lg font-bold text-slate-900"
                >
                  Fotografía Oficial
                </h2>
                <p className="truncate text-xs text-slate-500">
                  {nombreCompletoPersona(fotoTarget.persona)} ·{" "}
                  <span className="font-mono">{fotoTarget.persona.curp}</span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setFotoTarget(null)}
                aria-label="Cerrar modal"
                className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="px-5 py-5">
              <FotoPersonaUploader
                personaId={fotoTarget.persona.id}
                curp={fotoTarget.persona.curp}
                nombreCompleto={nombreCompletoPersona(fotoTarget.persona)}
                fotoUrlActual={fotoTarget.persona.foto_url}
                onFotoActualizada={(payload) =>
                  handleFotoActualizada(fotoTarget.persona.id, payload)
                }
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
