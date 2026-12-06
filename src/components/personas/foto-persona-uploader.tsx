"use client";

import { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  Camera,
  Check,
  ImagePlus,
  Loader2,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import {
  compressAthletePhoto,
  formatFileSize,
  validatePhotoInputFile,
  type PhotoCropArea,
} from "@/lib/images/compress-photo";
import {
  eliminarFotoPersonaAction,
  subirFotoPersonaAction,
} from "@/lib/actions/personas";
import { FotoCropModal } from "@/components/personas/foto-crop-modal";
import { Button } from "@/components/ui/button";

export interface FotoActualizadaPayload {
  foto_path: string | null;
  foto_url: string | null;
}

interface FotoPersonaUploaderProps {
  personaId: string;
  curp: string;
  nombreCompleto: string;
  fotoUrlActual: string | null;
  variant?: "card" | "compact";
  onFotoActualizada: (payload: FotoActualizadaPayload) => void;
}

function appendVersionParam(url: string | null, version: number): string | null {
  if (!url) return null;
  const separator = url.includes("?") ? "&" : "?";
  return `${url}${separator}v=${version}`;
}

export function FotoPersonaUploader({
  personaId,
  curp,
  nombreCompleto,
  fotoUrlActual,
  variant = "card",
  onFotoActualizada,
}: FotoPersonaUploaderProps) {
  const inputGaleriaRef = useRef<HTMLInputElement | null>(null);
  const inputCamaraRef = useRef<HTMLInputElement | null>(null);

  const [archivoParaRecortar, setArchivoParaRecortar] = useState<File | null>(
    null
  );
  const [procesandoSubida, setProcesandoSubida] = useState(false);
  const [eliminando, setEliminando] = useState(false);
  const [confirmandoEliminar, setConfirmandoEliminar] = useState(false);
  const [fotoConError, setFotoConError] = useState(false);
  const [errorLocal, setErrorLocal] = useState<string | null>(null);
  const [errorModal, setErrorModal] = useState<string | null>(null);

  // Reiniciar estados internos si cambia la persona activa
  useEffect(() => {
    setFotoConError(false);
    setErrorLocal(null);
    setErrorModal(null);
    setConfirmandoEliminar(false);
    setArchivoParaRecortar(null);
  }, [personaId]);

  // Si llega una nueva fotoUrlActual desde el padre, limpiar error previo de imagen
  useEffect(() => {
    setFotoConError(false);
  }, [fotoUrlActual]);

  const ocupado = procesandoSubida || eliminando;

  const limpiarInputs = () => {
    if (inputGaleriaRef.current) inputGaleriaRef.current.value = "";
    if (inputCamaraRef.current) inputCamaraRef.current.value = "";
  };

  const handleArchivoSeleccionado = (
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = event.target.files?.[0];
    limpiarInputs();
    if (!file) return;

    setErrorLocal(null);
    setErrorModal(null);
    setConfirmandoEliminar(false);

    try {
      validatePhotoInputFile(file);
      setArchivoParaRecortar(file);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : "No se pudo validar la fotografía seleccionada.";
      setErrorLocal(msg);
      toast.error(msg);
    }
  };

  const handleCancelarRecorte = () => {
    if (procesandoSubida) return;
    setArchivoParaRecortar(null);
    setErrorModal(null);
  };

  const handleAplicarRecorteYSubir = async (cropArea: PhotoCropArea) => {
    if (!archivoParaRecortar || procesandoSubida) return;

    setProcesandoSubida(true);
    setErrorModal(null);
    setErrorLocal(null);

    try {
      const compressed = await compressAthletePhoto(
        archivoParaRecortar,
        curp,
        cropArea
      );

      const formData = new FormData();
      formData.append("persona_id", personaId);
      formData.append("file", compressed.file);

      const res = await subirFotoPersonaAction(formData);
      if (!res.ok || !res.data) {
        const msg = res.error ?? "No se pudo subir la fotografía oficial.";
        setErrorModal(msg);
        toast.error(msg);
        return;
      }

      const urlConVersion = appendVersionParam(res.data.foto_url, Date.now());
      onFotoActualizada({
        foto_path: res.data.foto_path,
        foto_url: urlConVersion,
      });

      setArchivoParaRecortar(null);
      setFotoConError(false);

      toast.success(
        `Fotografía guardada (${formatFileSize(compressed.compressedSizeBytes)} · ${compressed.width}×${compressed.height} · ${compressed.extension.toUpperCase()}).`
      );
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : "Error de conexión al procesar o subir la fotografía. Intenta nuevamente.";
      setErrorModal(msg);
      toast.error(msg);
    } finally {
      setProcesandoSubida(false);
    }
  };

  const handleEliminarFoto = async () => {
    if (ocupado) return;

    setEliminando(true);
    setErrorLocal(null);

    try {
      const res = await eliminarFotoPersonaAction(personaId);
      if (!res.ok) {
        const msg = res.error ?? "No se pudo eliminar la fotografía.";
        setErrorLocal(msg);
        toast.error(msg);
        return;
      }

      onFotoActualizada({ foto_path: null, foto_url: null });
      setConfirmandoEliminar(false);
      setFotoConError(false);
      toast.success("Fotografía eliminada correctamente.");
    } catch {
      const msg = "Error de conexión al eliminar la fotografía.";
      setErrorLocal(msg);
      toast.error(msg);
    } finally {
      setEliminando(false);
    }
  };

  const imagenVisible =
    fotoUrlActual && !fotoConError ? fotoUrlActual : null;

  const isCompact = variant === "compact";

  return (
    <div className="space-y-3">
      {/* Inputs ocultos: galería estándar y captura directa móvil */}
      <input
        ref={inputGaleriaRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={handleArchivoSeleccionado}
        disabled={ocupado}
        className="sr-only"
        aria-label="Seleccionar fotografía desde galería o archivo"
      />
      <input
        ref={inputCamaraRef}
        type="file"
        accept="image/*"
        capture="user"
        onChange={handleArchivoSeleccionado}
        disabled={ocupado}
        className="sr-only"
        aria-label="Tomar fotografía con la cámara"
      />

      <div
        className={
          isCompact
            ? "flex flex-col gap-3 sm:flex-row sm:items-start"
            : "space-y-3"
        }
      >
        {/* Marco de vista previa */}
        <div
          className={
            isCompact
              ? "relative mx-auto flex h-28 w-28 shrink-0 flex-col items-center justify-center overflow-hidden rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 sm:mx-0"
              : "relative mx-auto flex aspect-square w-full max-w-[260px] flex-col items-center justify-center overflow-hidden rounded-xl border-2 border-dashed border-slate-200 bg-slate-50 xl:max-w-none"
          }
        >
          {imagenVisible ? (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img
              src={imagenVisible}
              alt={`Fotografía oficial de ${nombreCompleto}`}
              onError={() => setFotoConError(true)}
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="flex flex-col items-center justify-center px-3 text-center">
              <div
                className={
                  isCompact
                    ? "flex h-10 w-10 items-center justify-center rounded-full bg-slate-200/80 text-slate-500"
                    : "flex h-14 w-14 items-center justify-center rounded-full bg-slate-200/80 text-slate-500"
                }
              >
                <Camera className={isCompact ? "h-5 w-5" : "h-7 w-7"} />
              </div>
              <p
                className={
                  isCompact
                    ? "mt-1.5 text-[11px] font-semibold text-slate-600"
                    : "mt-3 text-sm font-semibold text-slate-700"
                }
              >
                Sin fotografía
              </p>
              {!isCompact && (
                <p className="mt-1 text-xs text-slate-500">
                  Toma una foto o selecciona una imagen desde tu dispositivo.
                </p>
              )}
            </div>
          )}
        </div>

        {/* Controles */}
        <div className="flex-1 space-y-3">
          {errorLocal && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-2.5 text-xs text-red-800"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
              <span>{errorLocal}</span>
            </div>
          )}

          {/* Botones de selección: Galería y Cámara */}
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => inputGaleriaRef.current?.click()}
              disabled={ocupado}
              className="min-h-11 w-full border-emerald-300 text-emerald-800 hover:bg-emerald-50"
            >
              <ImagePlus className="h-4 w-4" />
              {fotoUrlActual ? "Cambiar foto" : "Elegir foto"}
            </Button>

            <Button
              type="button"
              variant="outline"
              onClick={() => inputCamaraRef.current?.click()}
              disabled={ocupado}
              className="min-h-11 w-full"
            >
              <Camera className="h-4 w-4" />
              Tomar foto
            </Button>
          </div>

          {/* Eliminación con confirmación en línea */}
          {fotoUrlActual && !confirmandoEliminar && (
            <Button
              type="button"
              variant="ghost"
              onClick={() => setConfirmandoEliminar(true)}
              disabled={ocupado}
              className="min-h-11 w-full text-red-600 hover:bg-red-50 hover:text-red-700"
            >
              <Trash2 className="h-4 w-4" />
              Eliminar fotografía
            </Button>
          )}

          {fotoUrlActual && confirmandoEliminar && (
            <div className="space-y-2 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-900">
              <p className="font-medium">
                ¿Eliminar la fotografía oficial de este registro?
              </p>
              <div className="flex flex-col gap-2 sm:flex-row">
                <Button
                  type="button"
                  variant="destructive"
                  onClick={handleEliminarFoto}
                  disabled={ocupado}
                  className="min-h-11 flex-1"
                >
                  {eliminando ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Eliminando...
                    </>
                  ) : (
                    <>
                      <Check className="h-4 w-4" />
                      Sí, eliminar
                    </>
                  )}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setConfirmandoEliminar(false)}
                  disabled={ocupado}
                  className="min-h-11 sm:w-auto"
                >
                  Cancelar
                </Button>
              </div>
            </div>
          )}

          <p className="text-[11px] leading-relaxed text-slate-500">
            Formatos JPG, PNG o WebP. Podrás encuadrar el rostro en 1:1
            (600×600 px) y se comprimirá automáticamente a &le; 150 KB en tu
            dispositivo antes de subirla.
          </p>
        </div>
      </div>

      {/* Modal interactivo de Encuadre de Credencial (1:1) */}
      {archivoParaRecortar && (
        <FotoCropModal
          file={archivoParaRecortar}
          nombreCompleto={nombreCompleto}
          procesando={procesandoSubida}
          error={errorModal}
          onCancel={handleCancelarRecorte}
          onConfirm={handleAplicarRecorteYSubir}
        />
      )}
    </div>
  );
}
