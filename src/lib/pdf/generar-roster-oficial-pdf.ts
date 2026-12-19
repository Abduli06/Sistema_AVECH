import type { jsPDF } from "jspdf";
import type {
  CedulaOficialPdfPayload,
  IntegranteCedulaPdf,
} from "@/lib/actions/cedula-pdf";
import { construirNombreArchivoRosterPdf } from "@/lib/pdf/cedula-elegibilidad";
import { loadImageForPdf, type LoadedPdfImage } from "@/lib/pdf/image-utils";

// Hoja tamaño Carta en orientación Horizontal (Landscape): 279.4 x 215.9 mm
const PAGE_WIDTH = 279.4;
const PAGE_HEIGHT = 215.9;
const MARGIN_X = 8.0;
const GUTTER_X = 11.4;
const TANTO_WIDTH = (PAGE_WIDTH - MARGIN_X * 2 - GUTTER_X) / 2; // 126.0 mm exactos por tanto

// Geometría de columnas de cada tanto (suma = 126.0 mm)
const COL_NO_W = 9.0;
const GAP_AFTER_NO = 1.5;
const COL_NOMBRE_W = 91.5;
const GAP_AFTER_NOMBRE = 2.0;
const COL_PLAYERA_1_W = 10.0;
const GAP_BETWEEN_PLAYERAS = 2.0;
const COL_PLAYERA_2_W = 10.0;

const TOTAL_SLOTS_JUGADORES = 14;

type RgbTuple = [number, number, number];

const COLORS = {
  black: [0, 0, 0] as RgbTuple,
  white: [255, 255, 255] as RgbTuple,
  textDark: [15, 23, 42] as RgbTuple,
  textSecondary: [51, 65, 85] as RgbTuple,
  textMuted: [100, 116, 139] as RgbTuple,
  cutLine: [203, 213, 225] as RgbTuple,
  underline: [148, 163, 184] as RgbTuple,
};

function safeUpper(valor: string | null | undefined): string {
  return (valor ?? "").trim().toUpperCase();
}

function formatRamaRoster(rama: string): string {
  if (rama === "VARONIL") return "VARONIL";
  if (rama === "FEMENIL") return "FEMENIL";
  if (rama === "MIXTO") return "MIXTO";
  return rama.toUpperCase();
}

function formatNombreJugadorRoster(jugador: IntegranteCedulaPdf): string {
  const base = safeUpper(jugador.nombre_completo);
  if (jugador.rol_en_equipo === "CAPITAN") return `${base} (C)`;
  if (jugador.rol_en_equipo === "LIBERO") return `${base} (L)`;
  return base;
}

function drawContainedImage(
  doc: jsPDF,
  img: LoadedPdfImage,
  boxX: number,
  boxY: number,
  boxW: number,
  boxH: number
) {
  const ratio = img.width / Math.max(img.height, 1);
  let drawW = boxW;
  let drawH = boxW / ratio;
  if (drawH > boxH) {
    drawH = boxH;
    drawW = boxH * ratio;
  }
  const offsetX = boxX + (boxW - drawW) / 2;
  const offsetY = boxY + (boxH - drawH) / 2;
  doc.addImage(img.dataUrl, img.format, offsetX, offsetY, drawW, drawH);
}

/**
 * Dibuja texto en una sola línea reduciendo ligeramente el tamaño de fuente si excede maxWidth
 * y truncando con puntos suspensivos solo como último recurso.
 */
function drawFittedSingleLineText(
  doc: jsPDF,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  options: {
    align?: "left" | "center" | "right";
    fontSize: number;
    minFontSize?: number;
    bold?: boolean;
    color?: RgbTuple;
  }
) {
  const clean = text.trim();
  if (!clean) return;

  const align = options.align ?? "left";
  const color = options.color ?? COLORS.black;
  const minFontSize = options.minFontSize ?? Math.max(5.0, options.fontSize - 2.2);
  let currentSize = options.fontSize;

  doc.setFont("helvetica", options.bold ? "bold" : "normal");
  doc.setTextColor(color[0], color[1], color[2]);
  doc.setFontSize(currentSize);

  while (currentSize > minFontSize && doc.getTextWidth(clean) > maxWidth) {
    currentSize = Number((currentSize - 0.25).toFixed(2));
    doc.setFontSize(currentSize);
  }

  let output = clean;
  if (doc.getTextWidth(output) > maxWidth) {
    while (output.length > 3 && doc.getTextWidth(`${output}...`) > maxWidth) {
      output = output.slice(0, -1).trimEnd();
    }
    output = `${output}...`;
  }

  doc.text(output, x, y, { align, baseline: "middle" });
}

