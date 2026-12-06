import Link from "next/link";
import { ArrowLeft, SearchX } from "lucide-react";

export default function EntrenadorNotFound() {
  return (
    <div className="mx-auto flex min-h-[60vh] max-w-lg flex-col items-center justify-center px-4 text-center">
      <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-500">
        <SearchX className="h-7 w-7" />
      </div>
      <h1 className="mt-4 text-2xl font-bold tracking-tight text-slate-900">
        Sección no encontrada
      </h1>
      <p className="mt-2 text-sm leading-relaxed text-slate-600">
        La ruta que intentaste abrir no está disponible dentro del Portal
        Entrenador. Regresa al inicio para consultar tus equipos y torneos.
      </p>
      <Link
        href="/entrenador"
        className="mt-6 inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-emerald-700"
      >
        <ArrowLeft className="h-4 w-4" />
        Volver al inicio
      </Link>
    </div>
  );
}
