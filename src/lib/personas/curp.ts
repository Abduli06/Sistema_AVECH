import { z } from "zod";

export const CURP_REGEX = /^[A-Z]{4}[0-9]{6}[HM][A-Z]{5}[0-9A-Z]{2}$/;
export const FOLIO_SIRED_REGEX = /^[A-Za-z0-9/-]+$/;

export const ROLES_CEDULA = [
  "CAPITAN",
  "LIBERO",
  "JUGADOR",
  "COACH",
  "ASISTENTE",
  "DELEGADO",
  "REPRESENTANTE",
  "MEDICO",
  "AUX_MEDICO",
] as const;

export type RolCedula = (typeof ROLES_CEDULA)[number];
export type GeneroNormalizado = "MASCULINO" | "FEMENINO";
export type RamaCategoria = "VARONIL" | "FEMENIL" | "MIXTO";

export const ROLES_JUGADOR_CEDULA = [
  "CAPITAN",
  "LIBERO",
  "JUGADOR",
] as const;

export function esRolJugadorCedula(rol: RolCedula): boolean {
  return rol === "CAPITAN" || rol === "LIBERO" || rol === "JUGADOR";
}

export const ETIQUETAS_ROL_CEDULA: Record<RolCedula, string> = {
  JUGADOR: "Jugador(a)",
  CAPITAN: "Capitán(a)",
  LIBERO: "Líbero",
  COACH: "Coach / Entrenador (ET)",
  ASISTENTE: "Asistente / Auxiliar (AE)",
  DELEGADO: "Delegado(a)",
  REPRESENTANTE: "Representante",
  MEDICO: "Médico",
  AUX_MEDICO: "Auxiliar Médico",
};

/**
 * Normaliza una cadena de CURP eliminando espacios y convirtiendo a mayúsculas.
 */
export function normalizarCurp(valor: string): string {
  return valor.replace(/[^a-zA-Z0-9]/g, "").toUpperCase().slice(0, 18);
}

/**
 * Extrae fecha de nacimiento (YYYY-MM-DD) desde los dígitos AAMMDD de la CURP
 * determinando el siglo con el carácter 17 (índice 16):
 * 0-9 -> 19xx, A-Z -> 20xx.
 */
export function extraerFechaNacimientoDesdeCurp(curpCruda: string): string | null {
  const curp = normalizarCurp(curpCruda);
  if (!CURP_REGEX.test(curp)) return null;

  const yy = Number.parseInt(curp.slice(4, 6), 10);
  const mm = Number.parseInt(curp.slice(6, 8), 10);
  const dd = Number.parseInt(curp.slice(8, 10), 10);
  const charSiglo = curp.charAt(16);

  const siglo = /[0-9]/.test(charSiglo) ? 1900 : 2000;
  const yyyy = siglo + yy;

  if (mm < 1 || mm > 12 || dd < 1 || dd > 31) return null;

  const fecha = new Date(Date.UTC(yyyy, mm - 1, dd));
  if (
    fecha.getUTCFullYear() !== yyyy ||
    fecha.getUTCMonth() !== mm - 1 ||
    fecha.getUTCDate() !== dd
  ) {
    return null;
  }

  const mmStr = String(mm).padStart(2, "0");
  const ddStr = String(dd).padStart(2, "0");
  return `${yyyy}-${mmStr}-${ddStr}`;
}

/**
 * Extrae el género sugerido desde la posición 11 (índice 10) de la CURP.
 */
export function extraerGeneroDesdeCurp(curpCruda: string): GeneroNormalizado | null {
  const curp = normalizarCurp(curpCruda);
  if (curp.length < 11) return null;
  const sexo = curp.charAt(10);
  if (sexo === "H") return "MASCULINO";
  if (sexo === "M") return "FEMENINO";
  return null;
}

export interface ResultadoValidacionRamaGenero {
  valido: boolean;
  genero: GeneroNormalizado | null;
  mensajeError: string | null;
}

/**
 * Valida la coherencia entre la rama de la categoría (VARONIL, FEMENIL, MIXTO)
 * y el género extraído de la posición 11 de la CURP (H = Masculino, M = Femenino).
 * Aplica únicamente para roles de jugador (JUGADOR, CAPITAN, LIBERO).
 */
export function validarGeneroParaRamaCategoria(
  curpCruda: string,
  rama: RamaCategoria
): ResultadoValidacionRamaGenero {
  const genero = extraerGeneroDesdeCurp(curpCruda);

  if (!genero) {
    return {
      valido: false,
      genero: null,
      mensajeError:
        rama === "VARONIL"
          ? "No se pudo validar el género en la CURP del jugador para la categoría Varonil."
          : rama === "FEMENIL"
            ? "No se pudo validar el género en la CURP de la jugadora para la categoría Femenil."
            : "No se pudo validar el género en la CURP del jugador para esta categoría.",
    };
  }

  if (rama === "VARONIL" && genero !== "MASCULINO") {
    return {
      valido: false,
      genero,
      mensajeError: "No se puede inscribir una jugadora en una categoría Varonil.",
    };
  }

  if (rama === "FEMENIL" && genero !== "FEMENINO") {
    return {
      valido: false,
      genero,
      mensajeError: "No se puede inscribir un jugador en una categoría Femenil.",
    };
  }

  return {
    valido: true,
    genero,
    mensajeError: null,
  };
}

/**
 * Formatea una fecha YYYY-MM-DD a formato legible en español (DD/MM/AAAA)
 * sin depender de zona horaria ni reloj del servidor.
 */
export function formatearFechaSoloLectura(fechaIso: string | null | undefined): string {
  if (!fechaIso) return "—";
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(fechaIso.trim());
  if (!match) return fechaIso;
  const [, yyyy, mm, dd] = match;
  return `${dd}/${mm}/${yyyy}`;
}

export const curpSchema = z
  .string()
  .trim()
  .transform((val) => normalizarCurp(val))
  .refine(
    (val) => val.length === 18,
    "La CURP debe tener exactamente 18 caracteres."
  )
  .refine(
    (val) => CURP_REGEX.test(val),
    "CURP inválida: verifica el formato oficial de 18 caracteres."
  )
  .refine(
    (val) => extraerFechaNacimientoDesdeCurp(val) !== null,
    "La fecha de nacimiento contenida en la CURP no es válida."
  );
