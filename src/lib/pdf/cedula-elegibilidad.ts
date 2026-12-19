export const MAX_JUGADORES_CEDULA_OFICIAL = 14;
export const MIN_JUGADORES_CEDULA_DEFAULT = 6;

export interface JugadorElegibilidadInput {
  nombreCompleto: string;
  numeroPlayera: number | null;
  fotoPath: string | null;
  folioSired: string | null;
}

export interface RequisitoCedulaEstado {
  id: "cupo" | "fotos" | "sired";
  titulo: string;
  cumplido: boolean;
  detalle: string;
}

export interface ResultadoElegibilidadCedulaPdf {
  elegible: boolean;
  cupoMinimo: number;
  cupoMaximo: number;
  totalJugadores: number;
  jugadoresSinFoto: string[];
  jugadoresSinSired: string[];
  requisitos: RequisitoCedulaEstado[];
  motivosBloqueo: string[];
}

function formatearEtiquetaJugador(jugador: JugadorElegibilidadInput): string {
  const dorsal =
    jugador.numeroPlayera !== null ? `#${jugador.numeroPlayera} ` : "";
  return `${dorsal}${jugador.nombreCompleto.trim()}`;
}

function resumirListaNombres(nombres: string[], limite = 4): string {
  if (nombres.length <= limite) {
    return nombres.join(", ");
  }
  const visibles = nombres.slice(0, limite).join(", ");
  const restantes = nombres.length - limite;
  return `${visibles} y ${restantes} más`;
}

/**
 * Evalúa las reglas obligatorias de elegibilidad para emitir la Cédula Oficial (PDF).
 * - Jugadores (JUGADOR, CAPITAN, LIBERO): entre cupo_min_jugadores (default 6) y 14.
 * - Fotografía obligatoria en todos los jugadores (foto_path no vacío).
 * - Folio SIRED obligatorio en todos los jugadores únicamente cuando requiere_sired = true.
 * - Oficiales / Cuerpo Técnico son opcionales y nunca bloquean la descarga.
 */
