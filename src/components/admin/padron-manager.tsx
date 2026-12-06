"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import * as XLSX from "xlsx";
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  Filter,
  Link2Off,
  Loader2,
  Pencil,
  Save,
  Search,
  User,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { toast } from "sonner";
import {
  actualizarPersonaPadronAction,
  type LigaOption,
  type PersonaPadronRow,
} from "@/lib/actions/padron";
import { registrarPersonaAction } from "@/lib/actions/personas";
import {
  curpSchema,
  extraerFechaNacimientoDesdeCurp,
  extraerGeneroDesdeCurp,
  normalizarCurp,
} from "@/lib/personas/curp";
import {
  ROLES_CEDULA,
  type GeneroNormalizado,
  type RolCedula,
} from "@/lib/sired/parser";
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
import {
  FotoPersonaUploader,
  type FotoActualizadaPayload,
} from "@/components/personas/foto-persona-uploader";

interface PadronManagerProps {
  personasIniciales: PersonaPadronRow[];
  ligasCatalogo: LigaOption[];
  errorCarga: string | null;
  faltaMigracionFuncion: boolean;
}

type FiltroEstatusSired = "TODOS" | "CON_FOLIO" | "PENDIENTES";
type FiltroGenero = "TODOS" | GeneroNormalizado;

interface EditFormState {
  persona_id: string;
  curp: string;
  nombres: string;
  apellido_paterno: string;
  apellido_materno: string;
  funcion: RolCedula;
  folio_sired: string;
  liga_origen_id: string;
  liga_origen_texto: string | null;
  foto_path: string | null;
  foto_url: string | null;
}

interface CreateFormState {
  curp: string;
  nombres: string;
  apellido_paterno: string;
  apellido_materno: string;
  fecha_nacimiento: string;
  funcion: RolCedula;
  folio_sired: string;
  liga_origen_id: string;
  lugar_residencia: string;
}

const CREATE_FORM_INICIAL: CreateFormState = {
  curp: "",
  nombres: "",
  apellido_paterno: "",
  apellido_materno: "",
  fecha_nacimiento: "",
  funcion: "JUGADOR",
  folio_sired: "",
  liga_origen_id: "",
  lugar_residencia: "",
};

function AvatarPersonaMini({
  fotoUrl,
  nombre,
  size = "sm",
}: {
  fotoUrl: string | null;
  nombre: string;
  size?: "sm" | "md";
}) {
  const [errorCarga, setErrorCarga] = useState(false);
  const dimClass = size === "md" ? "h-11 w-11" : "h-8 w-8";

  if (fotoUrl && !errorCarga) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={fotoUrl}
        alt={`Foto de ${nombre}`}
        onError={() => setErrorCarga(true)}
        className={`${dimClass} shrink-0 rounded-full border border-slate-200 object-cover`}
      />
    );
  }

  return (
    <span
      aria-hidden="true"
      className={`${dimClass} inline-flex shrink-0 items-center justify-center rounded-full border border-slate-200 bg-slate-100 text-slate-400`}
    >
      <User className={size === "md" ? "h-5 w-5" : "h-4 w-4"} />
    </span>
  );
}

const SIN_LIGA_VINCULADA_KEY = "__SIN_LIGA_VINCULADA__";
const FOLIO_SIRED_REGEX = /^[A-Za-z0-9/-]+$/;

const ETIQUETAS_FUNCION: Record<RolCedula, string> = {
  JUGADOR: "Jugador",
  CAPITAN: "Capitán",
  LIBERO: "Líbero",
  COACH: "Coach",
  ASISTENTE: "Asistente",
  DELEGADO: "Delegado",
  REPRESENTANTE: "Representante",
  MEDICO: "Médico",
  AUX_MEDICO: "Aux. Médico",
};

