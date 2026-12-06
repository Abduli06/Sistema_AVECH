export const ALLOWED_PHOTO_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
] as const;

export type AllowedPhotoMimeType = (typeof ALLOWED_PHOTO_MIME_TYPES)[number];

export const MAX_PHOTO_DIMENSION = 600;
export const MAX_PHOTO_BYTES = 150 * 1024; // 150 KB exactos
export const MAX_INPUT_PHOTO_BYTES = 15 * 1024 * 1024; // 15 MB límite de entrada

export interface PhotoCropArea {
  /** Coordenada X inicial en píxeles de la imagen original */
  sx: number;
  /** Coordenada Y inicial en píxeles de la imagen original */
  sy: number;
  /** Lado del recuadro 1:1 en píxeles de la imagen original */
  size: number;
}

export interface CompressedPhotoResult {
  file: File;
  blob: Blob;
  mimeType: "image/webp" | "image/jpeg";
  extension: "webp" | "jpg";
  originalSizeBytes: number;
  compressedSizeBytes: number;
  width: number;
  height: number;
  quality: number;
  usedFallbackJpeg: boolean;
}

const ALLOWED_MIME_SET = new Set<string>(ALLOWED_PHOTO_MIME_TYPES);
const QUALITY_STEPS = [0.82, 0.74, 0.66, 0.58, 0.5, 0.42] as const;

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return "0 B";
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}

function isSupportedInputFile(file: File): boolean {
  if (ALLOWED_MIME_SET.has(file.type)) {
    return true;
  }
  // Respaldo por extensión si algún navegador móvil omite file.type
  const name = file.name.toLowerCase();
  return (
    name.endsWith(".jpg") ||
    name.endsWith(".jpeg") ||
    name.endsWith(".png") ||
    name.endsWith(".webp")
  );
}

export function validatePhotoInputFile(inputFile: File): void {
  if (!isSupportedInputFile(inputFile)) {
    throw new Error(
      "Formato no compatible. Selecciona una imagen en formato JPG, PNG o WebP."
    );
  }

  if (inputFile.size === 0) {
    throw new Error("El archivo de imagen está vacío.");
  }

  if (inputFile.size > MAX_INPUT_PHOTO_BYTES) {
    throw new Error(
      "La imagen seleccionada supera 15 MB. Selecciona una fotografía más ligera."
    );
  }
}

function detectWebpCanvasSupport(): boolean {
  if (typeof document === "undefined") return false;
  try {
    const canvas = document.createElement("canvas");
    canvas.width = 1;
    canvas.height = 1;
    return canvas.toDataURL("image/webp").startsWith("data:image/webp");
  } catch {
    return false;
  }
}

interface DecodedImageSource {
  source: CanvasImageSource;
  width: number;
  height: number;
  cleanup: () => void;
}

async function decodeImageFile(file: File): Promise<DecodedImageSource> {
  // createImageBitmap respeta automáticamente la orientación EXIF en móviles modernos
  if (typeof createImageBitmap === "function") {
    try {
      const bitmap = await createImageBitmap(file);
      return {
        source: bitmap,
        width: bitmap.width,
        height: bitmap.height,
        cleanup: () => bitmap.close(),
      };
    } catch {
      // Continuar con respaldo HTMLImageElement
    }
  }

  return new Promise<DecodedImageSource>((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();

    img.onload = () => {
      resolve({
        source: img,
        width: img.naturalWidth || img.width,
        height: img.naturalHeight || img.height,
        cleanup: () => URL.revokeObjectURL(objectUrl),
      });
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(
        new Error(
          "No se pudo leer la imagen seleccionada. Verifica que el archivo no esté dañado."
        )
      );
    };

    img.src = objectUrl;
  });
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: "image/webp" | "image/jpeg",
  quality: number
): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), mimeType, quality);
  });
}

function drawCredentialSquare(
  canvas: HTMLCanvasElement,
  source: CanvasImageSource,
  srcWidth: number,
  srcHeight: number,
  targetSize: number,
  cropArea?: PhotoCropArea
): void {
  canvas.width = targetSize;
  canvas.height = targetSize;

  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("El navegador no pudo inicializar el lienzo de compresión.");
  }

  // Fondo blanco limpio para PNG con transparencia y compatibilidad PDF/JPEG
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, targetSize, targetSize);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";

  let sx: number;
  let sy: number;
  let cropSide: number;

  if (cropArea && Number.isFinite(cropArea.size) && cropArea.size > 0) {
    const maxSide = Math.min(srcWidth, srcHeight);
    cropSide = Math.max(1, Math.min(cropArea.size, maxSide));
    sx = Math.max(0, Math.min(cropArea.sx, srcWidth - cropSide));
    sy = Math.max(0, Math.min(cropArea.sy, srcHeight - cropSide));
  } else {
    // Recorte centrado cuadrado tipo credencial (con ligero enfoque superior en fotos verticales)
    cropSide = Math.min(srcWidth, srcHeight);
    sx = Math.max(0, Math.floor((srcWidth - cropSide) / 2));
    sy =
      srcHeight > srcWidth
        ? Math.max(0, Math.floor((srcHeight - cropSide) * 0.2))
        : Math.max(0, Math.floor((srcHeight - cropSide) / 2));
  }

  ctx.drawImage(
    source,
    sx,
    sy,
    cropSide,
    cropSide,
    0,
    0,
    targetSize,
    targetSize
  );
}