interface RosterLogos {
  fmvb: LoadedPdfImage;
  ceavch: LoadedPdfImage;
  avechWatermark: LoadedPdfImage;
}

/**
 * Dibuja un tanto completo del Roster Oficial en la posición horizontal x0.
 * Se invoca dos veces (mitad izquierda y mitad derecha) para replicar exactamente Roster_oficial.png.
 */
function drawRosterTanto(
  doc: jsPDF,
  payload: CedulaOficialPdfPayload,
  logos: RosterLogos,
  x0: number
) {
  const xNo = x0;
  const xNombre = xNo + COL_NO_W + GAP_AFTER_NO;
  const xPlayera1 = xNombre + COL_NOMBRE_W + GAP_AFTER_NOMBRE;
  const xPlayera2 = xPlayera1 + COL_PLAYERA_1_W + GAP_BETWEEN_PLAYERAS;
  const playeraGroupCenterX =
    xPlayera1 + (COL_PLAYERA_1_W + GAP_BETWEEN_PLAYERAS + COL_PLAYERA_2_W) / 2;
  const tantoCenterX = x0 + TANTO_WIDTH / 2;

  // 1. Encabezado superior: Logos FMVB (izq.) y CEAVCH (der.) + Título y datos del torneo
  const headerTopY = 8.0;
  drawContainedImage(doc, logos.fmvb, x0, headerTopY, 23.0, 21.0);
  drawContainedImage(
    doc,
    logos.ceavch,
    x0 + TANTO_WIDTH - 23.0,
    headerTopY,
    23.0,
    21.0
  );

  const centerTextMaxW = TANTO_WIDTH - 49.0;
  drawFittedSingleLineText(doc, "ROSTER OFICIAL", tantoCenterX, headerTopY + 3.6, centerTextMaxW, {
    align: "center",
    fontSize: 12.5,
    minFontSize: 10.5,
    bold: true,
    color: COLORS.black,
  });

  drawFittedSingleLineText(
    doc,
    safeUpper(payload.torneo.nombre),
    tantoCenterX,
    headerTopY + 9.4,
    centerTextMaxW,
    {
      align: "center",
      fontSize: 7.0,
      minFontSize: 5.5,
      bold: true,
      color: COLORS.textDark,
    }
  );

  const catRamaTexto = `${safeUpper(payload.categoria.nombre)} · ${formatRamaRoster(payload.categoria.rama)}`;
  drawFittedSingleLineText(
    doc,
    catRamaTexto,
    tantoCenterX,
    headerTopY + 13.6,
    centerTextMaxW,
    {
      align: "center",
      fontSize: 6.7,
      minFontSize: 5.4,
      bold: true,
      color: COLORS.textSecondary,
    }
  );

  const ligaClubPartes: string[] = [];
  if (payload.equipo.liga_nombre) {
    ligaClubPartes.push(`LIGA: ${safeUpper(payload.equipo.liga_nombre)}`);
  }
  if (payload.equipo.club_nombre) {
    ligaClubPartes.push(`CLUB: ${safeUpper(payload.equipo.club_nombre)}`);
  }
  if (ligaClubPartes.length > 0) {
    drawFittedSingleLineText(
      doc,
      ligaClubPartes.join(" · "),
      tantoCenterX,
      headerTopY + 17.5,
      centerTextMaxW,
      {
        align: "center",
        fontSize: 6.0,
        minFontSize: 5.0,
        bold: false,
        color: COLORS.textMuted,
      }
    );
  }

  // 2. Fila "Equipo:" + "Playera" (y colores 1o. / 2o. de public.equipos)
  const equipoRowY = 35.6;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.4);
  doc.setTextColor(0, 0, 0);
  doc.text("Equipo:", x0, equipoRowY, { align: "left", baseline: "middle" });

  const equipoValX = x0 + 13.2;
  const equipoValMaxW = xPlayera1 - equipoValX - 2.5;
  drawFittedSingleLineText(
    doc,
    safeUpper(payload.equipo.nombre),
    equipoValX,
    equipoRowY,
    equipoValMaxW,
    {
      align: "left",
      fontSize: 8.8,
      minFontSize: 6.6,
      bold: true,
      color: COLORS.black,
    }
  );

  doc.setDrawColor(COLORS.underline[0], COLORS.underline[1], COLORS.underline[2]);
  doc.setLineWidth(0.25);
  doc.line(equipoValX, equipoRowY + 2.2, xPlayera1 - 2.5, equipoRowY + 2.2);

  // Etiqueta "Playera" sobre 1o. y 2o.
  const tieneColoresPlayera = Boolean(
    payload.equipo.uniforme_playera_1 || payload.equipo.uniforme_playera_2
  );
  drawFittedSingleLineText(
    doc,
    "Playera",
    playeraGroupCenterX,
    tieneColoresPlayera ? 33.4 : equipoRowY,
    COL_PLAYERA_1_W + GAP_BETWEEN_PLAYERAS + COL_PLAYERA_2_W + 4.0,
    {
      align: "center",
      fontSize: 8.0,
      minFontSize: 6.8,
      bold: true,
      color: COLORS.black,
    }
  );

  if (payload.equipo.uniforme_playera_1) {
    drawFittedSingleLineText(
      doc,
      safeUpper(payload.equipo.uniforme_playera_1),
      xPlayera1 + COL_PLAYERA_1_W / 2,
      37.7,
      COL_PLAYERA_1_W + 1.4,
      {
        align: "center",
        fontSize: 5.2,
        minFontSize: 4.3,
        bold: false,
        color: COLORS.textSecondary,
      }
    );
  }
  if (payload.equipo.uniforme_playera_2) {
    drawFittedSingleLineText(
      doc,
      safeUpper(payload.equipo.uniforme_playera_2),
      xPlayera2 + COL_PLAYERA_2_W / 2,
      37.7,
      COL_PLAYERA_2_W + 1.4,
      {
        align: "center",
        fontSize: 5.2,
        minFontSize: 4.3,
        bold: false,
        color: COLORS.textSecondary,
      }
    );
  }

  // 3. Encabezados negros de la tabla principal: No. | NOMBRE DEL ATLETA | 1o. | 2o.
  const tableHeaderY = 40.4;
  const tableHeaderH = 6.0;
  const headerYMid = tableHeaderY + tableHeaderH / 2;

  doc.setFillColor(0, 0, 0);
  doc.roundedRect(xNo, tableHeaderY, COL_NO_W, tableHeaderH, 1.0, 1.0, "F");
  doc.roundedRect(xNombre, tableHeaderY, COL_NOMBRE_W, tableHeaderH, 1.0, 1.0, "F");
  doc.roundedRect(
    xPlayera1,
    tableHeaderY,
    COL_PLAYERA_1_W,
    tableHeaderH,
    1.0,
    1.0,
    "F"
  );
  doc.roundedRect(
    xPlayera2,
    tableHeaderY,
    COL_PLAYERA_2_W,
    tableHeaderH,
    1.0,
    1.0,
    "F"
  );

  doc.setFont("helvetica", "bold");
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(7.8);
  doc.text("No.", xNo + COL_NO_W / 2, headerYMid, {
    align: "center",
    baseline: "middle",
  });
  doc.setFontSize(8.2);
  doc.text("NOMBRE DEL ATLETA", xNombre + COL_NOMBRE_W / 2, headerYMid, {
    align: "center",
    baseline: "middle",
  });
  doc.setFontSize(7.8);
  doc.text("1o.", xPlayera1 + COL_PLAYERA_1_W / 2, headerYMid, {
    align: "center",
    baseline: "middle",
  });
  doc.text("2o.", xPlayera2 + COL_PLAYERA_2_W / 2, headerYMid, {
    align: "center",
    baseline: "middle",
  });

  // 4. Marca de agua institucional A.V.E.CH. centrada detrás de los renglones de atletas
  const rowsStartY = 48.0;
  const rowH = 7.4;
  const rowGap = 1.4;
  const rowPitch = rowH + rowGap; // 8.8 mm

  const wmSize = 72.0;
  const wmBoxX = xNombre + (COL_NOMBRE_W - wmSize) / 2;
  const wmBoxY = rowsStartY + rowPitch * 1.45;
  drawContainedImage(doc, logos.avechWatermark, wmBoxX, wmBoxY, wmSize, wmSize);

  // 5. Filas numeradas 1 a 14 (con barra divisoria negra entre 12 y 13)
  const dividerGapBefore = 1.6;
  const dividerH = 1.8;
  const dividerGapAfter = 1.6;

  doc.setDrawColor(0, 0, 0);
  doc.setLineWidth(0.45);

  for (let i = 0; i < TOTAL_SLOTS_JUGADORES; i += 1) {
    const slotNumber = i + 1;
    const jugador = payload.jugadores[i] ?? null;

    let y = rowsStartY + i * rowPitch;
    if (slotNumber >= 13) {
      // Desplazamiento adicional tras la barra separadora entre 12 y 13
      y += dividerGapBefore + dividerH + dividerGapAfter - rowGap;
    }

    const yMid = y + rowH / 2;

    // Dibujar barra negra separadora justo después del renglón 12
    if (slotNumber === 12) {
      const dividerY = y + rowH + dividerGapBefore;
      doc.setFillColor(0, 0, 0);
      doc.roundedRect(x0, dividerY, TANTO_WIDTH, dividerH, 0.5, 0.5, "F");
    }

    // Cajas con borde redondeado negro (stroke-only para dejar ver la marca de agua A.V.E.CH.)
    doc.setDrawColor(0, 0, 0);
    doc.setLineWidth(0.42);
    doc.roundedRect(xNo, y, COL_NO_W, rowH, 1.1, 1.1, "S");
    doc.roundedRect(xNombre, y, COL_NOMBRE_W, rowH, 1.1, 1.1, "S");
    doc.roundedRect(xPlayera1, y, COL_PLAYERA_1_W, rowH, 1.1, 1.1, "S");
    doc.roundedRect(xPlayera2, y, COL_PLAYERA_2_W, rowH, 1.1, 1.1, "S");

    // Número de lista fijo (1..14)
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.4);
    doc.setTextColor(0, 0, 0);
    doc.text(String(slotNumber), xNo + COL_NO_W / 2, yMid, {
      align: "center",
      baseline: "middle",
    });

    if (jugador) {
      // Nombre completo (+ indicador (C) o (L) si aplica)
      drawFittedSingleLineText(
        doc,
        formatNombreJugadorRoster(jugador),
        xNombre + 2.2,
        yMid,
        COL_NOMBRE_W - 4.4,
        {
          align: "left",
          fontSize: 8.0,
          minFontSize: 6.2,
          bold: true,
          color: COLORS.black,
        }
      );

      // Columna 1o.: dorsal oficial del jugador
      if (jugador.numero_playera !== null) {
        doc.setFont("helvetica", "bold");
        doc.setFontSize(9.0);
        doc.setTextColor(0, 0, 0);
        doc.text(
          String(jugador.numero_playera),
          xPlayera1 + COL_PLAYERA_1_W / 2,
          yMid,
          { align: "center", baseline: "middle" }
        );
      }

      // Columna 2o.: intencionalmente en blanco para anotación en cancha/mesa
    }
  }

  // 6. Bloque OFICIALES (ET = Coach/Entrenador, AE = Asistente/Auxiliar)
  const row14BottomY =
    rowsStartY +
    13 * rowPitch +
    (dividerGapBefore + dividerH + dividerGapAfter - rowGap) +
    rowH;

  const oficialesBarY = row14BottomY + 2.2;
  const oficialesBarH = 5.6;

  doc.setFillColor(0, 0, 0);
  doc.roundedRect(x0, oficialesBarY, TANTO_WIDTH, oficialesBarH, 1.0, 1.0, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.2);
  doc.setTextColor(255, 255, 255);
  doc.text("OFICIALES", tantoCenterX, oficialesBarY + oficialesBarH / 2, {
    align: "center",
    baseline: "middle",
  });

  const oficialRowH = 7.6;
  const oficialGap = 1.6;
  const oficialNameX = xNombre;
  const oficialNameW = TANTO_WIDTH - COL_NO_W - GAP_AFTER_NO; // 115.5 mm

  const officialRows: { sigla: "ET" | "AE"; nombre: string }[] = [
    {
      sigla: "ET",
      nombre: safeUpper(payload.oficiales.COACH?.nombre_completo),
    },
    {
      sigla: "AE",
      nombre: safeUpper(payload.oficiales.ASISTENTE?.nombre_completo),
    },
  ];

  officialRows.forEach((ofRow, idx) => {
    const y = oficialesBarY + oficialesBarH + 1.6 + idx * (oficialRowH + oficialGap);
    const yMid = y + oficialRowH / 2;

    doc.setFillColor(0, 0, 0);
    doc.roundedRect(xNo, y, COL_NO_W, oficialRowH, 1.1, 1.1, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.2);
    doc.setTextColor(255, 255, 255);
    doc.text(ofRow.sigla, xNo + COL_NO_W / 2, yMid, {
      align: "center",
      baseline: "middle",
    });

    doc.setDrawColor(0, 0, 0);
    doc.setLineWidth(0.42);
    doc.roundedRect(oficialNameX, y, oficialNameW, oficialRowH, 1.1, 1.1, "S");

    if (ofRow.nombre) {
      drawFittedSingleLineText(
        doc,
        ofRow.nombre,
        oficialNameX + 2.2,
        yMid,
        oficialNameW - 4.4,
        {
          align: "left",
          fontSize: 8.0,
          minFontSize: 6.2,
          bold: true,
          color: COLORS.black,
        }
      );
    }
  });

  // 7. Pie discreto de identificación para cada ejemplar recortado
  const footerY = PAGE_HEIGHT - 6.2;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(5.8);
  doc.setTextColor(COLORS.textMuted[0], COLORS.textMuted[1], COLORS.textMuted[2]);
  doc.text("A.V.E.CH. · Roster Oficial para Mesa de Anotación", x0, footerY, {
    align: "left",
    baseline: "middle",
  });
  doc.text("(C) Capitán  ·  (L) Líbero", x0 + TANTO_WIDTH, footerY, {
    align: "right",
    baseline: "middle",
  });
}