function normalizarTexto(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function obtenerNombreCompleto(persona: PersonaPadronRow): string {
  return [persona.nombres, persona.apellido_paterno, persona.apellido_materno]
    .filter(Boolean)
    .join(" ");
}

function formatearFechaCorta(fechaIso: string): string {
  if (!fechaIso) return "—";
  const partes = fechaIso.split("-");
  if (partes.length !== 3) return fechaIso;
  return `${partes[2]}/${partes[1]}/${partes[0]}`;
}

function calcularEdad(fechaIso: string, hoy: Date | null): number | null {
  if (!hoy || !fechaIso) return null;
  const partes = fechaIso.split("-");
  if (partes.length !== 3) return null;
  const anio = Number.parseInt(partes[0], 10);
  const mes = Number.parseInt(partes[1], 10);
  const dia = Number.parseInt(partes[2], 10);
  if (!Number.isFinite(anio) || !Number.isFinite(mes) || !Number.isFinite(dia)) {
    return null;
  }

  let edad = hoy.getFullYear() - anio;
  const mesActual = hoy.getMonth() + 1;
  const diaActual = hoy.getDate();
  if (mesActual < mes || (mesActual === mes && diaActual < dia)) {
    edad -= 1;
  }
  return edad >= 0 ? edad : null;
}

export function PadronManager({
  personasIniciales,
  ligasCatalogo,
  errorCarga,
  faltaMigracionFuncion,
}: PadronManagerProps) {
  const router = useRouter();
  const [personas, setPersonas] =
    useState<PersonaPadronRow[]>(personasIniciales);
  const [hoyCliente, setHoyCliente] = useState<Date | null>(null);

  // Filtros combinables
  const [busqueda, setBusqueda] = useState("");
  const [filtroLiga, setFiltroLiga] = useState("TODAS");
  const [filtroEstatus, setFiltroEstatus] =
    useState<FiltroEstatusSired>("TODOS");
  const [filtroFuncion, setFiltroFuncion] = useState<string>("TODAS");
  const [filtroGenero, setFiltroGenero] = useState<FiltroGenero>("TODOS");

  // Paginación
  const [paginaActual, setPaginaActual] = useState(1);
  const [tamanoPagina, setTamanoPagina] = useState(50);

  // Modal de edición rápida
  const [editForm, setEditForm] = useState<EditFormState | null>(null);
  const [errorModal, setErrorModal] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);

  // Modal de Nueva Persona (con paso posterior inmediato para Fotografía Oficial)
  const [modalCrearAbierto, setModalCrearAbierto] = useState(false);
  const [createForm, setCreateForm] =
    useState<CreateFormState>(CREATE_FORM_INICIAL);
  const [personaRecienCreada, setPersonaRecienCreada] =
    useState<PersonaPadronRow | null>(null);
  const [errorCrearModal, setErrorCrearModal] = useState<string | null>(null);
  const [creandoPersona, setCreandoPersona] = useState(false);

  useEffect(() => {
    setHoyCliente(new Date());
  }, []);

  useEffect(() => {
    if (!editForm) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !guardando) {
        setEditForm(null);
        setErrorModal(null);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [editForm, guardando]);

  useEffect(() => {
    if (!modalCrearAbierto) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !creandoPersona) {
        setModalCrearAbierto(false);
        setPersonaRecienCreada(null);
        setErrorCrearModal(null);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [modalCrearAbierto, creandoPersona]);

  const ligasPorId = useMemo(() => {
    const mapa = new Map<string, LigaOption>();
    for (const liga of ligasCatalogo) {
      mapa.set(liga.id, liga);
    }
    return mapa;
  }, [ligasCatalogo]);

  const conteosGlobales = useMemo(() => {
    let conFolio = 0;
    let pendientes = 0;
    let sinLigaVinculada = 0;
    const porLiga = new Map<string, number>();

    for (const p of personas) {
      if (p.folio_sired) {
        conFolio += 1;
      } else {
        pendientes += 1;
      }
      if (!p.liga_origen_id) {
        sinLigaVinculada += 1;
      } else {
        porLiga.set(p.liga_origen_id, (porLiga.get(p.liga_origen_id) ?? 0) + 1);
      }
    }

    return {
      total: personas.length,
      conFolio,
      pendientes,
      sinLigaVinculada,
      porLiga,
    };
  }, [personas]);

  const personasFiltradas = useMemo(() => {
    const q = normalizarTexto(busqueda);

    return personas.filter((persona) => {
      // Filtro Liga
      if (filtroLiga === SIN_LIGA_VINCULADA_KEY) {
        if (persona.liga_origen_id !== null) return false;
      } else if (filtroLiga !== "TODAS") {
        if (persona.liga_origen_id !== filtroLiga) return false;
      }

      // Filtro Estatus SIRED
      if (filtroEstatus === "CON_FOLIO" && !persona.folio_sired) {
        return false;
      }
      if (filtroEstatus === "PENDIENTES" && persona.folio_sired) {
        return false;
      }

      // Filtro Función
      if (filtroFuncion !== "TODAS" && persona.funcion !== filtroFuncion) {
        return false;
      }

      // Filtro Género
      if (filtroGenero !== "TODOS" && persona.genero !== filtroGenero) {
        return false;
      }

      // Buscador por Nombre, Apellidos, CURP o Folio SIRED
      if (!q) return true;

      const nombreCompleto = normalizarTexto(obtenerNombreCompleto(persona));
      const apellidosPrimero = normalizarTexto(
        [persona.apellido_paterno, persona.apellido_materno, persona.nombres]
          .filter(Boolean)
          .join(" ")
      );
      const curpNorm = normalizarTexto(persona.curp);
      const folioNorm = normalizarTexto(persona.folio_sired ?? "");

      return (
        nombreCompleto.includes(q) ||
        apellidosPrimero.includes(q) ||
        curpNorm.includes(q) ||
        folioNorm.includes(q)
      );
    });
  }, [
    personas,
    busqueda,
    filtroLiga,
    filtroEstatus,
    filtroFuncion,
    filtroGenero,
  ]);

  const totalPaginas = Math.max(
    1,
    Math.ceil(personasFiltradas.length / tamanoPagina)
  );
  const paginaSegura = Math.min(paginaActual, totalPaginas);

  const personasPagina = useMemo(() => {
    const inicio = (paginaSegura - 1) * tamanoPagina;
    return personasFiltradas.slice(inicio, inicio + tamanoPagina);
  }, [personasFiltradas, paginaSegura, tamanoPagina]);

  const hayFiltrosActivos =
    busqueda.trim().length > 0 ||
    filtroLiga !== "TODAS" ||
    filtroEstatus !== "TODOS" ||
    filtroFuncion !== "TODAS" ||
    filtroGenero !== "TODOS";

  const limpiarFiltros = () => {
    setBusqueda("");
    setFiltroLiga("TODAS");
    setFiltroEstatus("TODOS");
    setFiltroFuncion("TODAS");
    setFiltroGenero("TODOS");
    setPaginaActual(1);
  };

  const abrirModalEdicion = (persona: PersonaPadronRow) => {
    setErrorModal(null);
    setEditForm({
      persona_id: persona.id,
      curp: persona.curp,
      nombres: persona.nombres,
      apellido_paterno: persona.apellido_paterno,
      apellido_materno: persona.apellido_materno ?? "",
      funcion: persona.funcion,
      folio_sired: persona.folio_sired ?? "",
      liga_origen_id: persona.liga_origen_id ?? "",
      liga_origen_texto: persona.liga_origen_texto,
      foto_path: persona.foto_path,
      foto_url: persona.foto_url,
    });
  };

  const handleFotoActualizadaModal = (payload: FotoActualizadaPayload) => {
    if (!editForm) return;
    const personaId = editForm.persona_id;

    setEditForm((prev) =>
      prev
        ? {
            ...prev,
            foto_path: payload.foto_path,
            foto_url: payload.foto_url,
          }
        : null
    );

    setPersonas((prev) =>
      prev.map((p) =>
        p.id === personaId
          ? {
              ...p,
              foto_path: payload.foto_path,
              foto_url: payload.foto_url,
            }
          : p
      )
    );
  };

  const cerrarModal = () => {
    if (guardando) return;
    setEditForm(null);
    setErrorModal(null);
  };

  const abrirModalCrear = () => {
    setCreateForm(CREATE_FORM_INICIAL);
    setPersonaRecienCreada(null);
    setErrorCrearModal(null);
    setModalCrearAbierto(true);
  };

  const cerrarModalCrear = () => {
    if (creandoPersona) return;
    setModalCrearAbierto(false);
    setPersonaRecienCreada(null);
    setErrorCrearModal(null);
  };

  const handleCurpCrearChange = (valor: string) => {
    const normalizada = normalizarCurp(valor);
    const fechaAuto = extraerFechaNacimientoDesdeCurp(normalizada);
    setCreateForm((prev) => ({
      ...prev,
      curp: normalizada,
      fecha_nacimiento: fechaAuto ?? prev.fecha_nacimiento,
    }));
    if (errorCrearModal) setErrorCrearModal(null);
  };

  const guardarNuevaPersona = async (
    event: React.FormEvent<HTMLFormElement>
  ) => {
    event.preventDefault();

    const curpValid = curpSchema.safeParse(createForm.curp);
    if (!curpValid.success) {
      setErrorCrearModal(
        curpValid.error.issues[0]?.message ??
          "Ingresa una CURP válida de 18 caracteres."
      );
      return;
    }

    const nombresLimpio = createForm.nombres.trim();
    const paternoLimpio = createForm.apellido_paterno.trim();
    const maternoLimpio = createForm.apellido_materno.trim();
    const folioLimpio = createForm.folio_sired.trim().toUpperCase();
    const residenciaLimpia = createForm.lugar_residencia.trim();

    if (!nombresLimpio) {
      setErrorCrearModal("El nombre es obligatorio.");
      return;
    }
    if (!paternoLimpio) {
      setErrorCrearModal("El apellido paterno es obligatorio.");
      return;
    }
    if (!createForm.fecha_nacimiento) {
      setErrorCrearModal("La fecha de nacimiento es obligatoria.");
      return;
    }
    if (folioLimpio.length > 0) {
      if (folioLimpio.length < 4 || folioLimpio.length > 40) {
        setErrorCrearModal(
          "El folio SIRED debe tener entre 4 y 40 caracteres (o dejarse vacío si está pendiente)."
        );
        return;
      }
      if (!FOLIO_SIRED_REGEX.test(folioLimpio)) {
        setErrorCrearModal(
          "El folio SIRED solo puede contener letras, números, guiones y diagonales (sin espacios)."
        );
        return;
      }
    }

    setCreandoPersona(true);
    setErrorCrearModal(null);

    try {
      const res = await registrarPersonaAction({
        curp: curpValid.data,
        nombres: nombresLimpio,
        apellido_paterno: paternoLimpio,
        apellido_materno: maternoLimpio || null,
        fecha_nacimiento: createForm.fecha_nacimiento,
        funcion: createForm.funcion,
        liga_origen_id: createForm.liga_origen_id || null,
        lugar_residencia: residenciaLimpia || null,
        folio_sired: folioLimpio || null,
      });

      if (!res.ok || !res.data) {
        const msg = res.error ?? "No se pudo registrar la nueva persona.";
        setErrorCrearModal(msg);
        toast.error(msg);
        return;
      }

      const creada = res.data;
      const generoDerivado: GeneroNormalizado =
        creada.genero ??
        extraerGeneroDesdeCurp(creada.curp) ??
        "MASCULINO";

      const nuevaFila: PersonaPadronRow = {
        id: creada.id,
        curp: creada.curp,
        nombres: creada.nombres,
        apellido_paterno: creada.apellido_paterno,
        apellido_materno: creada.apellido_materno,
        fecha_nacimiento: creada.fecha_nacimiento,
        genero: generoDerivado,
        funcion: creada.funcion,
        folio_sired: creada.folio_sired,
        liga_origen_id: creada.liga_origen_id,
        liga_nombre:
          creada.liga_nombre ??
          (creada.liga_origen_id
            ? ligasPorId.get(creada.liga_origen_id)?.nombre ?? null
            : null),
        liga_origen_texto: creada.liga_origen_texto,
        lugar_residencia: creada.lugar_residencia,
        foto_path: creada.foto_path,
        foto_url: creada.foto_url,
        equipos: [],
      };

      setPersonas((prev) =>
        [nuevaFila, ...prev].sort((a, b) => {
          const cmpAp = a.apellido_paterno.localeCompare(
            b.apellido_paterno,
            "es"
          );
          if (cmpAp !== 0) return cmpAp;
          return a.nombres.localeCompare(b.nombres, "es");
        })
      );

      setPersonaRecienCreada(nuevaFila);
      toast.success(
        creada.folio_sired
          ? "Persona registrada en el padrón oficial. Ahora puedes cargar su fotografía."
          : "Persona registrada como Pendiente SIRED. Ahora puedes cargar su fotografía."
      );
      router.refresh();
    } catch {
      const msg = "Error de comunicación al registrar la nueva persona.";
      setErrorCrearModal(msg);
      toast.error(msg);
    } finally {
      setCreandoPersona(false);
    }
  };

  const handleFotoPersonaRecienCreada = (payload: FotoActualizadaPayload) => {
    if (!personaRecienCreada) return;
    const personaId = personaRecienCreada.id;

    setPersonaRecienCreada((prev) =>
      prev
        ? {
            ...prev,
            foto_path: payload.foto_path,
            foto_url: payload.foto_url,
          }
        : null
    );

    setPersonas((prev) =>
      prev.map((p) =>
        p.id === personaId
          ? {
              ...p,
              foto_path: payload.foto_path,
              foto_url: payload.foto_url,
            }
          : p
      )
    );
  };

  const guardarEdicion = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!editForm) return;

    const nombresLimpio = editForm.nombres.trim();
    const paternoLimpio = editForm.apellido_paterno.trim();
    const maternoLimpio = editForm.apellido_materno.trim();
    const folioLimpio = editForm.folio_sired.trim().toUpperCase();

    if (!nombresLimpio) {
      setErrorModal("El nombre es obligatorio.");
      return;
    }
    if (!paternoLimpio) {
      setErrorModal("El apellido paterno es obligatorio.");
      return;
    }
    if (folioLimpio.length > 0) {
      if (folioLimpio.length < 4 || folioLimpio.length > 40) {
        setErrorModal(
          "El folio SIRED debe tener entre 4 y 40 caracteres (o quedar vacío si está pendiente)."
        );
        return;
      }
      if (!FOLIO_SIRED_REGEX.test(folioLimpio)) {
        setErrorModal(
          "El folio SIRED solo puede contener letras, números, guiones y diagonales (sin espacios)."
        );
        return;
      }
    }

    setGuardando(true);
    setErrorModal(null);

    try {
      const res = await actualizarPersonaPadronAction({
        persona_id: editForm.persona_id,
        nombres: nombresLimpio,
        apellido_paterno: paternoLimpio,
        apellido_materno: maternoLimpio || null,
        funcion: editForm.funcion,
        folio_sired: folioLimpio || null,
        liga_origen_id: editForm.liga_origen_id || null,
      });

      if (!res.ok || !res.data) {
        const msg = res.error ?? "No se pudieron guardar los cambios.";
        setErrorModal(msg);
        toast.error(msg);
        return;
      }

      const actualizado = res.data;
      const ligaNueva = actualizado.liga_origen_id
        ? ligasPorId.get(actualizado.liga_origen_id)?.nombre ?? null
        : null;

      setPersonas((prev) =>
        prev.map((p) =>
          p.id === actualizado.id
            ? {
                ...p,
                nombres: actualizado.nombres,
                apellido_paterno: actualizado.apellido_paterno,
                apellido_materno: actualizado.apellido_materno,
                funcion: actualizado.funcion,
                folio_sired: actualizado.folio_sired,
                liga_origen_id: actualizado.liga_origen_id,
                liga_nombre: ligaNueva,
              }
            : p
        )
      );

      toast.success("Registro actualizado correctamente en el padrón.");
      setEditForm(null);
      router.refresh();
    } catch {
      const msg = "Error de comunicación al guardar los cambios.";
      setErrorModal(msg);
      toast.error(msg);
    } finally {
      setGuardando(false);
    }
  };

  const exportarExcel = () => {
    if (personasFiltradas.length === 0) {
      toast.error("No hay registros filtrados para exportar.");
      return;
    }

    const fechaHoy = hoyCliente ?? new Date();
    const filasExcel = personasFiltradas.map((p) => {
      const edad = calcularEdad(p.fecha_nacimiento, fechaHoy);
      const ligaTexto =
        p.liga_nombre ?? p.liga_origen_texto ?? "Sin liga asignada";
      const equiposTexto =
        p.equipos.length > 0
          ? p.equipos.map((e) => e.nombre).join(", ")
          : "Sin equipo";

      return {
        CURP: p.curp,
        "Folio SIRED": p.folio_sired ?? "PENDIENTE",
        "Estatus SIRED": p.folio_sired ? "Con Folio" : "Pendiente",
        Nombres: p.nombres,
        "Apellido Paterno": p.apellido_paterno,
        "Apellido Materno": p.apellido_materno ?? "",
        "Nombre Completo": obtenerNombreCompleto(p),
        "Fecha de Nacimiento": formatearFechaCorta(p.fecha_nacimiento),
        Edad: edad !== null ? edad : "",
        Género: p.genero === "FEMENINO" ? "Femenino" : "Masculino",
        Función: ETIQUETAS_FUNCION[p.funcion] ?? p.funcion,
        "Liga Asociada": ligaTexto,
        "Liga Vinculada a Catálogo": p.liga_origen_id ? "Sí" : "No",
        "Equipo(s) Asociado(s)": equiposTexto,
      };
    });

    const hoja = XLSX.utils.json_to_sheet(filasExcel);
    hoja["!cols"] = [
      { wch: 21 }, // CURP
      { wch: 16 }, // Folio SIRED
      { wch: 13 }, // Estatus SIRED
      { wch: 22 }, // Nombres
      { wch: 18 }, // Apellido Paterno
      { wch: 18 }, // Apellido Materno
      { wch: 34 }, // Nombre Completo
      { wch: 16 }, // Fecha Nacimiento
      { wch: 7 },  // Edad
      { wch: 12 }, // Género
      { wch: 14 }, // Función
      { wch: 26 }, // Liga Asociada
      { wch: 14 }, // Vinculada
      { wch: 28 }, // Equipos
    ];

    const libro = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(libro, hoja, "Padron SIRED");

    const yyyy = fechaHoy.getFullYear();
    const mm = String(fechaHoy.getMonth() + 1).padStart(2, "0");
    const dd = String(fechaHoy.getDate()).padStart(2, "0");
    const nombreArchivo = `padron-sired-avech-${yyyy}-${mm}-${dd}.xlsx`;

    XLSX.writeFile(libro, nombreArchivo);
    toast.success(
      `Exportación lista: ${personasFiltradas.length.toLocaleString("es-MX")} registro(s) en ${nombreArchivo}.`
    );
  };

  const inicioRango =
    personasFiltradas.length === 0 ? 0 : (paginaSegura - 1) * tamanoPagina + 1;
  const finRango = Math.min(
    paginaSegura * tamanoPagina,
    personasFiltradas.length
  );

  return (
    <div className="mx-auto max-w-[1440px] space-y-5">
      {/* Encabezado */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Padrón General SIRED
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Directorio maestro de atletas y cuerpo técnico con filtros
            combinables, edición rápida y exportación filtrada a Excel.
          </p>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <Button
            type="button"
            onClick={abrirModalCrear}
            className="min-h-11 shrink-0 bg-sky-600 text-white hover:bg-sky-700"
          >
            <UserPlus className="h-4 w-4" />
            Nueva Persona
          </Button>
          <Button
            type="button"
            onClick={exportarExcel}
            disabled={personasFiltradas.length === 0}
            className="min-h-11 shrink-0 bg-emerald-600 text-white hover:bg-emerald-700"
          >
            <Download className="h-4 w-4" />
            Exportar a Excel (.xlsx)
          </Button>
        </div>
      </div>

      {/* Alertas de carga / migración */}
      {errorCarga && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-900"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
          <span>{errorCarga}</span>
        </div>
      )}

      {faltaMigracionFuncion && (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <span>
            La columna <code>funcion</code> aún no existe en{" "}
            <code>public.personas</code>. Ejecuta la migración{" "}
            <code>supabase/migrations/0004_personas_funcion.sql</code> en
            Supabase para habilitar el guardado persistente de la función.
          </span>
        </div>
      )}

      {/* Indicadores compactos */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-xs">
          <p className="text-xs font-medium text-slate-500">Total en padrón</p>
          <p className="mt-1 text-2xl font-bold text-slate-900">
            {conteosGlobales.total.toLocaleString("es-MX")}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-xs">
          <p className="text-xs font-medium text-slate-500">Con folio SIRED</p>
          <p className="mt-1 text-2xl font-bold text-emerald-700">
            {conteosGlobales.conFolio.toLocaleString("es-MX")}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-xs">
          <p className="text-xs font-medium text-slate-500">
            Pendientes SIRED
          </p>
          <p className="mt-1 text-2xl font-bold text-amber-700">
            {conteosGlobales.pendientes.toLocaleString("es-MX")}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-xs">
          <p className="text-xs font-medium text-slate-500">
            Sin liga vinculada
          </p>
          <p className="mt-1 text-2xl font-bold text-slate-700">
            {conteosGlobales.sinLigaVinculada.toLocaleString("es-MX")}
          </p>
        </div>
      </div>

      {/* Barra de Filtros Combinables */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2 text-base">
                <Filter className="h-4 w-4 text-sky-600" />
                Filtros del Padrón
              </CardTitle>
              <CardDescription>
                Combina búsqueda y filtros; la exportación a Excel respetará
                exactamente la selección actual.
              </CardDescription>
            </div>
            {hayFiltrosActivos && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={limpiarFiltros}
                className="min-h-10"
              >
                <X className="h-4 w-4" />
                Limpiar filtros
              </Button>
            )}
          </div>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
            {/* Buscador */}
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="padron-busqueda">
                Buscar por nombre, apellidos, CURP o folio SIRED
              </Label>
              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <Input
                  id="padron-busqueda"
                  value={busqueda}
                  onChange={(e) => {
                    setBusqueda(e.target.value);
                    setPaginaActual(1);
                  }}
                  placeholder="Ej. GARCIA, CURP o 15002..."
                  className="pl-9"
                />
              </div>
            </div>

            {/* Liga */}
            <div className="space-y-1.5">
              <Label htmlFor="padron-filtro-liga">Liga</Label>
              <select
                id="padron-filtro-liga"
                value={filtroLiga}
                onChange={(e) => {
                  setFiltroLiga(e.target.value);
                  setPaginaActual(1);
                }}
                className="flex h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20 focus:outline-none"
              >
                <option value="TODAS">Todas las ligas</option>
                <option value={SIN_LIGA_VINCULADA_KEY}>
                  Sin liga vinculada ({conteosGlobales.sinLigaVinculada})
                </option>
                {ligasCatalogo.map((liga) => (
                  <option key={liga.id} value={liga.id}>
                    {liga.nombre} ({conteosGlobales.porLiga.get(liga.id) ?? 0})
                  </option>
                ))}
              </select>
            </div>

            {/* Estatus SIRED */}
            <div className="space-y-1.5">
              <Label htmlFor="padron-filtro-estatus">Estatus SIRED</Label>
              <select
                id="padron-filtro-estatus"
                value={filtroEstatus}
                onChange={(e) => {
                  setFiltroEstatus(e.target.value as FiltroEstatusSired);
                  setPaginaActual(1);
                }}
                className="flex h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20 focus:outline-none"
              >
                <option value="TODOS">Todos</option>
                <option value="CON_FOLIO">Con Folio</option>
                <option value="PENDIENTES">Pendientes</option>
              </select>
            </div>

            {/* Función */}
            <div className="space-y-1.5">
              <Label htmlFor="padron-filtro-funcion">Función</Label>
              <select
                id="padron-filtro-funcion"
                value={filtroFuncion}
                onChange={(e) => {
                  setFiltroFuncion(e.target.value);
                  setPaginaActual(1);
                }}
                className="flex h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20 focus:outline-none"
              >
                <option value="TODAS">Todas</option>
                {ROLES_CEDULA.map((rol) => (
                  <option key={rol} value={rol}>
                    {ETIQUETAS_FUNCION[rol]}
                  </option>
                ))}
              </select>
            </div>

            {/* Género */}
            <div className="space-y-1.5">
              <Label htmlFor="padron-filtro-genero">Género</Label>
              <select
                id="padron-filtro-genero"
                value={filtroGenero}
                onChange={(e) => {
                  setFiltroGenero(e.target.value as FiltroGenero);
                  setPaginaActual(1);
                }}
                className="flex h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20 focus:outline-none"
              >
                <option value="TODOS">Todos</option>
                <option value="FEMENINO">Femenino</option>
                <option value="MASCULINO">Masculino</option>
              </select>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Contenedor principal de resultados */}
      <Card>
        <CardHeader className="flex flex-col gap-3 border-b border-slate-200 pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="text-base">
              Registros del Padrón ({personasFiltradas.length.toLocaleString("es-MX")})
            </CardTitle>
            <CardDescription>
              Mostrando {inicioRango.toLocaleString("es-MX")}–
              {finRango.toLocaleString("es-MX")} de{" "}
              {personasFiltradas.length.toLocaleString("es-MX")} registros
              filtrados.
            </CardDescription>
          </div>

          <div className="flex items-center gap-2">
            <Label
              htmlFor="padron-tamano-pagina"
              className="text-xs whitespace-nowrap text-slate-600"
            >
              Filas por página
            </Label>
            <select
              id="padron-tamano-pagina"
              value={tamanoPagina}
              onChange={(e) => {
                setTamanoPagina(Number(e.target.value));
                setPaginaActual(1);
              }}
              className="h-10 rounded-lg border border-slate-300 bg-white px-2.5 text-sm text-slate-900 focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20 focus:outline-none"
            >
              <option value={25}>25</option>
              <option value={50}>50</option>
              <option value={100}>100</option>
            </select>
          </div>
        </CardHeader>

        <CardContent className="p-0">
          {personasFiltradas.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
              <Users className="h-10 w-10 text-slate-300" />
              <p className="mt-3 text-sm font-medium text-slate-900">
                No se encontraron registros con los filtros actuales
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Prueba ajustando el texto de búsqueda o limpiando los filtros
                activos.
              </p>
              {hayFiltrosActivos && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={limpiarFiltros}
                  className="mt-4 min-h-11"
                >
                  Restablecer filtros
                </Button>
              )}
            </div>
          ) : (
            <>
              {/* Vista Escritorio (>= 768px): Tabla densa estilo hoja de cálculo */}
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-100/90 text-[11px] font-semibold tracking-wide text-slate-700 uppercase">
                      <th className="border-r border-slate-200/80 px-3 py-2.5 whitespace-nowrap">
                        CURP
                      </th>
                      <th className="border-r border-slate-200/80 px-3 py-2.5 whitespace-nowrap">
                        Folio SIRED
                      </th>
                      <th className="border-r border-slate-200/80 px-3 py-2.5">
                        Nombre Completo
                      </th>
                      <th className="border-r border-slate-200/80 px-3 py-2.5 whitespace-nowrap">
                        Edad / F. Nac.
                      </th>
                      <th className="border-r border-slate-200/80 px-3 py-2.5 whitespace-nowrap">
                        Género
                      </th>
                      <th className="border-r border-slate-200/80 px-3 py-2.5 whitespace-nowrap">
                        Función
                      </th>
                      <th className="border-r border-slate-200/80 px-3 py-2.5">
                        Liga Asociada
                      </th>
                      <th className="border-r border-slate-200/80 px-3 py-2.5">
                        Equipo(s) Asociado(s)
                      </th>
                      <th className="px-3 py-2.5 text-center whitespace-nowrap">
                        Editar
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 bg-white">
                    {personasPagina.map((persona) => {
                      const edad = calcularEdad(
                        persona.fecha_nacimiento,
                        hoyCliente
                      );
                      const nombreCompleto = obtenerNombreCompleto(persona);

                      return (
                        <tr
                          key={persona.id}
                          className="transition-colors odd:bg-white even:bg-slate-50/40 hover:bg-sky-50/60"
                        >
                          {/* CURP */}
                          <td className="border-r border-slate-200/70 px-3 py-2 font-mono text-[11px] font-medium whitespace-nowrap text-slate-800">
                            {persona.curp}
                          </td>

                          {/* Folio SIRED */}
                          <td className="border-r border-slate-200/70 px-3 py-2 whitespace-nowrap">
                            {persona.folio_sired ? (
                              <Badge
                                variant="success"
                                className="font-mono text-[11px]"
                              >
                                {persona.folio_sired}
                              </Badge>
                            ) : (
                              <Badge
                                variant="warning"
                                className="text-[11px]"
                              >
                                Pendiente
                              </Badge>
                            )}
                          </td>

                          {/* Nombre Completo */}
                          <td className="border-r border-slate-200/70 px-3 py-2 font-medium text-slate-900">
                            <div className="flex items-center gap-2.5">
                              <AvatarPersonaMini
                                key={persona.foto_url ?? "sin-foto"}
                                fotoUrl={persona.foto_url}
                                nombre={nombreCompleto}
                                size="sm"
                              />
                              <span>{nombreCompleto}</span>
                            </div>
                          </td>

                          {/* Edad / F. Nac. */}
                          <td className="border-r border-slate-200/70 px-3 py-2 whitespace-nowrap text-slate-700">
                            <span className="font-semibold text-slate-900">
                              {edad !== null ? `${edad} años` : "—"}
                            </span>
                            <span className="ml-1.5 text-[11px] text-slate-500">
                              {formatearFechaCorta(persona.fecha_nacimiento)}
                            </span>
                          </td>

                          {/* Género */}
                          <td className="border-r border-slate-200/70 px-3 py-2 whitespace-nowrap">
                            <span
                              className={
                                persona.genero === "FEMENINO"
                                  ? "inline-flex rounded-md bg-pink-50 px-2 py-0.5 text-[11px] font-medium text-pink-700"
                                  : "inline-flex rounded-md bg-sky-50 px-2 py-0.5 text-[11px] font-medium text-sky-700"
                              }
                            >
                              {persona.genero === "FEMENINO"
                                ? "Femenino"
                                : "Masculino"}
                            </span>
                          </td>

                          {/* Función */}
                          <td className="border-r border-slate-200/70 px-3 py-2 whitespace-nowrap text-slate-700">
                            {ETIQUETAS_FUNCION[persona.funcion] ??
                              persona.funcion}
                          </td>

                          {/* Liga Asociada */}
                          <td className="border-r border-slate-200/70 px-3 py-2">
                            {persona.liga_nombre ? (
                              <span className="font-medium text-slate-800">
                                {persona.liga_nombre}
                              </span>
                            ) : persona.liga_origen_texto ? (
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="text-slate-700">
                                  {persona.liga_origen_texto}
                                </span>
                                <span
                                  title="Texto importado sin liga vinculada en catálogo"
                                  className="inline-flex items-center gap-1 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-medium text-amber-800"
                                >
                                  <Link2Off className="h-3 w-3" />
                                  Sin vincular
                                </span>
                              </div>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-slate-400 italic">
                                <Link2Off className="h-3 w-3" />
                                Sin liga
                              </span>
                            )}
                          </td>

                          {/* Equipo(s) Asociado(s) */}
                          <td className="border-r border-slate-200/70 px-3 py-2">
                            {persona.equipos.length > 0 ? (
                              <div className="flex flex-wrap gap-1">
                                {persona.equipos.map((eq) => (
                                  <Badge
                                    key={eq.id}
                                    variant="secondary"
                                    className="text-[11px] font-normal"
                                  >
                                    {eq.nombre}
                                  </Badge>
                                ))}
                              </div>
                            ) : (
                              <span className="text-slate-400 italic">
                                Sin equipo
                              </span>
                            )}
                          </td>

                          {/* Acción */}
                          <td className="px-2 py-1.5 text-center whitespace-nowrap">
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() => abrirModalEdicion(persona)}
                              aria-label={`Editar a ${nombreCompleto}`}
                              className="h-8 px-2.5 text-sky-700 hover:bg-sky-100 hover:text-sky-900"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                              <span className="sr-only lg:not-sr-only">
                                Editar
                              </span>
                            </Button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Vista Móvil (< 768px): Tarjetas compactas apiladas */}
              <div className="divide-y divide-slate-200 md:hidden">
                {personasPagina.map((persona) => {
                  const edad = calcularEdad(
                    persona.fecha_nacimiento,
                    hoyCliente
                  );
                  const nombreCompleto = obtenerNombreCompleto(persona);

                  return (
                    <div key={persona.id} className="space-y-3 p-4">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2.5">
                          <AvatarPersonaMini
                            key={persona.foto_url ?? "sin-foto"}
                            fotoUrl={persona.foto_url}
                            nombre={nombreCompleto}
                            size="md"
                          />
                          <div className="min-w-0">
                            <p className="truncate font-semibold text-slate-900">
                              {nombreCompleto}
                            </p>
                            <p className="mt-0.5 font-mono text-xs text-slate-600">
                              {persona.curp}
                            </p>
                          </div>
                        </div>
                        {persona.folio_sired ? (
                          <Badge
                            variant="success"
                            className="shrink-0 font-mono text-xs"
                          >
                            {persona.folio_sired}
                          </Badge>
                        ) : (
                          <Badge variant="warning" className="shrink-0 text-xs">
                            Pendiente
                          </Badge>
                        )}
                      </div>

                      <div className="grid grid-cols-2 gap-x-3 gap-y-2 rounded-lg bg-slate-50 p-3 text-xs">
                        <div>
                          <span className="block text-[11px] text-slate-500">
                            Edad / F. Nac.
                          </span>
                          <span className="font-medium text-slate-800">
                            {edad !== null ? `${edad} años` : "—"} ·{" "}
                            {formatearFechaCorta(persona.fecha_nacimiento)}
                          </span>
                        </div>

                        <div>
                          <span className="block text-[11px] text-slate-500">
                            Género / Función
                          </span>
                          <span className="font-medium text-slate-800">
                            {persona.genero === "FEMENINO" ? "Fem." : "Masc."} ·{" "}
                            {ETIQUETAS_FUNCION[persona.funcion] ??
                              persona.funcion}
                          </span>
                        </div>

                        <div className="col-span-2">
                          <span className="block text-[11px] text-slate-500">
                            Liga Asociada
                          </span>
                          {persona.liga_nombre ? (
                            <span className="font-medium text-slate-800">
                              {persona.liga_nombre}
                            </span>
                          ) : persona.liga_origen_texto ? (
                            <span className="inline-flex flex-wrap items-center gap-1.5 text-slate-700">
                              <span>{persona.liga_origen_texto}</span>
                              <span className="inline-flex items-center gap-1 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-medium text-amber-800">
                                <Link2Off className="h-3 w-3" />
                                Sin vincular
                              </span>
                            </span>
                          ) : (
                            <span className="text-slate-400 italic">
                              Sin liga vinculada
                            </span>
                          )}
                        </div>

                        <div className="col-span-2">
                          <span className="block text-[11px] text-slate-500">
                            Equipo(s) Asociado(s)
                          </span>
                          {persona.equipos.length > 0 ? (
                            <div className="mt-1 flex flex-wrap gap-1">
                              {persona.equipos.map((eq) => (
                                <Badge
                                  key={eq.id}
                                  variant="secondary"
                                  className="text-[11px] font-normal"
                                >
                                  {eq.nombre}
                                </Badge>
                              ))}
                            </div>
                          ) : (
                            <span className="text-slate-400 italic">
                              Sin equipo
                            </span>
                          )}
                        </div>
                      </div>

                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => abrirModalEdicion(persona)}
                        className="min-h-11 w-full justify-center"
                      >
                        <Pencil className="h-4 w-4" />
                        Editar registro
                      </Button>
                    </div>
                  );
                })}
              </div>

              {/* Barra de Paginación */}
              <div className="flex flex-col gap-3 border-t border-slate-200 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-xs text-slate-600">
                  Página <span className="font-semibold">{paginaSegura}</span>{" "}
                  de <span className="font-semibold">{totalPaginas}</span>
                </p>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setPaginaActual((p) => Math.max(1, p - 1))}
                    disabled={paginaSegura <= 1}
                    className="min-h-11 flex-1 sm:flex-none"
                  >
                    <ChevronLeft className="h-4 w-4" />
                    Anterior
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() =>
                      setPaginaActual((p) => Math.min(totalPaginas, p + 1))
                    }
                    disabled={paginaSegura >= totalPaginas}
                    className="min-h-11 flex-1 sm:flex-none"
                  >
                    Siguiente
                    <ChevronRight className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      {/* Modal de Nueva Persona + Fotografía Oficial */}
      {modalCrearAbierto && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-crear-persona-titulo"
        >
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-[1px]"
            onClick={cerrarModalCrear}
          />
          <div className="relative z-10 max-h-[92vh] w-full overflow-y-auto rounded-t-2xl bg-white p-5 shadow-xl sm:max-w-lg sm:rounded-2xl sm:p-6">
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-3">
              <div>
                <h2
                  id="modal-crear-persona-titulo"
                  className="text-lg font-bold text-slate-900"
                >
                  {personaRecienCreada
                    ? "Persona Registrada — Fotografía Oficial"
                    : "Nueva Persona en el Padrón"}
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  {personaRecienCreada
                    ? `CURP: ${personaRecienCreada.curp}`
                    : "Alta directa en el padrón maestro SIRED con validación de CURP."}
                </p>
              </div>
              <button
                type="button"
                onClick={cerrarModalCrear}
                disabled={creandoPersona}
                aria-label="Cerrar modal de nueva persona"
                className="inline-flex h-11 w-11 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {personaRecienCreada ? (
              <div className="mt-4 space-y-4">
                <div className="flex items-start gap-2.5 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                  <div>
                    <p className="font-semibold">
                      {obtenerNombreCompleto(personaRecienCreada)} se guardó
                      correctamente.
                    </p>
                    <p className="mt-0.5 text-emerald-800">
                      Puedes capturar o subir su fotografía oficial ahora mismo
                      (recorte 1:1 y compresión WebP &le; 150 KB) o cerrar y
                      hacerlo después desde Editar.
                    </p>
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                  <div className="mb-2.5 flex items-center gap-2 text-xs font-semibold text-slate-800">
                    <Camera className="h-4 w-4 text-emerald-600" />
                    Fotografía Oficial
                  </div>
                  <FotoPersonaUploader
                    personaId={personaRecienCreada.id}
                    curp={personaRecienCreada.curp}
                    nombreCompleto={obtenerNombreCompleto(personaRecienCreada)}
                    fotoUrlActual={personaRecienCreada.foto_url}
                    variant="compact"
                    onFotoActualizada={handleFotoPersonaRecienCreada}
                  />
                </div>

                <div className="flex flex-col-reverse gap-2 border-t border-slate-200 pt-4 sm:flex-row sm:justify-between">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={abrirModalCrear}
                    className="min-h-11"
                  >
                    <UserPlus className="h-4 w-4" />
                    Registrar otra persona
                  </Button>
                  <Button
                    type="button"
                    onClick={cerrarModalCrear}
                    className="min-h-11 bg-sky-600 text-white hover:bg-sky-700"
                  >
                    Finalizar
                  </Button>
                </div>
              </div>
            ) : (
              <form onSubmit={guardarNuevaPersona} className="mt-4 space-y-4">
                {errorCrearModal && (
                  <div
                    role="alert"
                    className="rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-800"
                  >
                    {errorCrearModal}
                  </div>
                )}

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <Label htmlFor="crear-curp">CURP (18 caracteres) *</Label>
                    <span className="font-mono text-xs text-slate-500">
                      {createForm.curp.length}/18
                    </span>
                  </div>
                  <Input
                    id="crear-curp"
                    value={createForm.curp}
                    onChange={(e) => handleCurpCrearChange(e.target.value)}
                    placeholder="EJ. ABCD990101HCSXYZ01"
                    maxLength={18}
                    disabled={creandoPersona}
                    required
                    className="min-h-11 font-mono uppercase"
                  />
                  {createForm.curp.length === 18 &&
                    extraerGeneroDesdeCurp(createForm.curp) && (
                      <p className="text-[11px] text-emerald-700">
                        Género detectado:{" "}
                        <strong>
                          {extraerGeneroDesdeCurp(createForm.curp) ===
                          "FEMENINO"
                            ? "Femenino"
                            : "Masculino"}
                        </strong>
                        {extraerFechaNacimientoDesdeCurp(createForm.curp)
                          ? ` · Fecha de nacimiento autocompletada`
                          : ""}
                      </p>
                    )}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="crear-nombres">Nombre(s) *</Label>
                  <Input
                    id="crear-nombres"
                    value={createForm.nombres}
                    onChange={(e) =>
                      setCreateForm((prev) => ({
                        ...prev,
                        nombres: e.target.value,
                      }))
                    }
                    placeholder="Ej. MARÍA FERNANDA"
                    maxLength={120}
                    disabled={creandoPersona}
                    required
                    className="min-h-11 uppercase"
                  />
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="crear-paterno">Apellido Paterno *</Label>
                    <Input
                      id="crear-paterno"
                      value={createForm.apellido_paterno}
                      onChange={(e) =>
                        setCreateForm((prev) => ({
                          ...prev,
                          apellido_paterno: e.target.value,
                        }))
                      }
                      placeholder="Ej. LÓPEZ"
                      maxLength={120}
                      disabled={creandoPersona}
                      required
                      className="min-h-11 uppercase"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="crear-materno">Apellido Materno</Label>
                    <Input
                      id="crear-materno"
                      value={createForm.apellido_materno}
                      onChange={(e) =>
                        setCreateForm((prev) => ({
                          ...prev,
                          apellido_materno: e.target.value,
                        }))
                      }
                      placeholder="Opcional"
                      maxLength={120}
                      disabled={creandoPersona}
                      className="min-h-11 uppercase"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="crear-fecha-nac">
                      Fecha de Nacimiento *
                    </Label>
                    <Input
                      id="crear-fecha-nac"
                      type="date"
                      value={createForm.fecha_nacimiento}
                      onChange={(e) =>
                        setCreateForm((prev) => ({
                          ...prev,
                          fecha_nacimiento: e.target.value,
                        }))
                      }
                      disabled={creandoPersona}
                      required
                      className="min-h-11"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="crear-funcion">Función *</Label>
                    <select
                      id="crear-funcion"
                      value={createForm.funcion}
                      onChange={(e) =>
                        setCreateForm((prev) => ({
                          ...prev,
                          funcion: e.target.value as RolCedula,
                        }))
                      }
                      disabled={creandoPersona}
                      className="flex h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20 focus:outline-none"
                    >
                      {ROLES_CEDULA.map((rol) => (
                        <option key={rol} value={rol}>
                          {ETIQUETAS_FUNCION[rol]}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="crear-folio">Folio SIRED</Label>
                    <Input
                      id="crear-folio"
                      value={createForm.folio_sired}
                      onChange={(e) =>
                        setCreateForm((prev) => ({
                          ...prev,
                          folio_sired: e.target.value.toUpperCase(),
                        }))
                      }
                      placeholder="Vacío = Pendiente"
                      maxLength={40}
                      disabled={creandoPersona}
                      className="min-h-11 font-mono uppercase"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="crear-residencia">
                      Lugar de Residencia
                    </Label>
                    <Input
                      id="crear-residencia"
                      value={createForm.lugar_residencia}
                      onChange={(e) =>
                        setCreateForm((prev) => ({
                          ...prev,
                          lugar_residencia: e.target.value,
                        }))
                      }
                      placeholder="Ej. Tuxtla Gutiérrez"
                      maxLength={120}
                      disabled={creandoPersona}
                      className="min-h-11"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="crear-liga">Liga Asociada (Catálogo)</Label>
                  <select
                    id="crear-liga"
                    value={createForm.liga_origen_id}
                    onChange={(e) =>
                      setCreateForm((prev) => ({
                        ...prev,
                        liga_origen_id: e.target.value,
                      }))
                    }
                    disabled={creandoPersona}
                    className="flex h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20 focus:outline-none"
                  >
                    <option value="">Sin liga vinculada</option>
                    {ligasCatalogo.map((liga) => (
                      <option key={liga.id} value={liga.id}>
                        {liga.nombre}
                        {liga.municipio ? ` (${liga.municipio})` : ""}
                        {!liga.activa ? " — Inactiva" : ""}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-col-reverse gap-2 border-t border-slate-200 pt-4 sm:flex-row sm:justify-end">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={cerrarModalCrear}
                    disabled={creandoPersona}
                    className="min-h-11"
                  >
                    Cancelar
                  </Button>
                  <Button
                    type="submit"
                    disabled={creandoPersona}
                    className="min-h-11 bg-sky-600 text-white hover:bg-sky-700"
                  >
                    {creandoPersona ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Registrando...
                      </>
                    ) : (
                      <>
                        <UserPlus className="h-4 w-4" />
                        Registrar Persona
                      </>
                    )}
                  </Button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Modal de Edición Rápida */}
      {editForm && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-editar-padron-titulo"
        >
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-[1px]"
            onClick={cerrarModal}
          />
          <div className="relative z-10 max-h-[92vh] w-full overflow-y-auto rounded-t-2xl bg-white p-5 shadow-xl sm:max-w-lg sm:rounded-2xl sm:p-6">
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-3">
              <div>
                <h2
                  id="modal-editar-padron-titulo"
                  className="text-lg font-bold text-slate-900"
                >
                  Editar Registro del Padrón
                </h2>
                <p className="mt-0.5 font-mono text-xs text-slate-500">
                  CURP: {editForm.curp}
                </p>
              </div>
              <button
                type="button"
                onClick={cerrarModal}
                disabled={guardando}
                aria-label="Cerrar modal de edición"
                className="inline-flex h-11 w-11 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
              <div className="mb-2.5 flex items-center gap-2 text-xs font-semibold text-slate-800">
                <Camera className="h-4 w-4 text-emerald-600" />
                Fotografía Oficial
              </div>
              <FotoPersonaUploader
                personaId={editForm.persona_id}
                curp={editForm.curp}
                nombreCompleto={[
                  editForm.nombres,
                  editForm.apellido_paterno,
                  editForm.apellido_materno,
                ]
                  .filter(Boolean)
                  .join(" ")}
                fotoUrlActual={editForm.foto_url}
                variant="compact"
                onFotoActualizada={handleFotoActualizadaModal}
              />
            </div>

            <form onSubmit={guardarEdicion} className="mt-4 space-y-4">
              {errorModal && (
                <div
                  role="alert"
                  className="rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-800"
                >
                  {errorModal}
                </div>
              )}

              <div className="space-y-1.5">
                <Label htmlFor="edit-nombres">Nombre(s) *</Label>
                <Input
                  id="edit-nombres"
                  value={editForm.nombres}
                  onChange={(e) =>
                    setEditForm((prev) =>
                      prev ? { ...prev, nombres: e.target.value } : null
                    )
                  }
                  disabled={guardando}
                  required
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="edit-paterno">Apellido Paterno *</Label>
                  <Input
                    id="edit-paterno"
                    value={editForm.apellido_paterno}
                    onChange={(e) =>
                      setEditForm((prev) =>
                        prev
                          ? { ...prev, apellido_paterno: e.target.value }
                          : null
                      )
                    }
                    disabled={guardando}
                    required
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="edit-materno">Apellido Materno</Label>
                  <Input
                    id="edit-materno"
                    value={editForm.apellido_materno}
                    onChange={(e) =>
                      setEditForm((prev) =>
                        prev
                          ? { ...prev, apellido_materno: e.target.value }
                          : null
                      )
                    }
                    disabled={guardando}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="edit-funcion">Función *</Label>
                  <select
                    id="edit-funcion"
                    value={editForm.funcion}
                    onChange={(e) =>
                      setEditForm((prev) =>
                        prev
                          ? { ...prev, funcion: e.target.value as RolCedula }
                          : null
                      )
                    }
                    disabled={guardando}
                    className="flex h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20 focus:outline-none"
                  >
                    {ROLES_CEDULA.map((rol) => (
                      <option key={rol} value={rol}>
                        {ETIQUETAS_FUNCION[rol]}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="edit-folio">Folio SIRED</Label>
                  <Input
                    id="edit-folio"
                    value={editForm.folio_sired}
                    onChange={(e) =>
                      setEditForm((prev) =>
                        prev
                          ? {
                              ...prev,
                              folio_sired: e.target.value.toUpperCase(),
                            }
                          : null
                      )
                    }
                    placeholder="Vacío = Pendiente"
                    disabled={guardando}
                    className="font-mono"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="edit-liga">Liga Asociada (Catálogo)</Label>
                <select
                  id="edit-liga"
                  value={editForm.liga_origen_id}
                  onChange={(e) =>
                    setEditForm((prev) =>
                      prev ? { ...prev, liga_origen_id: e.target.value } : null
                    )
                  }
                  disabled={guardando}
                  className="flex h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20 focus:outline-none"
                >
                  <option value="">Sin liga vinculada</option>
                  {ligasCatalogo.map((liga) => (
                    <option key={liga.id} value={liga.id}>
                      {liga.nombre}
                      {liga.municipio ? ` (${liga.municipio})` : ""}
                      {!liga.activa ? " — Inactiva" : ""}
                    </option>
                  ))}
                </select>
                {editForm.liga_origen_texto && (
                  <p className="text-xs text-slate-500">
                    Referencia importada del Excel:{" "}
                    <span className="font-medium text-slate-700">
                      {editForm.liga_origen_texto}
                    </span>
                  </p>
                )}
              </div>

              <div className="flex flex-col-reverse gap-2 border-t border-slate-200 pt-4 sm:flex-row sm:justify-end">
                <Button
                  type="button"
                  variant="outline"
                  onClick={cerrarModal}
                  disabled={guardando}
                  className="min-h-11"
                >
                  Cancelar
                </Button>
                <Button
                  type="submit"
                  disabled={guardando}
                  className="min-h-11 bg-sky-600 text-white hover:bg-sky-700"
                >
                  {guardando ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Guardando...
                    </>
                  ) : (
                    <>
                      <Save className="h-4 w-4" />
                      Guardar cambios
                    </>
                  )}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
