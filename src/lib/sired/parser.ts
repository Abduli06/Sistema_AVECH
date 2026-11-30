import * as XLSX from "xlsx";
import { z } from "zod";

export const CURP_REGEX = /^[A-Z]{4}[0-9]{6}[HM][A-Z]{5}[0-9A-Z]{2}$/;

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

export const personaSiredSchema = z.object({
  hoja: z.string().min(1),
  fila: z.number().int().positive(),
  curp: z
    .string()
    .trim()
    .toUpperCase()
    .regex(CURP_REGEX, "CURP inválida: debe cumplir el formato oficial de 18 caracteres."),
  nombres: z
    .string()
    .trim()
    .min(1, "El nombre es obligatorio."),
  apellido_paterno: z
    .string()
    .trim()
    .min(1, "El apellido paterno es obligatorio."),
  apellido_materno: z.string().trim().nullable(),
  fecha_nacimiento: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha de nacimiento inválida derivada de la CURP."),
  genero: z.enum(["MASCULINO", "FEMENINO"]),
  rol_funcion: z.enum(ROLES_CEDULA),
  folio_sired: z.string().trim().min(1).nullable(),
  liga_origen_texto: z.string().trim().nullable(),
  lugar_residencia: z.string().trim().nullable(),
});

export type PersonaSiredValida = z.infer<typeof personaSiredSchema>;

export interface FilaSiredError {
  hoja: string;
  fila: number;
  curp: string;
  nombreReferencia: string;
  motivo: string;
}

export interface ResumenHojaSired {
  nombreHoja: string;
  nombreLigaLimpio: string;
  filaEncabezado: number | null; // 1-based
  totalFilasLeidas: number;
  validas: PersonaSiredValida[];
  errores: FilaSiredError[];
  advertencia?: string;
}

export interface ResultadoParseoLibro {
  nombreArchivo: string;
  hojas: ResumenHojaSired[];
}

/**
 * Normaliza texto para comparaciones (sin acentos, minúsculas, espacios colapsados).
 */