export function evaluarElegibilidadCedulaPdf(params: {
  jugadores: JugadorElegibilidadInput[];
  cupoMinJugadores?: number | null;
  cupoMaxJugadores?: number | null;
  requiereSired: boolean;
}): ResultadoElegibilidadCedulaPdf {
  const cupoMinimo = Math.max(
    1,
    params.cupoMinJugadores ?? MIN_JUGADORES_CEDULA_DEFAULT
  );
  const cupoMaximo = Math.min(
    Math.max(cupoMinimo, params.cupoMaxJugadores ?? MAX_JUGADORES_CEDULA_OFICIAL),
    MAX_JUGADORES_CEDULA_OFICIAL
  );

  const totalJugadores = params.jugadores.length;
  const motivosBloqueo: string[] = [];

  const jugadoresSinFoto = params.jugadores
    .filter((j) => !j.fotoPath || j.fotoPath.trim().length === 0)
    .map(formatearEtiquetaJugador);

  const jugadoresSinSired = params.jugadores
    .filter((j) => !j.folioSired || j.folioSired.trim().length === 0)
    .map(formatearEtiquetaJugador);

  // 1. Cupo mínimo y máximo de jugadores
  let cupoCumplido = true;
  let cupoDetalle = `${totalJugadores} de ${cupoMaximo} jugadores registrados (mínimo ${cupoMinimo}).`;

  if (totalJugadores < cupoMinimo) {
    cupoCumplido = false;
    const faltantes = cupoMinimo - totalJugadores;
    cupoDetalle = `Falta(n) ${faltantes} jugador(es) para alcanzar el mínimo obligatorio de ${cupoMinimo} (actualmente ${totalJugadores}).`;
    motivosBloqueo.push(
      `Cupo mínimo incompleto: se requieren al menos ${cupoMinimo} jugadores en cédula (actualmente tienes ${totalJugadores}).`
    );
  } else if (totalJugadores > MAX_JUGADORES_CEDULA_OFICIAL) {
    cupoCumplido = false;
    cupoDetalle = `Hay ${totalJugadores} jugadores registrados; el máximo oficial permitido es ${MAX_JUGADORES_CEDULA_OFICIAL}.`;
    motivosBloqueo.push(
      `Cupo excedido: la cédula oficial permite un máximo de ${MAX_JUGADORES_CEDULA_OFICIAL} jugadores (actualmente hay ${totalJugadores}).`
    );
  } else if (totalJugadores > cupoMaximo) {
    cupoCumplido = false;
    cupoDetalle = `Hay ${totalJugadores} jugadores registrados; el máximo configurado en esta categoría es ${cupoMaximo}.`;
    motivosBloqueo.push(
      `Cupo excedido: esta categoría permite un máximo de ${cupoMaximo} jugadores (actualmente hay ${totalJugadores}).`
    );
  }

  // 2. Fotografías obligatorias en jugadores
  const fotosCumplidas = totalJugadores > 0 && jugadoresSinFoto.length === 0;
  let fotosDetalle = "Todos los jugadores cuentan con fotografía oficial.";

  if (totalJugadores === 0) {
    fotosDetalle = "Registra jugadores y sube su fotografía oficial.";
  } else if (jugadoresSinFoto.length > 0) {
    const resumen = resumirListaNombres(jugadoresSinFoto);
    fotosDetalle = `Falta fotografía oficial en ${jugadoresSinFoto.length} jugador(es): ${resumen}.`;
    motivosBloqueo.push(
      `Fotografía faltante en ${jugadoresSinFoto.length} jugador(es): ${resumen}.`
    );
  }

  // 3. Folio SIRED condicionado a torneo.requiere_sired
  let siredCumplido = true;
  let siredDetalle =
    "Torneo promocional: no se exige folio SIRED para emitir la cédula.";

  if (params.requiereSired) {
    if (totalJugadores === 0) {
      siredCumplido = false;
      siredDetalle =
        "Torneo federado: todos los jugadores deberán tener folio SIRED asignado.";
    } else if (jugadoresSinSired.length > 0) {
      siredCumplido = false;
      const resumen = resumirListaNombres(jugadoresSinSired);
      siredDetalle = `Falta folio SIRED en ${jugadoresSinSired.length} jugador(es): ${resumen}.`;
      motivosBloqueo.push(
        `Folio SIRED obligatorio pendiente en ${jugadoresSinSired.length} jugador(es): ${resumen}.`
      );
    } else {
      siredCumplido = true;
      siredDetalle = "Todos los jugadores cuentan con folio SIRED válido.";
    }
  }

  const requisitos: RequisitoCedulaEstado[] = [
    {
      id: "cupo",
      titulo: `Cupo de jugadores (${cupoMinimo} a ${cupoMaximo})`,
      cumplido: cupoCumplido,
      detalle: cupoDetalle,
    },
    {
      id: "fotos",
      titulo: "Fotografías oficiales de jugadores",
      cumplido: fotosCumplidas,
      detalle: fotosDetalle,
    },
    {
      id: "sired",
      titulo: params.requiereSired
        ? "Folio SIRED obligatorio (jugadores)"
        : "Folio SIRED (opcional en este torneo)",
      cumplido: siredCumplido,
      detalle: siredDetalle,
    },
  ];

  return {
    elegible: motivosBloqueo.length === 0,
    cupoMinimo,
    cupoMaximo,
    totalJugadores,
    jugadoresSinFoto,
    jugadoresSinSired,
    requisitos,
    motivosBloqueo,
  };
}

function sanitizarSegmentoArchivo(valor: string, fallback: string): string {
  const limpio = valor
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 48);

  return limpio.length > 0 ? limpio : fallback;
}

/**
 * Genera un nombre de archivo limpio y descriptivo: Cedula_<Equipo>_<Categoria>.pdf
 */
export function construirNombreArchivoCedulaPdf(
  equipoNombre: string,
  categoriaNombre: string
): string {
  const eq = sanitizarSegmentoArchivo(equipoNombre, "Equipo");
  const cat = sanitizarSegmentoArchivo(categoriaNombre, "Categoria");
  return `Cedula_${eq}_${cat}.pdf`;
}

/**
 * Genera un nombre de archivo limpio y descriptivo: Roster_<Equipo>_<Categoria>.pdf
 */
export function construirNombreArchivoRosterPdf(
  equipoNombre: string,
  categoriaNombre: string
): string {
  const eq = sanitizarSegmentoArchivo(equipoNombre, "Equipo");
  const cat = sanitizarSegmentoArchivo(categoriaNombre, "Categoria");
  return `Roster_${eq}_${cat}.pdf`;
}
