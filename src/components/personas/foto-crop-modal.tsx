"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  Crop,
  Loader2,
  Move,
  RotateCcw,
  Upload,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import type { PhotoCropArea } from "@/lib/images/compress-photo";
import { Button } from "@/components/ui/button";

interface FotoCropModalProps {
  file: File;
  nombreCompleto: string;
  procesando: boolean;
  error: string | null;
  onCancel: () => void;
  onConfirm: (cropArea: PhotoCropArea) => void;
}

const MIN_ZOOM = 1;
const MAX_ZOOM = 3;
const ZOOM_STEP = 0.15;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function FotoCropModal({
  file,
  nombreCompleto,
  procesando,
  error,
  onCancel,
  onConfirm,
}: FotoCropModalProps) {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const dragOriginRef = useRef<{
    x: number;
    y: number;
    offsetX: number;
    offsetY: number;
  } | null>(null);
  const pinchOriginRef = useRef<{
    distance: number;
    zoom: number;
  } | null>(null);

  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [imageSize, setImageSize] = useState<{ w: number; h: number } | null>(
    null
  );
  const [imageError, setImageError] = useState<string | null>(null);
  const [viewportSize, setViewportSize] = useState<number>(300);

  const [zoom, setZoom] = useState<number>(1);
  const [offset, setOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);

  // Crear y limpiar Object URL del archivo seleccionado
  useEffect(() => {
    const url = URL.createObjectURL(file);
    setImageUrl(url);
    setImageSize(null);
    setImageError(null);
    setZoom(1);
    setOffset({ x: 0, y: 0 });

    return () => {
      URL.revokeObjectURL(url);
    };
  }, [file]);

  // Bloquear scroll de fondo mientras el modal está abierto y permitir cerrar con Escape
  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !procesando) {
        onCancel();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [onCancel, procesando]);

  // Medir el tamaño real del recuadro 1:1 para cálculos exactos
  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;

    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0) {
        setViewportSize(rect.width);
      }
    };

    updateSize();

    if (typeof ResizeObserver !== "undefined") {
      const observer = new ResizeObserver(updateSize);
      observer.observe(el);
      return () => observer.disconnect();
    }

    window.addEventListener("resize", updateSize);
    return () => window.removeEventListener("resize", updateSize);
  }, []);

  const getScaleAndLimits = useCallback(
    (targetZoom: number, imgW: number, imgH: number, vpSize: number) => {
      const baseScale = Math.max(vpSize / imgW, vpSize / imgH);
      const scale = baseScale * targetZoom;
      const renderW = imgW * scale;
      const renderH = imgH * scale;
      const maxX = Math.max(0, (renderW - vpSize) / 2);
      const maxY = Math.max(0, (renderH - vpSize) / 2);
      return { scale, renderW, renderH, maxX, maxY };
    },
    []
  );

  const clampOffsetForZoom = useCallback(
    (
      nextX: number,
      nextY: number,
      targetZoom: number,
      imgW: number,
      imgH: number,
      vpSize: number
    ) => {
      const { maxX, maxY } = getScaleAndLimits(targetZoom, imgW, imgH, vpSize);
      return {
        x: clamp(nextX, -maxX, maxX),
        y: clamp(nextY, -maxY, maxY),
      };
    },
    [getScaleAndLimits]
  );

  const handleImageLoad = (event: React.SyntheticEvent<HTMLImageElement>) => {
    const img = event.currentTarget;
    const w = img.naturalWidth || img.width;
    const h = img.naturalHeight || img.height;
    if (w <= 0 || h <= 0) {
      setImageError("No se pudieron leer las dimensiones de la fotografía.");
      return;
    }

    setImageSize({ w, h });
    setZoom(1);

    // En fotos verticales, sesgar ligeramente hacia arriba para centrar rostro/hombros de inicio
    const { maxY } = getScaleAndLimits(1, w, h, viewportSize);
    const initialY = h > w ? clamp(maxY * 0.35, -maxY, maxY) : 0;
    setOffset({ x: 0, y: initialY });
  };

  // Mantener el desplazamiento dentro de límites si cambia el tamaño de ventana
  useEffect(() => {
    if (!imageSize) return;
    setOffset((prev) =>
      clampOffsetForZoom(
        prev.x,
        prev.y,
        zoom,
        imageSize.w,
        imageSize.h,
        viewportSize
      )
    );
  }, [viewportSize, imageSize, zoom, clampOffsetForZoom]);

  const applyZoom = useCallback(
    (nextZoomRaw: number) => {
      const nextZoom = clamp(Number(nextZoomRaw.toFixed(3)), MIN_ZOOM, MAX_ZOOM);
      if (!imageSize) {
        setZoom(nextZoom);
        return;
      }

      setZoom((prevZoom) => {
        const ratio = prevZoom > 0 ? nextZoom / prevZoom : 1;
        setOffset((prevOffset) =>
          clampOffsetForZoom(
            prevOffset.x * ratio,
            prevOffset.y * ratio,
            nextZoom,
            imageSize.w,
            imageSize.h,
            viewportSize
          )
        );
        return nextZoom;
      });
    },
    [clampOffsetForZoom, imageSize, viewportSize]
  );

  const handleResetEncuadre = () => {
    if (!imageSize) return;
    setZoom(1);
    const { maxY } = getScaleAndLimits(1, imageSize.w, imageSize.h, viewportSize);
    const initialY =
      imageSize.h > imageSize.w ? clamp(maxY * 0.35, -maxY, maxY) : 0;
    setOffset({ x: 0, y: initialY });
  };

  const handlePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!imageSize || procesando) return;

    event.currentTarget.setPointerCapture(event.pointerId);
    pointersRef.current.set(event.pointerId, {
      x: event.clientX,
      y: event.clientY,
    });

    if (pointersRef.current.size === 1) {
      setIsDragging(true);
      dragOriginRef.current = {
        x: event.clientX,
        y: event.clientY,
        offsetX: offset.x,
        offsetY: offset.y,
      };
      pinchOriginRef.current = null;
    } else if (pointersRef.current.size === 2) {
      const pts = Array.from(pointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      pinchOriginRef.current = {
        distance: Math.max(1, dist),
        zoom,
      };
      dragOriginRef.current = null;
    }
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!imageSize || procesando) return;
    if (!pointersRef.current.has(event.pointerId)) return;

    pointersRef.current.set(event.pointerId, {
      x: event.clientX,
      y: event.clientY,
    });

    if (pointersRef.current.size === 2 && pinchOriginRef.current) {
      const pts = Array.from(pointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      const nextZoom =
        pinchOriginRef.current.zoom * (dist / pinchOriginRef.current.distance);
      applyZoom(nextZoom);
      return;
    }

    if (pointersRef.current.size === 1 && dragOriginRef.current) {
      const dx = event.clientX - dragOriginRef.current.x;
      const dy = event.clientY - dragOriginRef.current.y;
      const clamped = clampOffsetForZoom(
        dragOriginRef.current.offsetX + dx,
        dragOriginRef.current.offsetY + dy,
        zoom,
        imageSize.w,
        imageSize.h,
        viewportSize
      );
      setOffset(clamped);
    }
  };

  const handlePointerUpOrCancel = (
    event: React.PointerEvent<HTMLDivElement>
  ) => {
    pointersRef.current.delete(event.pointerId);

    if (pointersRef.current.size === 1) {
      const remaining = Array.from(pointersRef.current.values())[0];
      dragOriginRef.current = {
        x: remaining.x,
        y: remaining.y,
        offsetX: offset.x,
        offsetY: offset.y,
      };
      pinchOriginRef.current = null;
    } else if (pointersRef.current.size === 0) {
      setIsDragging(false);
      dragOriginRef.current = null;
      pinchOriginRef.current = null;
    }
  };

  const handleWheel = (event: React.WheelEvent<HTMLDivElement>) => {
    if (!imageSize || procesando) return;
    event.preventDefault();
    const delta = event.deltaY < 0 ? 0.1 : -0.1;
    applyZoom(zoom + delta);
  };

  const handleConfirmar = () => {
    if (!imageSize || procesando) return;

    const { scale, renderW, renderH } = getScaleAndLimits(
      zoom,
      imageSize.w,
      imageSize.h,
      viewportSize
    );

    const imgLeft = (viewportSize - renderW) / 2 + offset.x;
    const imgTop = (viewportSize - renderH) / 2 + offset.y;

    const sx = (0 - imgLeft) / scale;
    const sy = (0 - imgTop) / scale;
    const size = viewportSize / scale;

    onConfirm({ sx, sy, size });
  };

  const geometry = imageSize
    ? getScaleAndLimits(zoom, imageSize.w, imageSize.h, viewportSize)
    : null;
  const imgLeft = geometry
    ? (viewportSize - geometry.renderW) / 2 + offset.x
    : 0;
  const imgTop = geometry
    ? (viewportSize - geometry.renderH) / 2 + offset.y
    : 0;

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/75 p-3 backdrop-blur-[2px] sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="crop-modal-title"
    >
      <div className="flex max-h-[95vh] w-full max-w-md flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        {/* Encabezado del modal */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-4 py-3.5 sm:px-5">
          <div className="min-w-0">
            <h2
              id="crop-modal-title"
              className="flex items-center gap-2 text-base font-bold text-slate-900"
            >
              <Crop className="h-4 w-4 shrink-0 text-emerald-600" />
              Encuadre de Credencial (1:1)
            </h2>
            <p className="mt-0.5 truncate text-xs text-slate-500">
              {nombreCompleto} · Salida 600×600 px (WebP ≤ 150 KB)
            </p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            disabled={procesando}
            aria-label="Cerrar encuadre"
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 disabled:opacity-50"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Cuerpo interactivo */}
        <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4 sm:px-5">
          <p className="flex items-center justify-center gap-1.5 text-center text-xs text-slate-600">
            <Move className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
            <span>
              Arrastra la foto y ajusta el zoom para centrar rostro y hombros.
            </span>
          </p>

          {/* Recuadro 1:1 interactivo */}
          <div className="mx-auto w-full max-w-[320px]">
            <div
              ref={viewportRef}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUpOrCancel}
              onPointerCancel={handlePointerUpOrCancel}
              onWheel={handleWheel}
              className={`relative aspect-square w-full touch-none overflow-hidden rounded-xl border-2 border-emerald-500/80 bg-slate-900 shadow-inner select-none ${
                isDragging ? "cursor-grabbing" : "cursor-grab"
              }`}
              aria-label="Área de recorte cuadrado 1 a 1"
            >
              {imageUrl && !imageError && (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={imageUrl}
                  alt="Vista previa para encuadre"
                  onLoad={handleImageLoad}
                  onError={() =>
                    setImageError(
                      "No se pudo mostrar la imagen seleccionada. Verifica el archivo."
                    )
                  }
                  draggable={false}
                  style={
                    geometry
                      ? {
                          width: `${geometry.renderW}px`,
                          height: `${geometry.renderH}px`,
                          transform: `translate3d(${imgLeft}px, ${imgTop}px, 0)`,
                        }
                      : { opacity: 0 }
                  }
                  className="pointer-events-none absolute top-0 left-0 max-w-none select-none will-change-transform"
                />
              )}

              {!imageSize && !imageError && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-slate-200">
                  <Loader2 className="h-6 w-6 animate-spin text-emerald-400" />
                  <span className="text-xs">Cargando fotografía...</span>
                </div>
              )}

              {/* Guía visual sutil de centrado de rostro y hombros + tercios */}
              {imageSize && !imageError && (
                <svg
                  viewBox="0 0 100 100"
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 h-full w-full"
                >
                  {/* Cuadrícula sutil de tercios */}
                  <line
                    x1="33.33"
                    y1="0"
                    x2="33.33"
                    y2="100"
                    stroke="white"
                    strokeOpacity="0.22"
                    strokeWidth="0.4"
                  />
                  <line
                    x1="66.66"
                    y1="0"
                    x2="66.66"
                    y2="100"
                    stroke="white"
                    strokeOpacity="0.22"
                    strokeWidth="0.4"
                  />
                  <line
                    x1="0"
                    y1="33.33"
                    x2="100"
                    y2="33.33"
                    stroke="white"
                    strokeOpacity="0.22"
                    strokeWidth="0.4"
                  />
                  <line
                    x1="0"
                    y1="66.66"
                    x2="100"
                    y2="66.66"
                    stroke="white"
                    strokeOpacity="0.22"
                    strokeWidth="0.4"
                  />

                  {/* Silueta guía sutil de cabeza / rostro */}
                  <ellipse
                    cx="50"
                    cy="39"
                    rx="18.5"
                    ry="23.5"
                    fill="none"
                    stroke="white"
                    strokeOpacity="0.72"
                    strokeWidth="0.7"
                    strokeDasharray="2.5 2"
                  />

                  {/* Silueta guía sutil de hombros */}
                  <path
                    d="M 16 96 C 18 76, 32 69, 50 69 C 68 69, 82 76, 84 96"
                    fill="none"
                    stroke="white"
                    strokeOpacity="0.65"
                    strokeWidth="0.7"
                    strokeDasharray="2.5 2"
                  />

                  {/* Esquinas de referencia */}
                  <path
                    d="M 3 11 L 3 3 L 11 3 M 89 3 L 97 3 L 97 11 M 3 89 L 3 97 L 11 97 M 89 97 L 97 97 L 97 89"
                    fill="none"
                    stroke="white"
                    strokeOpacity="0.85"
                    strokeWidth="1"
                  />
                </svg>
              )}

              {procesando && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-slate-950/60 backdrop-blur-[1px]">
                  <Loader2 className="h-7 w-7 animate-spin text-emerald-400" />
                  <span className="text-xs font-medium text-white">
                    Recortando y subiendo...
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Controles de Zoom */}
          <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
            <div className="flex items-center justify-between text-xs font-medium text-slate-700">
              <span>Zoom</span>
              <span className="font-mono text-slate-600">
                {zoom.toFixed(2)}×
              </span>
            </div>

            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="icon"
                onClick={() => applyZoom(zoom - ZOOM_STEP)}
                disabled={!imageSize || procesando || zoom <= MIN_ZOOM}
                aria-label="Alejar zoom"
                className="h-11 w-11 shrink-0 bg-white"
              >
                <ZoomOut className="h-4 w-4" />
              </Button>

              <input
                type="range"
                min={MIN_ZOOM}
                max={MAX_ZOOM}
                step={0.02}
                value={zoom}
                onChange={(e) => applyZoom(Number(e.target.value))}
                disabled={!imageSize || procesando}
                aria-label="Control deslizante de zoom"
                className="h-2 flex-1 cursor-pointer accent-emerald-600 disabled:cursor-not-allowed"
              />

              <Button
                type="button"
                variant="outline"
                size="icon"
                onClick={() => applyZoom(zoom + ZOOM_STEP)}
                disabled={!imageSize || procesando || zoom >= MAX_ZOOM}
                aria-label="Acercar zoom"
                className="h-11 w-11 shrink-0 bg-white"
              >
                <ZoomIn className="h-4 w-4" />
              </Button>
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleResetEncuadre}
                disabled={!imageSize || procesando}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-md px-2 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-200/70 hover:text-slate-900 disabled:opacity-50"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Restablecer encuadre
              </button>
            </div>
          </div>

          {(imageError || error) && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-800"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
              <span>{imageError || error}</span>
            </div>
          )}
        </div>

        {/* Acciones finales */}
        <div className="flex flex-col-reverse gap-2 border-t border-slate-100 bg-slate-50/70 px-4 py-3.5 sm:flex-row sm:justify-end sm:px-5">
          <Button
            type="button"
            variant="outline"
            onClick={onCancel}
            disabled={procesando}
            className="min-h-11 sm:w-auto"
          >
            Cancelar
          </Button>
          <Button
            type="button"
            onClick={handleConfirmar}
            disabled={!imageSize || Boolean(imageError) || procesando}
            className="min-h-11 bg-emerald-600 text-white hover:bg-emerald-700 sm:flex-1"
          >
            {procesando ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Recortando y subiendo...
              </>
            ) : (
              <>
                <Upload className="h-4 w-4" />
                Aplicar recorte y subir
              </>
            )}
          </Button>
        </div>
      </div>
    </div>
  );
}
