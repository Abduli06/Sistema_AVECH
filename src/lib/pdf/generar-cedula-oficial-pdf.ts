import type { jsPDF } from "jspdf";
import type {
  CedulaOficialPdfPayload,
  IntegranteCedulaPdf,
  RolOficialCedulaPdf,
} from "@/lib/actions/cedula-pdf";
import { formatearFechaSoloLectura, type RolCedula } from "@/lib/personas/curp";
import { loadImageForPdf, type LoadedPdfImage } from "@/lib/pdf/image-utils";

const PAGE_WIDTH = 215.9; // Carta (Letter) Portrait width in mm
const PAGE_HEIGHT = 279.4; // Carta (Letter) Portrait height in mm
const MARGIN_X = 8.45; // 215.9 - 2 * 8.45 = 199.0 mm
const CONTENT_WIDTH = 199.0;

// 9 columnas exactas de la plantilla oficial (suma = 199.0 mm)
const COLS = {
  no: 8.0,
  nombre: 45.0,
  fechaNac: 18.0,
  curp: 34.0,
  ciudad: 21.0,
  noPlayera: 12.0,
  sired: 24.0,
  foto: 19.0,
  rol: 18.0,
} as const;

const COL_LIST: { key: keyof typeof COLS; width: number; label: string }[] = [
  { key: "no", width: COLS.no, label: "No." },
  { key: "nombre", width: COLS.nombre, label: "Nombre" },
  { key: "fechaNac", width: COLS.fechaNac, label: "Fecha\nNac." },
  { key: "curp", width: COLS.curp, label: "CURP" },
  { key: "ciudad", width: COLS.ciudad, label: "Ciudad" },
  { key: "noPlayera", width: COLS.noPlayera, label: "No.\nPlayera" },
  { key: "sired", width: COLS.sired, label: "Sired" },
  { key: "foto", width: COLS.foto, label: "Foto" },
  { key: "rol", width: COLS.rol, label: "Rol" },
];

type RgbTuple = [number, number, number];

const COLORS = {
  royalDark: [0, 32, 128] as RgbTuple, // #002080 (No., Rol, UNIFORME, marco)
  royalHeader: [0, 51, 204] as RgbTuple, // #0033CC (Encabezado de tabla)
  yellowLabel: [255, 192, 0] as RgbTuple, // #FFC000 (Etiquetas encabezado)
  roseTint: [242, 220, 219] as RgbTuple, // #F2DCDB (CURP y No. Playera)
  medicoRow: [217, 225, 242] as RgbTuple, // #D9E1F2 (Médico / Aux. Médico)
  medicoRol: [142, 169, 219] as RgbTuple, // #8EA9DB (Rol Médico / Aux. Médico)
  coachRow: [196, 189, 151] as RgbTuple, // #C4BD97 (Coach / Asistente)
  white: [255, 255, 255] as RgbTuple,
  borderLight: [148, 163, 184] as RgbTuple, // #94A3B8
  borderDark: [30, 41, 59] as RgbTuple, // #1E293B
  textDark: [15, 23, 42] as RgbTuple, // #0F172A
  textMuted: [71, 85, 105] as RgbTuple, // #475569
};

interface OfficialSlotDef {
  rowNumber: number;
  roleKey: RolOficialCedulaPdf | "PDTE_LIGA";
  rolLabel: string;
  rowFill: RgbTuple;
  rolFill: RgbTuple;
}

const OFFICIAL_SLOTS: OfficialSlotDef[] = [
  {
    rowNumber: 15,
    roleKey: "MEDICO",
    rolLabel: "Médico",
    rowFill: COLORS.medicoRow,
    rolFill: COLORS.medicoRol,
  },
  {
    rowNumber: 16,
    roleKey: "AUX_MEDICO",
    rolLabel: "Aux.\nMédico",
    rowFill: COLORS.medicoRow,
    rolFill: COLORS.medicoRol,
  },
  {
    rowNumber: 17,
    roleKey: "DELEGADO",
    rolLabel: "DELEGADO",
    rowFill: COLORS.white,
    rolFill: COLORS.royalDark,
  },
  {
    rowNumber: 18,
    roleKey: "REPRESENTANTE",
    rolLabel: "REPRESEN-\nTANTE",
    rowFill: COLORS.white,
    rolFill: COLORS.royalDark,
  },
  {
    rowNumber: 19,
    roleKey: "COACH",
    rolLabel: "COACH",
    rowFill: COLORS.coachRow,
    rolFill: COLORS.royalDark,
  },
  {
    rowNumber: 20,
    roleKey: "ASISTENTE",
    rolLabel: "ASISTENTE",
    rowFill: COLORS.coachRow,
    rolFill: COLORS.royalDark,
  },
  {
    rowNumber: 21,
    roleKey: "PDTE_LIGA",
    rolLabel: "Pdte. Liga",
    rowFill: COLORS.white,
    rolFill: COLORS.royalDark,
  },
];

