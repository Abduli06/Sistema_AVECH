import type { PersonaPadronRow } from "@/lib/actions/padron";

/**
 * Ordenamiento determinista estándar del Padrón General SIRED:
 * 1. Liga asociada (A -> Z en español usando liga_nombre o liga_origen_texto); sin liga efectiva al final.
 * 2. Folio SIRED (orden numérico natural ascendente); Pendientes SIRED al final de su liga.
 * 3. Desempate alfabético por apellidos y nombre (A -> Z en español), y CURP como desempate final.
 */
export function compararPersonasPadron(
  a: PersonaPadronRow,
  b: PersonaPadronRow
): number {
  const ligaA = a.liga_nombre?.trim() || a.liga_origen_texto?.trim() || "";
  const ligaB = b.liga_nombre?.trim() || b.liga_origen_texto?.trim() || "";
  const tieneLigaA = ligaA.length > 0;
  const tieneLigaB = ligaB.length > 0;

  if (tieneLigaA !== tieneLigaB) {
    return tieneLigaA ? -1 : 1;
  }
  if (tieneLigaA && tieneLigaB) {
    const cmpLiga = ligaA.localeCompare(ligaB, "es", { sensitivity: "base" });
    if (cmpLiga !== 0) return cmpLiga;
  }

  const folioA = a.folio_sired?.trim() ?? "";
  const folioB = b.folio_sired?.trim() ?? "";
  const tieneFolioA = folioA.length > 0;
  const tieneFolioB = folioB.length > 0;

  if (tieneFolioA !== tieneFolioB) {
    return tieneFolioA ? -1 : 1;
  }
  if (tieneFolioA && tieneFolioB) {
    const cmpFolio = folioA.localeCompare(folioB, "es", {
      numeric: true,
      sensitivity: "base",
    });
    if (cmpFolio !== 0) return cmpFolio;
  }

  const nombreA = [a.apellido_paterno, a.apellido_materno, a.nombres]
    .filter(Boolean)
    .join(" ")
    .trim();
  const nombreB = [b.apellido_paterno, b.apellido_materno, b.nombres]
    .filter(Boolean)
    .join(" ")
    .trim();

  const cmpNombre = nombreA.localeCompare(nombreB, "es", {
    sensitivity: "base",
  });
  if (cmpNombre !== 0) return cmpNombre;

  return a.curp.localeCompare(b.curp, "es", { sensitivity: "base" });
}
