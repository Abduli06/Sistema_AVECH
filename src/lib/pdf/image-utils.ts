export interface LoadedPdfImage {
  dataUrl: string;
  format: "PNG" | "JPEG";
  width: number;
  height: number;
}

function loadBlobAsImage(blob: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error("No se pudo decodificar la imagen en el navegador."));
    };
    img.src = objectUrl;
  });
}

/**
 * Descarga una imagen (WebP, PNG o JPEG) y la rasteriza mediante <canvas>
 * a PNG o JPEG compatible con jsPDF.
 * - Usar format="PNG" para logos institucionales (preserva transparencia y maneja WebP con extensión .png).
 * - Usar format="JPEG" para fotografías de atletas (convierte .webp de Supabase Storage y reduce peso del PDF).
 */
export async function loadImageForPdf(
  url: string,
  options: {
    format: "PNG" | "JPEG";
    maxSize?: number;
    quality?: number;
    background?: string;
    /** Opacidad aplicada al rasterizar en canvas (0..1, default 1). Útil para marcas de agua. */
    opacity?: number;
  }
): Promise<LoadedPdfImage> {
  const isRemote = url.startsWith("http://") || url.startsWith("https://");
  const response = await fetch(url, {
    mode: isRemote ? "cors" : "same-origin",
    cache: "no-store",
  });

  if (!response.ok) {
    throw new Error(`No se pudo descargar la imagen (${response.status}).`);
  }

  const blob = await response.blob();
  const img = await loadBlobAsImage(blob);

  const naturalWidth = img.naturalWidth || img.width;
  const naturalHeight = img.naturalHeight || img.height;

  if (naturalWidth <= 0 || naturalHeight <= 0) {
    throw new Error("La imagen descargada tiene dimensiones inválidas.");
  }

  const maxSize = options.maxSize ?? 420;
  const scale = Math.min(1, maxSize / Math.max(naturalWidth, naturalHeight));
  const targetWidth = Math.max(1, Math.round(naturalWidth * scale));
  const targetHeight = Math.max(1, Math.round(naturalHeight * scale));

  const canvas = document.createElement("canvas");
  canvas.width = targetWidth;
  canvas.height = targetHeight;

  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("El navegador no pudo inicializar el lienzo de imagen.");
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";

  if (options.format === "JPEG") {
    ctx.fillStyle = options.background ?? "#FFFFFF";
    ctx.fillRect(0, 0, targetWidth, targetHeight);
  }

  const alpha =
    typeof options.opacity === "number"
      ? Math.max(0, Math.min(1, options.opacity))
      : 1;
  ctx.globalAlpha = alpha;
  ctx.drawImage(img, 0, 0, targetWidth, targetHeight);
  ctx.globalAlpha = 1;

  const mime = options.format === "PNG" ? "image/png" : "image/jpeg";
  const quality = options.format === "JPEG" ? (options.quality ?? 0.88) : undefined;
  const dataUrl = canvas.toDataURL(mime, quality);

  return {
    dataUrl,
    format: options.format,
    width: targetWidth,
    height: targetHeight,
  };
}