function formatRolJugadorPdf(rol: RolCedula): string {
  if (rol === "CAPITAN") return "CAPITÁN";
  if (rol === "LIBERO") return "LÍBERO";
  return "JUGADOR";
}

function formatRamaPdf(rama: string): string {
  if (rama === "VARONIL") return "VARONIL";
  if (rama === "FEMENIL") return "FEMENIL";
  if (rama === "MIXTO") return "MIXTO";
  return rama.toUpperCase();
}

function formatFechaTorneoPdf(
  fechaInicio: string,
  fechaFin: string | null
): string {
  const inicio = formatearFechaSoloLectura(fechaInicio);
  if (fechaFin && fechaFin !== fechaInicio) {
    return `${inicio} al ${formatearFechaSoloLectura(fechaFin)}`;
  }
  return inicio;
}

function safeUpper(valor: string | null | undefined): string {
  return (valor ?? "").trim().toUpperCase();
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

function drawFittedMultilineText(
  doc: jsPDF,
  text: string,
  x: number,
  yCenter: number,
  maxWidth: number,
  options: {
    align?: "left" | "center";
    fontSize?: number;
    maxLines?: number;
    bold?: boolean;
    color?: RgbTuple;
    lineHeightFactor?: number;
  } = {}
) {
  const clean = text.trim();
  if (!clean) return;

  const fontSize = options.fontSize ?? 7.2;
  const maxLines = options.maxLines ?? 2;
  const align = options.align ?? "center";
  const color = options.color ?? COLORS.textDark;
  const lineHeightMm = (fontSize * 0.352778) * (options.lineHeightFactor ?? 1.22);

  doc.setFont("helvetica", options.bold ? "bold" : "normal");
  doc.setFontSize(fontSize);
  doc.setTextColor(color[0], color[1], color[2]);

  let lines = doc.splitTextToSize(clean, Math.max(maxWidth, 2)) as string[];
  if (lines.length > maxLines) {
    const truncated = lines.slice(0, maxLines);
    let last = truncated[maxLines - 1] ?? "";
    while (
      last.length > 3 &&
      doc.getTextWidth(`${last}...`) > maxWidth
    ) {
      last = last.slice(0, -1).trimEnd();
    }
    truncated[maxLines - 1] = `${last}...`;
    lines = truncated;
  }

  const totalHeight = (lines.length - 1) * lineHeightMm;
  const startY = yCenter - totalHeight / 2;

  for (let i = 0; i < lines.length; i += 1) {
    doc.text(lines[i], x, startY + i * lineHeightMm, {
      align,
      baseline: "middle",
    });
  }
}

function drawTableColumnHeader(doc: jsPDF, startY: number, height: number) {
  let cursorX = MARGIN_X;
  doc.setDrawColor(COLORS.white[0], COLORS.white[1], COLORS.white[2]);
  doc.setLineWidth(0.2);

  for (const col of COL_LIST) {
    doc.setFillColor(
      COLORS.royalHeader[0],
      COLORS.royalHeader[1],
      COLORS.royalHeader[2]
    );
    doc.rect(cursorX, startY, col.width, height, "FD");

    const lines = col.label.split("\n");
    const fontSize = col.key === "noPlayera" || col.key === "fechaNac" ? 6.4 : 7.1;
    const lineHeightMm = fontSize * 0.352778 * 1.15;
    const totalH = (lines.length - 1) * lineHeightMm;
    const y0 = startY + height / 2 - totalH / 2;

    doc.setFont("helvetica", "bold");
    doc.setFontSize(fontSize);
    doc.setTextColor(255, 255, 255);

    for (let i = 0; i < lines.length; i += 1) {
      doc.text(lines[i], cursorX + col.width / 2, y0 + i * lineHeightMm, {
        align: "center",
        baseline: "middle",
      });
    }

    cursorX += col.width;
  }
}

function drawParticipantRow(
  doc: jsPDF,
  params: {
    rowNumber: number;
    y: number;
    rowHeight: number;
    integrante: IntegranteCedulaPdf | null;
    overrideNombre?: string;
    rolLabel: string;
    rowFill: RgbTuple;
    rolFill: RgbTuple;
    requiereSired: boolean;
    esFilaJugador: boolean;
    photoImage: LoadedPdfImage | null;
  }
) {
  const {
    rowNumber,
    y,
    rowHeight,
    integrante,
    overrideNombre,
    rolLabel,
    rowFill,
    rolFill,
    requiereSired,
    esFilaJugador,
    photoImage,
  } = params;

  const yMid = y + rowHeight / 2;
  let cursorX = MARGIN_X;

  doc.setLineWidth(0.2);
  doc.setDrawColor(
    COLORS.borderLight[0],
    COLORS.borderLight[1],
    COLORS.borderLight[2]
  );

  // 1. Columna No.
  doc.setFillColor(
    COLORS.royalDark[0],
    COLORS.royalDark[1],
    COLORS.royalDark[2]
  );
  doc.rect(cursorX, y, COLS.no, rowHeight, "FD");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(7.8);
  doc.setTextColor(255, 255, 255);
  doc.text(String(rowNumber), cursorX + COLS.no / 2, yMid, {
    align: "center",
    baseline: "middle",
  });
  cursorX += COLS.no;

  // 2. Columna Nombre
  doc.setFillColor(rowFill[0], rowFill[1], rowFill[2]);
  doc.rect(cursorX, y, COLS.nombre, rowHeight, "FD");
  const nombreTexto = integrante
    ? safeUpper(integrante.nombre_completo)
    : safeUpper(overrideNombre);
  if (nombreTexto) {
    drawFittedMultilineText(doc, nombreTexto, cursorX + 1.4, yMid, COLS.nombre - 2.8, {
      align: "left",
      fontSize: 6.9,
      maxLines: 3,
      bold: true,
    });
  }
  cursorX += COLS.nombre;

  // 3. Columna Fecha Nac.
  doc.setFillColor(rowFill[0], rowFill[1], rowFill[2]);
  doc.rect(cursorX, y, COLS.fechaNac, rowHeight, "FD");
  if (integrante?.fecha_nacimiento) {
    drawFittedMultilineText(
      doc,
      formatearFechaSoloLectura(integrante.fecha_nacimiento),
      cursorX + COLS.fechaNac / 2,
      yMid,
      COLS.fechaNac - 1.5,
      { align: "center", fontSize: 6.8, maxLines: 1 }
    );
  }
  cursorX += COLS.fechaNac;

  // 4. Columna CURP (sombreado rosa suave si la fila es blanca)
  const curpFill = rowFill === COLORS.white ? COLORS.roseTint : rowFill;
  doc.setFillColor(curpFill[0], curpFill[1], curpFill[2]);
  doc.rect(cursorX, y, COLS.curp, rowHeight, "FD");
  if (integrante?.curp) {
    drawFittedMultilineText(
      doc,
      safeUpper(integrante.curp),
      cursorX + COLS.curp / 2,
      yMid,
      COLS.curp - 1.5,
      { align: "center", fontSize: 6.7, maxLines: 1, bold: false }
    );
  }
  cursorX += COLS.curp;

  // 5. Columna Ciudad
  doc.setFillColor(rowFill[0], rowFill[1], rowFill[2]);
  doc.rect(cursorX, y, COLS.ciudad, rowHeight, "FD");
  if (integrante?.lugar_residencia) {
    drawFittedMultilineText(
      doc,
      safeUpper(integrante.lugar_residencia),
      cursorX + COLS.ciudad / 2,
      yMid,
      COLS.ciudad - 2.0,
      { align: "center", fontSize: 6.3, maxLines: 2 }
    );
  }
  cursorX += COLS.ciudad;

  // 6. Columna No. Playera (sombreado rosa suave si la fila es blanca)
  const dorsalFill = rowFill === COLORS.white ? COLORS.roseTint : rowFill;
  doc.setFillColor(dorsalFill[0], dorsalFill[1], dorsalFill[2]);
  doc.rect(cursorX, y, COLS.noPlayera, rowHeight, "FD");
  if (esFilaJugador && integrante && integrante.numero_playera !== null) {
    drawFittedMultilineText(
      doc,
      String(integrante.numero_playera),
      cursorX + COLS.noPlayera / 2,
      yMid,
      COLS.noPlayera - 1.5,
      { align: "center", fontSize: 9.2, maxLines: 1, bold: true }
    );
  }
  cursorX += COLS.noPlayera;

  // 7. Columna Sired
  doc.setFillColor(rowFill[0], rowFill[1], rowFill[2]);
  doc.rect(cursorX, y, COLS.sired, rowHeight, "FD");
  if (integrante) {
    const siredTexto = integrante.folio_sired
      ? safeUpper(integrante.folio_sired)
      : !requiereSired && esFilaJugador
        ? "N/A"
        : "";
    if (siredTexto) {
      drawFittedMultilineText(
        doc,
        siredTexto,
        cursorX + COLS.sired / 2,
        yMid,
        COLS.sired - 1.8,
        {
          align: "center",
          fontSize: 6.7,
          maxLines: 2,
          color: integrante.folio_sired ? COLORS.textDark : COLORS.textMuted,
        }
      );
    }
  }
  cursorX += COLS.sired;

  // 8. Columna Foto
  doc.setFillColor(rowFill[0], rowFill[1], rowFill[2]);
  doc.rect(cursorX, y, COLS.foto, rowHeight, "FD");
  if (photoImage) {
    const pad = 1.0;
    const maxSide = Math.min(COLS.foto - pad * 2, rowHeight - pad * 2);
    const boxX = cursorX + (COLS.foto - maxSide) / 2;
    const boxY = y + (rowHeight - maxSide) / 2;
    drawContainedImage(doc, photoImage, boxX, boxY, maxSide, maxSide);
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.15);
    doc.rect(boxX, boxY, maxSide, maxSide, "S");
  }
  cursorX += COLS.foto;

  // 9. Columna Rol
  doc.setDrawColor(
    COLORS.borderLight[0],
    COLORS.borderLight[1],
    COLORS.borderLight[2]
  );
  doc.setLineWidth(0.2);
  doc.setFillColor(rolFill[0], rolFill[1], rolFill[2]);
  doc.rect(cursorX, y, COLS.rol, rowHeight, "FD");

  if (rolLabel) {
    const rolLines = rolLabel.split("\n");
    const rolFontSize = rolLines.length > 1 || rolLabel.length > 9 ? 5.8 : 6.7;
    const lineHeightMm = rolFontSize * 0.352778 * 1.18;
    const totalH = (rolLines.length - 1) * lineHeightMm;
    const y0 = yMid - totalH / 2;

    doc.setFont("helvetica", "bold");
    doc.setFontSize(rolFontSize);
    doc.setTextColor(255, 255, 255);
    for (let i = 0; i < rolLines.length; i += 1) {
      doc.text(rolLines[i], cursorX + COLS.rol / 2, y0 + i * lineHeightMm, {
        align: "center",
        baseline: "middle",
      });
    }
  }
}