/**
 * Genera y descarga en el navegador el Roster Oficial de Juego (PDF de 1 página tamaño Carta horizontal,
 * formato doble/duplicado fiel a Roster_oficial.png) a partir del payload validado en servidor por
 * obtenerDatosCedulaPdfAction.
 */
export async function generarRosterOficialPdf(
  payload: CedulaOficialPdfPayload
): Promise<string> {
  const [{ jsPDF }, logoFmvb, logoCeavch, logoAvechWatermark] = await Promise.all([
    import("jspdf"),
    loadImageForPdf("/FMVB.png", { format: "PNG", maxSize: 480 }),
    loadImageForPdf("/CEAVCH.png", { format: "PNG", maxSize: 480 }),
    loadImageForPdf("/A.V.E.CH.png", {
      format: "PNG",
      maxSize: 520,
      opacity: 0.14,
    }),
  ]);

  const doc = new jsPDF({
    orientation: "landscape",
    unit: "mm",
    format: "letter",
    compress: true,
  });

  doc.setProperties({
    title: `Roster Oficial - ${payload.equipo.nombre}`,
    subject: `${payload.torneo.nombre} - ${payload.categoria.nombre} (${payload.categoria.rama})`,
    creator: "Sistema Integral A.V.E.CH.",
  });

  const logos: RosterLogos = {
    fmvb: logoFmvb,
    ceavch: logoCeavch,
    avechWatermark: logoAvechWatermark,
  };

  // Tanto izquierdo
  drawRosterTanto(doc, payload, logos, MARGIN_X);

  // Guía de corte vertical sutil al centro de la hoja
  const centerX = PAGE_WIDTH / 2;
  doc.setDrawColor(COLORS.cutLine[0], COLORS.cutLine[1], COLORS.cutLine[2]);
  doc.setLineWidth(0.25);
  doc.setLineDashPattern([2.0, 2.0], 0);
  doc.line(centerX, 6.0, centerX, PAGE_HEIGHT - 6.0);
  doc.setLineDashPattern([], 0);

  // Tanto derecho (idéntico)
  drawRosterTanto(doc, payload, logos, MARGIN_X + TANTO_WIDTH + GUTTER_X);

  const archivoNombre = construirNombreArchivoRosterPdf(
    payload.equipo.nombre,
    payload.categoria.nombre
  );
  doc.save(archivoNombre);
  return archivoNombre;
}
