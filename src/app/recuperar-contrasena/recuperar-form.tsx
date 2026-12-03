"use client";

import { useActionState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Loader2,
  Mail,
} from "lucide-react";
import {
  requestPasswordResetAction,
  type AuthActionState,
} from "@/lib/actions/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const initialState: AuthActionState = {};

export function RecuperarForm({ initialError }: { initialError?: string }) {
  const [state, formAction, isPending] = useActionState(
    requestPasswordResetAction,
    initialState
  );

  const errorMessage = state.error ?? (!state.success ? initialError : undefined);

  return (
    <form action={formAction} className="space-y-4">
      {errorMessage && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 p-3.5 text-sm text-red-800"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
          <span>{errorMessage}</span>
        </div>
      )}

      {state.success && (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-lg border border-emerald-200 bg-emerald-50 p-3.5 text-sm text-emerald-900"
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
          <span>{state.success}</span>
        </div>
      )}

      <div className="space-y-1.5">
        <Label htmlFor="correo">Correo electrónico registrado</Label>
        <Input
          id="correo"
          name="correo"
          type="email"
          autoComplete="email"
          inputMode="email"
          placeholder="entrenador@ejemplo.com"
          required
          disabled={isPending}
          className="min-h-[44px]"
        />
      </div>

      <Button
        type="submit"
        className="min-h-[44px] w-full"
        disabled={isPending}
      >
        {isPending ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" />
            Enviando instrucciones...
          </>
        ) : (
          <>
            <Mail className="h-4 w-4" />
            Enviar enlace de recuperación
          </>
        )}
      </Button>

      <div className="pt-1 text-center">
        <Link
          href="/login"
          className="inline-flex min-h-[44px] items-center justify-center gap-1.5 px-2 text-sm font-medium text-sky-700 hover:text-sky-800 hover:underline"
        >
          <ArrowLeft className="h-4 w-4" />
          Volver a iniciar sesión
        </Link>
      </div>
    </form>
  );
}
