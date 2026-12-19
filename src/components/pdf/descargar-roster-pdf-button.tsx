"use client";

import { useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import {
  AlertTriangle,
  ClipboardList,
  FileSpreadsheet,
  Loader2,
  X,
} from "lucide-react";
import { obtenerDatosCedulaPdfAction } from "@/lib/actions/cedula-pdf";
import { generarRosterOficialPdf } from "@/lib/pdf/generar-roster-oficial-pdf";
import { Button } from "@/components/ui/button";

interface DescargarRosterPdfButtonProps {
  equipoId: string;
  equipoNombre: string;
  label?: string;
  disabled?: boolean;
  disabledReason?: string;
  variant?: "default" | "outline" | "secondary";
  size?: "default" | "sm";
  className?: string;
  /** Solo usar dentro del portal /entrenador/* (nunca desde /admin/*). */
  hrefEditarCedula?: string;
}

export function DescargarRosterPdfButton({
  equipoId,
  equipoNombre,
  label = "Descargar Roster Oficial (PDF)",
  disabled = false,
  disabledReason,
  variant = "outline",
  size = "default",
  className = "",
  hrefEditarCedula,
}: DescargarRosterPdfButtonProps) {
  const [isGenerating, setIsGenerating] = useState(false);
  const [motivosBloqueo, setMotivosBloqueo] = useState<string[] | null>(null);

  const handleDescargar = async () => {
    if (isGenerating || disabled) return;
    setIsGenerating(true);

    try {
      const res = await obtenerDatosCedulaPdfAction(equipoId);

      if (!res.ok) {
        if (
          res.bloqueada &&
          res.motivosBloqueo &&
          res.motivosBloqueo.length > 0
        ) {
          setMotivosBloqueo(res.motivosBloqueo);
          toast.warning(
            "Descarga bloqueada: completa los requisitos pendientes de la cédula."
          );
          return;
        }
        toast.error(
          res.error ||
            "No se pudo obtener la información para generar el roster oficial."
        );
        return;
      }

      const archivoNombre = await generarRosterOficialPdf(res.data);
      toast.success(`Roster Oficial descargado (${archivoNombre}).`);
    } catch (err) {
      const msg =
        err instanceof Error && err.message
          ? err.message
          : "Ocurrió un error al generar el archivo PDF del roster oficial.";
      toast.error(msg);
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <>
      <Button
        type="button"
        variant={variant}
        size={size}
        disabled={disabled || isGenerating}
        title={disabled && disabledReason ? disabledReason : label}
        onClick={handleDescargar}
        className={`min-h-11 ${className}`}
      >
        {isGenerating ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" />
            Generando Roster...
          </>
        ) : (
          <>
            <FileSpreadsheet className="h-4 w-4" />
            {label}
          </>
        )}
      </Button>

      {motivosBloqueo && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 p-0 text-left sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-bloqueo-roster-pdf-titulo"
        >
          <div className="w-full rounded-t-2xl bg-white shadow-xl sm:max-w-lg sm:rounded-2xl">
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-4">
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
                  <AlertTriangle className="h-5 w-5" />
                </div>
                <div>
                  <h2
                    id="modal-bloqueo-roster-pdf-titulo"
                    className="text-base font-bold text-slate-900"
                  >
                    Roster PDF no disponible todavía
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-600">
                    Equipo: <strong>{equipoNombre}</strong>
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMotivosBloqueo(null)}
                aria-label="Cerrar aviso"
                className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-4 px-5 py-5">
              <p className="text-sm text-slate-700">
                Para emitir el Roster Oficial (PDF) es obligatorio cumplir los
                siguientes requisitos de elegibilidad en cancha:
              </p>

              <ul className="space-y-2 rounded-xl border border-amber-200 bg-amber-50/70 p-3.5 text-xs text-amber-950">
                {motivosBloqueo.map((motivo, idx) => (
                  <li
                    key={idx}
                    className="flex items-start gap-2 leading-relaxed"
                  >
                    <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-600" />
                    <span>{motivo}</span>
                  </li>
                ))}
              </ul>

              <p className="text-xs text-slate-500">
                Nota: Los puestos de Cuerpo Técnico / Oficiales (ET / AE) son
                opcionales y no impiden la descarga del documento.
              </p>

              <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setMotivosBloqueo(null)}
                  className="min-h-11 w-full sm:w-auto"
                >
                  Entendido
                </Button>
                {hrefEditarCedula && (
                  <Link
                    href={hrefEditarCedula}
                    onClick={() => setMotivosBloqueo(null)}
                    className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-emerald-700 sm:w-auto"
                  >
                    <ClipboardList className="h-4 w-4" />
                    Ir a armar cédula
                  </Link>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