/**
 * Procesa una imagen en el navegador usando <canvas>:
 * - Valida formato (JPEG, PNG, WebP).
 * - Aplica recorte cuadrado tipo credencial (área exacta del usuario o centrado automático) a 600x600 px.
 * - Comprime iterativamente a WebP (con respaldo JPEG si el navegador no soporta WebP)
 *   garantizando un peso final <= 150 KB.
 */
export async function compressAthletePhoto(
  inputFile: File,
  baseFilename = "foto-atleta",
  cropArea?: PhotoCropArea
): Promise<CompressedPhotoResult> {
  if (typeof window === "undefined" || typeof document === "undefined") {
    throw new Error("La compresión de imágenes solo puede ejecutarse en el navegador.");
  }

  validatePhotoInputFile(inputFile);

  const decoded = await decodeImageFile(inputFile);

  try {
    if (decoded.width <= 0 || decoded.height <= 0) {
      throw new Error("No se pudieron leer las dimensiones de la imagen.");
    }

    const supportsWebp = detectWebpCanvasSupport();
    const preferredMime: "image/webp" | "image/jpeg" = supportsWebp
      ? "image/webp"
      : "image/jpeg";

    const cropSide = Math.min(decoded.width, decoded.height);
    const initialTarget = cropArea
      ? MAX_PHOTO_DIMENSION
      : Math.min(MAX_PHOTO_DIMENSION, cropSide);
    const dimensionCandidates = [
      initialTarget,
      Math.min(480, initialTarget),
      Math.min(380, initialTarget),
      Math.min(300, initialTarget),
    ].filter((val, index, arr) => val > 0 && arr.indexOf(val) === index);

    const canvas = document.createElement("canvas");

    let bestBlob: Blob | null = null;
    let bestMime: "image/webp" | "image/jpeg" = preferredMime;
    let bestWidth = initialTarget;
    let bestQuality: number = QUALITY_STEPS[0];

    for (const targetSize of dimensionCandidates) {
      drawCredentialSquare(
        canvas,
        decoded.source,
        decoded.width,
        decoded.height,
        targetSize,
        cropArea
      );

      for (const quality of QUALITY_STEPS) {
        let blob = await canvasToBlob(canvas, preferredMime, quality);
        let actualMime: "image/webp" | "image/jpeg" = preferredMime;

        // Si el navegador reportó WebP pero devolvió otro tipo o null, usar JPEG
        if (!blob || (preferredMime === "image/webp" && blob.type !== "image/webp")) {
          blob = await canvasToBlob(canvas, "image/jpeg", quality);
          actualMime = "image/jpeg";
        }

        if (!blob) continue;

        if (!bestBlob || blob.size < bestBlob.size) {
          bestBlob = blob;
          bestMime = actualMime;
          bestWidth = targetSize;
          bestQuality = quality;
        }

        if (blob.size <= MAX_PHOTO_BYTES) {
          const extension = actualMime === "image/webp" ? "webp" : "jpg";
          const safeBase = baseFilename.replace(/[^A-Za-z0-9_-]/g, "") || "foto-atleta";
          const outputFile = new File([blob], `${safeBase}.${extension}`, {
            type: actualMime,
          });

          return {
            file: outputFile,
            blob,
            mimeType: actualMime,
            extension,
            originalSizeBytes: inputFile.size,
            compressedSizeBytes: blob.size,
            width: targetSize,
            height: targetSize,
            quality,
            usedFallbackJpeg: actualMime === "image/jpeg",
          };
        }
      }
    }

    if (!bestBlob || bestBlob.size > MAX_PHOTO_BYTES) {
      throw new Error(
        "No se logró comprimir la imagen por debajo de 150 KB. Intenta con otra fotografía."
      );
    }

    const extension = bestMime === "image/webp" ? "webp" : "jpg";
    const safeBase = baseFilename.replace(/[^A-Za-z0-9_-]/g, "") || "foto-atleta";
    const outputFile = new File([bestBlob], `${safeBase}.${extension}`, {
      type: bestMime,
    });

    return {
      file: outputFile,
      blob: bestBlob,
      mimeType: bestMime,
      extension,
      originalSizeBytes: inputFile.size,
      compressedSizeBytes: bestBlob.size,
      width: bestWidth,
      height: bestWidth,
      quality: bestQuality,
      usedFallbackJpeg: bestMime === "image/jpeg",
    };
  } finally {
    decoded.cleanup();
  }
}