export function normalizarTextoClave(valor: string): string {
  return valor
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Limpia prefijos numéricos de nombres de pestañas, ej.:
 * "(7). FENIX TONALA" -> "FENIX TONALA"
 * "(5) MEXICO 2000" -> "MEXICO 2000"
 */
export function limpiarNombrePestana(nombreHoja: string): string {
  return nombreHoja
    .replace(/^\s*\(\s*\d+\s*\)\.?\s*/, "")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Convierte cualquier valor de celda Excel a texto limpio.
 */
function limpiarCelda(valor: unknown): string {
  if (valor === null || valor === undefined) return "";
  if (typeof valor === "number") {
    if (!Number.isFinite(valor)) return "";
    return Number.isInteger(valor) ? String(valor) : String(valor).trim();
  }
  return String(valor).replace(/\s+/g, " ").trim();
}

/**
 * Extrae fecha de nacimiento (YYYY-MM-DD) desde los dígitos AAMMDD de la CURP
 * determinando el siglo con el carácter 17 (índice 16):
 * 0-9 -> 19xx, A-Z -> 20xx.
 */
export function extraerFechaNacimientoDesdeCurp(curp: string): string | null {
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
 * Normaliza el género y valida coherencia con la posición 11 (índice 10) de la CURP.
 */
export function normalizarGeneroConCurp(
  generoCrudo: string,
  curp: string
): { genero: GeneroNormalizado | null; error?: string } {
  const sexoCurp = curp.charAt(10);
  const esperadoPorCurp: GeneroNormalizado =
    sexoCurp === "H" ? "MASCULINO" : "FEMENINO";

  if (!generoCrudo) {
    return { genero: esperadoPorCurp };
  }

  const clave = normalizarTextoClave(generoCrudo).toUpperCase();
  let normalizado: GeneroNormalizado | null = null;

  if (
    clave === "MASCULINO" ||
    clave === "HOMBRE" ||
    clave === "H" ||
    clave === "MASC" ||
    clave === "VARONIL"
  ) {
    normalizado = "MASCULINO";
  } else if (
    clave === "FEMENINO" ||
    clave === "MUJER" ||
    clave === "F" ||
    clave === "M" ||
    clave === "FEM" ||
    clave === "FEMENIL"
  ) {
    normalizado = "FEMENINO";
  }

  if (!normalizado) {
    return {
      genero: null,
      error: `Género no reconocido ("${generoCrudo}"). Usa MASCULINO o FEMENINO.`,
    };
  }

  if (normalizado !== esperadoPorCurp) {
    return {
      genero: null,
      error: `El género "${normalizado}" no coincide con la posición 11 de la CURP (${sexoCurp}).`,
    };
  }

  return { genero: normalizado };
}

/**
 * Mapea la columna Función del SIRED a los valores válidos de rol_cedula_t.
 */
export function mapearRolFuncion(funcionCruda: string): RolCedula {
  if (!funcionCruda) return "JUGADOR";

  const clave = normalizarTextoClave(funcionCruda)
    .toUpperCase()
    .replace(/\./g, "")
    .trim();

  if (
    clave === "DEPORTISTA" ||
    clave === "ATLETA" ||
    clave === "JUGADOR" ||
    clave === "JUGADORA"
  ) {
    return "JUGADOR";
  }
  if (
    clave === "ENTRENADOR" ||
    clave === "ENTRENADORA" ||
    clave === "COACH" ||
    clave === "DIRECTOR TECNICO" ||
    clave === "DT"
  ) {
    return "COACH";
  }
  if (
    clave === "ASISTENTE" ||
    clave === "AUXILIAR" ||
    clave === "AUXILIAR TECNICO" ||
    clave === "ENTRENADOR AUXILIAR"
  ) {
    return "ASISTENTE";
  }
  if (clave === "DELEGADO" || clave === "DELEGADA") {
    return "DELEGADO";
  }
  if (
    clave === "REPRESENTANTE" ||
    clave === "DIRECTIVO" ||
    clave === "PRESIDENTE"
  ) {
    return "REPRESENTANTE";
  }
  if (clave === "MEDICO" || clave === "DOCTOR" || clave === "DOCTORA") {
    return "MEDICO";
  }
  if (
    clave === "AUX MEDICO" ||
    clave === "AUXILIAR MEDICO" ||
    clave === "PARAMEDICO" ||
    clave === "FISIOTERAPEUTA"
  ) {
    return "AUX_MEDICO";
  }
  if (clave === "CAPITAN" || clave === "CAPITANA") {
    return "CAPITAN";
  }
  if (clave === "LIBERO") {
    return "LIBERO";
  }

  return "JUGADOR";
}

/**
 * Limpia el folio SIRED. Si viene vacío o es un consecutivo corto menor a 4 dígitos
 * (ej. "1", "2", "15"), devuelve null para enviarlo a Pendientes SIRED.
 */
export function limpiarFolioSired(valorCrudo: string): string | null {
  const limpio = valorCrudo.trim();
  if (!limpio) return null;

  const upper = limpio.toUpperCase();
  if (
    upper === "N/A" ||
    upper === "NA" ||
    upper === "S/N" ||
    upper === "SIN FOLIO" ||
    upper === "PENDIENTE" ||
    upper === "-" ||
    upper === "0"
  ) {
    return null;
  }

  // Consecutivo numérico corto (< 4 dígitos) -> NULL
  if (/^\d{1,3}$/.test(limpio)) {
    return null;
  }

  return limpio;
}

interface IndicesColumnasPermitidas {
  curp: number;
  folioSired: number | null;
  nombres: number | null;
  apellidoPaterno: number | null;
  apellidoMaterno: number | null;
  genero: number | null;
  funcion: number | null;
  liga: number | null;
}

/**
 * Detecta dinámicamente la fila de encabezados buscando la columna CURP
 * y retorna únicamente los índices de columnas permitidas (lista blanca).
 * Todas las columnas sensibles (domicilios, teléfono, correo, RFC, escolaridad, fotos)
 * quedan completamente excluidas.
 */
function detectarEncabezadosPermitidos(
  filas: unknown[][]
): { filaIndice: number; columnas: IndicesColumnasPermitidas } | null {
  const limiteBusqueda = Math.min(filas.length, 30);

  for (let rowIdx = 0; rowIdx < limiteBusqueda; rowIdx++) {
    const fila = filas[rowIdx];
    if (!Array.isArray(fila) || fila.length === 0) continue;

    let idxCurp: number | null = null;
    for (let colIdx = 0; colIdx < fila.length; colIdx++) {
      const clave = normalizarTextoClave(limpiarCelda(fila[colIdx]));
      if (clave === "curp") {
        idxCurp = colIdx;
        break;
      }
    }

    if (idxCurp === null) continue;

    const columnas: IndicesColumnasPermitidas = {
      curp: idxCurp,
      folioSired: null,
      nombres: null,
      apellidoPaterno: null,
      apellidoMaterno: null,
      genero: null,
      funcion: null,
      liga: null,
    };

    for (let colIdx = 0; colIdx < fila.length; colIdx++) {
      const clave = normalizarTextoClave(limpiarCelda(fila[colIdx]));
      if (!clave) continue;

      if (
        columnas.folioSired === null &&
        (clave === "folio sir" ||
          clave === "folio sired" ||
          clave === "sired" ||
          clave.startsWith("folio sir"))
      ) {
        columnas.folioSired = colIdx;
      } else if (
        columnas.nombres === null &&
        (clave === "nombre" || clave === "nombres" || clave === "nombre(s)")
      ) {
        columnas.nombres = colIdx;
      } else if (
        columnas.apellidoPaterno === null &&
        (clave === "apellido paterno" ||
          clave === "ap paterno" ||
          clave === "ap. paterno" ||
          clave === "paterno")
      ) {
        columnas.apellidoPaterno = colIdx;
      } else if (
        columnas.apellidoMaterno === null &&
        (clave === "apellido materno" ||
          clave === "ap materno" ||
          clave === "ap. materno" ||
          clave === "materno")
      ) {
        columnas.apellidoMaterno = colIdx;
      } else if (
        columnas.genero === null &&
        (clave === "genero" || clave === "sexo")
      ) {
        columnas.genero = colIdx;
      } else if (
        columnas.funcion === null &&
        (clave === "funcion" || clave === "rol")
      ) {
        // Excluye explícitamente "funcion en el consejo"
        columnas.funcion = colIdx;
      } else if (
        columnas.liga === null &&
        (clave === "liga" || clave === "municipio")
      ) {
        columnas.liga = colIdx;
      }
    }

    return { filaIndice: rowIdx, columnas };
  }

  return null;
}

/**
 * Parsea un libro Excel (.xlsx) completo leyendo todas sus pestañas
 * y aplicando las reglas de privacidad, limpieza y validación de A.V.E.CH.
 */
export function parsearLibroSired(
  buffer: ArrayBuffer,
  nombreArchivo: string
): ResultadoParseoLibro {
  const workbook = XLSX.read(buffer, { type: "array" });
  const hojas: ResumenHojaSired[] = [];

  for (const nombreHoja of workbook.SheetNames) {
    const worksheet = workbook.Sheets[nombreHoja];
    const nombreLigaLimpio = limpiarNombrePestana(nombreHoja);

    if (!worksheet) {
      hojas.push({
        nombreHoja,
        nombreLigaLimpio,
        filaEncabezado: null,
        totalFilasLeidas: 0,
        validas: [],
        errores: [],
        advertencia: "La pestaña está vacía o no se pudo leer.",
      });
      continue;
    }

    const filas = XLSX.utils.sheet_to_json<unknown[]>(worksheet, {
      header: 1,
      defval: "",
      raw: true,
    });

    const deteccion = detectarEncabezadosPermitidos(filas);

    if (!deteccion) {
      hojas.push({
        nombreHoja,
        nombreLigaLimpio,
        filaEncabezado: null,
        totalFilasLeidas: 0,
        validas: [],
        errores: [],
        advertencia:
          'No se encontró la columna "CURP" en las primeras 30 filas. Pestaña omitida.',
      });
      continue;
    }

    const { filaIndice, columnas } = deteccion;
    const validas: PersonaSiredValida[] = [];
    const errores: FilaSiredError[] = [];
    let totalFilasLeidas = 0;

    for (let i = filaIndice + 1; i < filas.length; i++) {
      const fila = filas[i];
      if (!Array.isArray(fila)) continue;

      const curpRaw = limpiarCelda(fila[columnas.curp]);
      const nombresRaw =
        columnas.nombres !== null ? limpiarCelda(fila[columnas.nombres]) : "";
      const paternoRaw =
        columnas.apellidoPaterno !== null
          ? limpiarCelda(fila[columnas.apellidoPaterno])
          : "";
      const maternoRaw =
        columnas.apellidoMaterno !== null
          ? limpiarCelda(fila[columnas.apellidoMaterno])
          : "";
      const folioRaw =
        columnas.folioSired !== null
          ? limpiarCelda(fila[columnas.folioSired])
          : "";
      const generoRaw =
        columnas.genero !== null ? limpiarCelda(fila[columnas.genero]) : "";
      const funcionRaw =
        columnas.funcion !== null ? limpiarCelda(fila[columnas.funcion]) : "";
      const ligaRaw =
        columnas.liga !== null ? limpiarCelda(fila[columnas.liga]) : "";

      // Ignorar filas completamente vacías en las columnas de datos
      if (!curpRaw && !nombresRaw && !paternoRaw && !maternoRaw && !folioRaw) {
        continue;
      }

      totalFilasLeidas++;
      const numeroFilaExcel = i + 1;
      const curpNormalizada = curpRaw.toUpperCase().replace(/\s+/g, "");
      const nombreReferencia = [nombresRaw, paternoRaw, maternoRaw]
        .filter(Boolean)
        .join(" ");

      if (!CURP_REGEX.test(curpNormalizada)) {
        errores.push({
          hoja: nombreHoja,
          fila: numeroFilaExcel,
          curp: curpNormalizada || "(vacía)",
          nombreReferencia: nombreReferencia || "(sin nombre)",
          motivo:
            "CURP inválida: debe tener exactamente 18 caracteres con formato oficial mexicano.",
        });
        continue;
      }

      const fechaNacimiento = extraerFechaNacimientoDesdeCurp(curpNormalizada);
      if (!fechaNacimiento) {
        errores.push({
          hoja: nombreHoja,
          fila: numeroFilaExcel,
          curp: curpNormalizada,
          nombreReferencia: nombreReferencia || "(sin nombre)",
          motivo:
            "La fecha de nacimiento embebida en la CURP (AAMMDD) no corresponde a una fecha válida.",
        });
        continue;
      }

      const generoRes = normalizarGeneroConCurp(generoRaw, curpNormalizada);
      if (!generoRes.genero) {
        errores.push({
          hoja: nombreHoja,
          fila: numeroFilaExcel,
          curp: curpNormalizada,
          nombreReferencia: nombreReferencia || "(sin nombre)",
          motivo: generoRes.error ?? "Género inválido.",
        });
        continue;
      }

      const ligaTexto = ligaRaw || nombreLigaLimpio || null;
      const candidato = {
        hoja: nombreHoja,
        fila: numeroFilaExcel,
        curp: curpNormalizada,
        nombres: nombresRaw,
        apellido_paterno: paternoRaw,
        apellido_materno: maternoRaw || null,
        fecha_nacimiento: fechaNacimiento,
        genero: generoRes.genero,
        rol_funcion: mapearRolFuncion(funcionRaw),
        folio_sired: limpiarFolioSired(folioRaw),
        liga_origen_texto: ligaTexto,
        lugar_residencia: ligaTexto,
      };

      const validacion = personaSiredSchema.safeParse(candidato);
      if (!validacion.success) {
        const motivo = validacion.error.issues
          .map((issue) => issue.message)
          .join(" ");
        errores.push({
          hoja: nombreHoja,
          fila: numeroFilaExcel,
          curp: curpNormalizada,
          nombreReferencia: nombreReferencia || "(sin nombre)",
          motivo,
        });
        continue;
      }

      validas.push(validacion.data);
    }

    hojas.push({
      nombreHoja,
      nombreLigaLimpio,
      filaEncabezado: filaIndice + 1,
      totalFilasLeidas,
      validas,
      errores,
    });
  }

  return {
    nombreArchivo,
    hojas,
  };
}