function drawMetadataBlock(
  doc: jsPDF,
  payload: CedulaOficialPdfPayload,
  startY: number
): number {
  const rowH = 5.5;
  const leftW = 145.0;
  const rightX = MARGIN_X + leftW;
  const rightW = CONTENT_WIDTH - leftW; // 54.0 mm

  const labelW = 22.0;
  const col2W = 46.0;
  const ramaW = 40.0;
  const catW = leftW - labelW - col2W - ramaW; // 37.0 mm
  const unifLabelW = 20.0;
  const unifValW = rightW - unifLabelW; // 34.0 mm

  const drawCell = (
    x: number,
    y: number,
    w: number,
    h: number,
    text: string,
    opts: {
      fill: RgbTuple;
      textColor?: RgbTuple;
      bold?: boolean;
      align?: "left" | "center";
      fontSize?: number;
    }
  ) => {
    doc.setFillColor(opts.fill[0], opts.fill[1], opts.fill[2]);
    doc.setDrawColor(
      COLORS.borderDark[0],
      COLORS.borderDark[1],
      COLORS.borderDark[2]
    );
    doc.setLineWidth(0.2);
    doc.rect(x, y, w, h, "FD");

    if (!text.trim()) return;
    const align = opts.align ?? "left";
    const textX = align === "center" ? x + w / 2 : x + 1.4;
    drawFittedMultilineText(doc, text, textX, y + h / 2, w - 2.6, {
      align,
      fontSize: opts.fontSize ?? 6.8,
      maxLines: 1,
      bold: opts.bold ?? false,
      color: opts.textColor ?? COLORS.textDark,
    });
  };

  // Fila 1: Campeonato | UNIFORME:
  const y1 = startY;
  const campeonatoTexto = payload.torneo.sede
    ? `${safeUpper(payload.torneo.nombre)} (${safeUpper(payload.torneo.sede)})`
    : safeUpper(payload.torneo.nombre);

  drawCell(MARGIN_X, y1, labelW, rowH, "Campeonato:", {
    fill: COLORS.yellowLabel,
    bold: true,
    fontSize: 6.6,
  });
  drawCell(MARGIN_X + labelW, y1, leftW - labelW, rowH, campeonatoTexto, {
    fill: COLORS.white,
    bold: true,
    fontSize: 7.2,
  });
  drawCell(rightX, y1, rightW, rowH, "UNIFORME:", {
    fill: COLORS.royalDark,
    textColor: COLORS.white,
    bold: true,
    align: "center",
    fontSize: 7.2,
  });

  // Fila 2: Fecha | RAMA (etiqueta) | Categoría (etiqueta) | SHORT
  const y2 = y1 + rowH;
  drawCell(MARGIN_X, y2, labelW, rowH, "Fecha:", {
    fill: COLORS.yellowLabel,
    bold: true,
    fontSize: 6.6,
  });
  drawCell(
    MARGIN_X + labelW,
    y2,
    col2W,
    rowH,
    formatFechaTorneoPdf(payload.torneo.fecha_inicio, payload.torneo.fecha_fin),
    { fill: COLORS.white, align: "center", fontSize: 6.8 }
  );
  drawCell(MARGIN_X + labelW + col2W, y2, ramaW, rowH, "RAMA", {
    fill: COLORS.yellowLabel,
    bold: true,
    align: "center",
    fontSize: 6.6,
  });
  drawCell(MARGIN_X + labelW + col2W + ramaW, y2, catW, rowH, "Categoría", {
    fill: COLORS.yellowLabel,
    bold: true,
    align: "center",
    fontSize: 6.6,
  });
  drawCell(rightX, y2, unifLabelW, rowH, "SHORT:", {
    fill: COLORS.yellowLabel,
    bold: true,
    fontSize: 6.5,
  });
  drawCell(
    rightX + unifLabelW,
    y2,
    unifValW,
    rowH,
    safeUpper(payload.equipo.uniforme_short),
    { fill: COLORS.white, align: "center", fontSize: 6.7 }
  );

  // Fila 3: Equipo | Rama valor | Categoría valor | PLAYERA 1
  const y3 = y2 + rowH;
  drawCell(MARGIN_X, y3, labelW, rowH, "Equipo:", {
    fill: COLORS.yellowLabel,
    bold: true,
    fontSize: 6.6,
  });
  drawCell(MARGIN_X + labelW, y3, col2W, rowH, safeUpper(payload.equipo.nombre), {
    fill: COLORS.white,
    bold: true,
    fontSize: 7.1,
  });
  drawCell(
    MARGIN_X + labelW + col2W,
    y3,
    ramaW,
    rowH,
    formatRamaPdf(payload.categoria.rama),
    { fill: COLORS.white, bold: true, align: "center", fontSize: 7.0 }
  );
  drawCell(
    MARGIN_X + labelW + col2W + ramaW,
    y3,
    catW,
    rowH,
    safeUpper(payload.categoria.nombre),
    { fill: COLORS.white, bold: true, align: "center", fontSize: 6.9 }
  );
  drawCell(
    rightX,
    y3,
    unifLabelW,
    rowH,
    payload.equipo.uniforme_playera_2 ? "PLAYERA 1:" : "PLAYERA:",
    {
      fill: COLORS.yellowLabel,
      bold: true,
      fontSize: 6.3,
    }
  );
  drawCell(
    rightX + unifLabelW,
    y3,
    unifValW,
    rowH,
    safeUpper(payload.equipo.uniforme_playera_1),
    { fill: COLORS.white, align: "center", fontSize: 6.7 }
  );

  // Fila 4: Liga Part. | PLAYERA 2 (o Club)
  const y4 = y3 + rowH;
  const ligaPartTexto = safeUpper(
    payload.equipo.liga_nombre || payload.equipo.club_nombre || ""
  );
  drawCell(MARGIN_X, y4, labelW, rowH, "Liga Part.:", {
    fill: COLORS.yellowLabel,
    bold: true,
    fontSize: 6.6,
  });
  drawCell(MARGIN_X + labelW, y4, leftW - labelW, rowH, ligaPartTexto, {
    fill: COLORS.white,
    bold: true,
    fontSize: 7.0,
  });

  if (payload.equipo.uniforme_playera_2) {
    drawCell(rightX, y4, unifLabelW, rowH, "PLAYERA 2:", {
      fill: COLORS.yellowLabel,
      bold: true,
      fontSize: 6.3,
    });
    drawCell(
      rightX + unifLabelW,
      y4,
      unifValW,
      rowH,
      safeUpper(payload.equipo.uniforme_playera_2),
      { fill: COLORS.white, align: "center", fontSize: 6.7 }
    );
  } else {
    drawCell(rightX, y4, unifLabelW, rowH, "CLUB:", {
      fill: COLORS.yellowLabel,
      bold: true,
      fontSize: 6.5,
    });
    drawCell(
      rightX + unifLabelW,
      y4,
      unifValW,
      rowH,
      safeUpper(payload.equipo.club_nombre),
      { fill: COLORS.white, align: "center", fontSize: 6.6 }
    );
  }

  return y4 + rowH;
}

function drawPageFooter(
  doc: jsPDF,
  leftText: string,
  pageNumber: 1 | 2
) {
  const y = PAGE_HEIGHT - 6.8;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(6.6);
  doc.setTextColor(
    COLORS.textMuted[0],
    COLORS.textMuted[1],
    COLORS.textMuted[2]
  );
  doc.text(leftText, MARGIN_X, y, { align: "left", baseline: "middle" });
  doc.setFont("helvetica", "bold");
  doc.text(`Página ${pageNumber} de 2`, MARGIN_X + CONTENT_WIDTH, y, {
    align: "right",
    baseline: "middle",
  });
}

/**
 * Genera y descarga en el navegador la Cédula Oficial de Inscripción (PDF de 2 páginas tamaño Carta)
 * a partir del payload validado en servidor por obtenerDatosCedulaPdfAction.
 */
export async function generarCedulaOficialPdf(
  payload: CedulaOficialPdfPayload
): Promise<void> {
  const [{ jsPDF }, logoFmvb, logoAvech] = await Promise.all([
    import("jspdf"),
    loadImageForPdf("/FMVB.png", { format: "PNG", maxSize: 480 }),
    loadImageForPdf("/A.V.E.CH.png", { format: "PNG", maxSize: 480 }),
  ]);

  // Cargar y convertir fotografías .webp/.jpg de jugadores (obligatorias) y oficiales (opcionales)
  const photoMap = new Map<string, LoadedPdfImage>();

  const playerPhotoTasks = payload.jugadores.map(async (jugador) => {
    if (!jugador.foto_url) {
      throw new Error(
        `El jugador ${jugador.nombre_completo} no cuenta con URL de fotografía oficial.`
      );
    }
    try {
      const img = await loadImageForPdf(jugador.foto_url, {
        format: "JPEG",
        maxSize: 360,
        quality: 0.88,
        background: "#FFFFFF",
      });
      photoMap.set(jugador.persona_id, img);
    } catch {
      throw new Error(
        `No se pudo cargar la fotografía de ${jugador.nombre_completo} desde Storage. Verifica tu conexión e intenta nuevamente.`
      );
    }
  });

  const officialList = Object.values(payload.oficiales).filter(
    (item): item is IntegranteCedulaPdf => item !== null
  );
  const officialPhotoTasks = officialList.map(async (oficial) => {
    if (!oficial.foto_url || photoMap.has(oficial.persona_id)) return;
    try {
      const img = await loadImageForPdf(oficial.foto_url, {
        format: "JPEG",
        maxSize: 360,
        quality: 0.88,
        background: "#FFFFFF",
      });
      photoMap.set(oficial.persona_id, img);
    } catch {
      // Oficiales son opcionales: si falla su foto opcional no bloqueamos el documento
    }
  });

  await Promise.all([...playerPhotoTasks, ...officialPhotoTasks]);

  const doc = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: "letter",
    compress: true,
  });

  doc.setProperties({
    title: `Cédula Oficial - ${payload.equipo.nombre}`,
    subject: `${payload.torneo.nombre} - ${payload.categoria.nombre} (${payload.categoria.rama})`,
    creator: "Sistema Integral A.V.E.CH.",
  });

  // =========================================================================
  // PÁGINA 1: Encabezado institucional + Metadatos + 14 Jugadores
  // =========================================================================
  const headerTopY = 5.5;
  const headerHeight = 16.0;
  drawContainedImage(doc, logoFmvb, MARGIN_X + 1.0, headerTopY, 16.5, 15.5);
  drawContainedImage(
    doc,
    logoAvech,
    MARGIN_X + CONTENT_WIDTH - 17.5,
    headerTopY,
    16.5,
    15.5
  );

  doc.setFont("helvetica", "bold");
  doc.setFontSize(10.5);
  doc.setTextColor(
    COLORS.royalDark[0],
    COLORS.royalDark[1],
    COLORS.royalDark[2]
  );
  doc.text(
    "ASOCIACIÓN DE VOLEIBOL DEL ESTADO DE CHIAPAS, A.C.",
    PAGE_WIDTH / 2,
    headerTopY + 4.8,
    { align: "center", baseline: "middle" }
  );

  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.8);
  doc.setTextColor(
    COLORS.textDark[0],
    COLORS.textDark[1],
    COLORS.textDark[2]
  );
  doc.text(
    "CÉDULA OFICIAL DE INSCRIPCIÓN",
    PAGE_WIDTH / 2,
    headerTopY + 9.6,
    { align: "center", baseline: "middle" }
  );

  doc.setFont("helvetica", "normal");
  doc.setFontSize(6.8);
  doc.setTextColor(
    COLORS.textMuted[0],
    COLORS.textMuted[1],
    COLORS.textMuted[2]
  );
  doc.text(
    "FEDERACIÓN MEXICANA DE VOLEIBOL · A.V.E.CH.",
    PAGE_WIDTH / 2,
    headerTopY + 13.8,
    { align: "center", baseline: "middle" }
  );

  // Línea divisoria institucional
  doc.setDrawColor(
    COLORS.royalDark[0],
    COLORS.royalDark[1],
    COLORS.royalDark[2]
  );
  doc.setLineWidth(0.55);
  doc.line(
    MARGIN_X,
    headerTopY + headerHeight + 0.8,
    MARGIN_X + CONTENT_WIDTH,
    headerTopY + headerHeight + 0.8
  );

  // Bloque de metadatos del equipo
  const metaBottomY = drawMetadataBlock(
    doc,
    payload,
    headerTopY + headerHeight + 2.2
  );

  // Encabezado de tabla + 14 filas de jugadores
  const table1StartY = metaBottomY + 2.0;
  const tableHeaderH = 7.0;
  const playerRowH = 15.0;

  drawTableColumnHeader(doc, table1StartY, tableHeaderH);

  let currentY = table1StartY + tableHeaderH;
  for (let i = 0; i < 14; i += 1) {
    const jugador = payload.jugadores[i] ?? null;
    drawParticipantRow(doc, {
      rowNumber: i + 1,
      y: currentY,
      rowHeight: playerRowH,
      integrante: jugador,
      rolLabel: jugador ? formatRolJugadorPdf(jugador.rol_en_equipo) : "",
      rowFill: COLORS.white,
      rolFill: COLORS.royalDark,
      requiereSired: payload.torneo.requiere_sired,
      esFilaJugador: true,
      photoImage: jugador ? (photoMap.get(jugador.persona_id) ?? null) : null,
    });
    currentY += playerRowH;
  }

  // Marco azul exterior de la tabla de Página 1 (estilo formato oficial)
  doc.setDrawColor(
    COLORS.royalDark[0],
    COLORS.royalDark[1],
    COLORS.royalDark[2]
  );
  doc.setLineWidth(0.6);
  doc.rect(
    MARGIN_X,
    table1StartY,
    CONTENT_WIDTH,
    tableHeaderH + 14 * playerRowH,
    "S"
  );

  drawPageFooter(
    doc,
    `${payload.torneo.nombre} · ${payload.equipo.nombre} · ${payload.categoria.nombre} (${formatRamaPdf(payload.categoria.rama)})`,
    1
  );

  // =========================================================================
  // PÁGINA 2: Encabezado de continuación + Oficiales (15–21) + Firma y Sello
  // =========================================================================
  doc.addPage("letter", "portrait");

  const p2HeaderY = 6.0;
  const p2HeaderH = 14.0;
  drawContainedImage(doc, logoFmvb, MARGIN_X + 1.0, p2HeaderY, 14.0, 13.5);
  drawContainedImage(
    doc,
    logoAvech,
    MARGIN_X + CONTENT_WIDTH - 15.0,
    p2HeaderY,
    14.0,
    13.5
  );

  doc.setFont("helvetica", "bold");
  doc.setFontSize(9.5);
  doc.setTextColor(
    COLORS.royalDark[0],
    COLORS.royalDark[1],
    COLORS.royalDark[2]
  );
  doc.text(
    "CÉDULA OFICIAL DE INSCRIPCIÓN — CUERPO TÉCNICO Y VALIDACIÓN",
    PAGE_WIDTH / 2,
    p2HeaderY + 4.0,
    { align: "center", baseline: "middle" }
  );

  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.0);
  doc.setTextColor(
    COLORS.textDark[0],
    COLORS.textDark[1],
    COLORS.textDark[2]
  );
  doc.text(
    `${safeUpper(payload.equipo.nombre)}  ·  ${safeUpper(payload.categoria.nombre)} (${formatRamaPdf(payload.categoria.rama)})`,
    PAGE_WIDTH / 2,
    p2HeaderY + 8.4,
    { align: "center", baseline: "middle" }
  );

  doc.setFont("helvetica", "normal");
  doc.setFontSize(6.8);
  doc.setTextColor(
    COLORS.textMuted[0],
    COLORS.textMuted[1],
    COLORS.textMuted[2]
  );
  const p2Sub = [
    safeUpper(payload.torneo.nombre),
    payload.equipo.liga_nombre
      ? `LIGA: ${safeUpper(payload.equipo.liga_nombre)}`
      : null,
  ]
    .filter(Boolean)
    .join("  ·  ");
  doc.text(p2Sub, PAGE_WIDTH / 2, p2HeaderY + 12.2, {
    align: "center",
    baseline: "middle",
  });

  doc.setDrawColor(
    COLORS.royalDark[0],
    COLORS.royalDark[1],
    COLORS.royalDark[2]
  );
  doc.setLineWidth(0.55);
  doc.line(
    MARGIN_X,
    p2HeaderY + p2HeaderH + 0.8,
    MARGIN_X + CONTENT_WIDTH,
    p2HeaderY + p2HeaderH + 0.8
  );

  // Tabla de Oficiales (filas 15 a 21)
  const table2StartY = p2HeaderY + p2HeaderH + 2.6;
  const officialRowH = 16.0;

  drawTableColumnHeader(doc, table2StartY, tableHeaderH);

  let y2Cursor = table2StartY + tableHeaderH;
  for (const slot of OFFICIAL_SLOTS) {
    const oficial =
      slot.roleKey === "PDTE_LIGA" ? null : payload.oficiales[slot.roleKey];
    const overrideNombre =
      slot.roleKey === "PDTE_LIGA"
        ? (payload.equipo.liga_presidente ?? undefined)
        : undefined;

    drawParticipantRow(doc, {
      rowNumber: slot.rowNumber,
      y: y2Cursor,
      rowHeight: officialRowH,
      integrante: oficial,
      overrideNombre,
      rolLabel: slot.rolLabel,
      rowFill: slot.rowFill,
      rolFill: slot.rolFill,
      requiereSired: payload.torneo.requiere_sired,
      esFilaJugador: false,
      photoImage: oficial ? (photoMap.get(oficial.persona_id) ?? null) : null,
    });
    y2Cursor += officialRowH;
  }

  // Bloque inferior para Firma Presidente de Liga y Sello (enmarcado como en la referencia)
  const firmaBoxTopY = y2Cursor;
  const firmaBoxH = 74.0;

  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(
    COLORS.royalDark[0],
    COLORS.royalDark[1],
    COLORS.royalDark[2]
  );
  doc.setLineWidth(0.4);
  doc.rect(MARGIN_X, firmaBoxTopY, CONTENT_WIDTH, firmaBoxH, "FD");

  // Texto de protesta / validación
  drawFittedMultilineText(
    doc,
    "Declaramos que la información y documentación de los integrantes inscritos en la presente Cédula Oficial son verídicas y se sujetan al reglamento vigente de la A.V.E.CH. y de la Federación Mexicana de Voleibol.",
    PAGE_WIDTH / 2,
    firmaBoxTopY + 8.5,
    CONTENT_WIDTH - 16,
    {
      align: "center",
      fontSize: 7.0,
      maxLines: 2,
      color: COLORS.textMuted,
    }
  );

  // Columna izquierda: Firma Presidente de Liga
  const firmaCenterX = MARGIN_X + CONTENT_WIDTH * 0.28;
  const firmaLineY = firmaBoxTopY + 52.0;
  const firmaLineW = 68.0;

  doc.setDrawColor(
    COLORS.borderDark[0],
    COLORS.borderDark[1],
    COLORS.borderDark[2]
  );
  doc.setLineWidth(0.35);
  doc.line(
    firmaCenterX - firmaLineW / 2,
    firmaLineY,
    firmaCenterX + firmaLineW / 2,
    firmaLineY
  );

  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.2);
  doc.setTextColor(
    COLORS.textDark[0],
    COLORS.textDark[1],
    COLORS.textDark[2]
  );
  doc.text("Firma Presidente de Liga", firmaCenterX, firmaLineY + 5.0, {
    align: "center",
    baseline: "middle",
  });

  if (payload.equipo.liga_presidente) {
    drawFittedMultilineText(
      doc,
      safeUpper(payload.equipo.liga_presidente),
      firmaCenterX,
      firmaLineY + 10.0,
      firmaLineW + 10,
      { align: "center", fontSize: 6.8, maxLines: 1, color: COLORS.textMuted }
    );
  }
  if (payload.equipo.liga_nombre) {
    drawFittedMultilineText(
      doc,
      safeUpper(payload.equipo.liga_nombre),
      firmaCenterX,
      firmaLineY + (payload.equipo.liga_presidente ? 14.2 : 10.0),
      firmaLineW + 16,
      { align: "center", fontSize: 6.4, maxLines: 1, color: COLORS.textMuted }
    );
  }

  // Columna derecha: Recuadro de Sello
  const selloCenterX = MARGIN_X + CONTENT_WIDTH * 0.74;
  const selloW = 46.0;
  const selloH = 34.0;
  const selloX = selloCenterX - selloW / 2;
  const selloY = firmaLineY - selloH;

  doc.setDrawColor(
    COLORS.borderLight[0],
    COLORS.borderLight[1],
    COLORS.borderLight[2]
  );
  doc.setLineWidth(0.35);
  doc.rect(selloX, selloY, selloW, selloH, "S");

  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.2);
  doc.setTextColor(
    COLORS.textDark[0],
    COLORS.textDark[1],
    COLORS.textDark[2]
  );
  doc.text("Sello", selloCenterX, firmaLineY + 5.0, {
    align: "center",
    baseline: "middle",
  });

  // Marco azul exterior envolviendo tabla de oficiales + bloque de firma/sello
  doc.setDrawColor(
    COLORS.royalDark[0],
    COLORS.royalDark[1],
    COLORS.royalDark[2]
  );
  doc.setLineWidth(0.6);
  doc.rect(
    MARGIN_X,
    table2StartY,
    CONTENT_WIDTH,
    tableHeaderH + OFFICIAL_SLOTS.length * officialRowH + firmaBoxH,
    "S"
  );

  drawPageFooter(
    doc,
    `Sistema Integral A.V.E.CH. · ${payload.archivoNombre}`,
    2
  );

  doc.save(payload.archivoNombre);
}
