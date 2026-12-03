"use client";

import { useActionState } from "react";
import Link from "next/link";
import { AlertCircle, Loader2, LogIn } from "lucide-react";
import { loginAction, type AuthActionState } from "@/lib/actions/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const initialState: AuthActionState = {};

export function LoginForm({ initialError }: { initialError?: string }) {
  const [state, formAction, isPending] = useActionState(
    loginAction,
    initialState
  );

  const errorMessage = state.error ?? initialError;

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

      <div className="space-y-1.5">
        <Label htmlFor="correo">Correo electrónico</Label>
        <Input
          id="correo"
          name="correo"
          type="email"
          autoComplete="email"
          inputMode="email"
          placeholder="entrenador@ejemplo.com"
          required
          disabled={isPending}
        />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="password">Contraseña</Label>
        <Input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          placeholder="Ingresa tu contraseña"
          required
          disabled={isPending}
        />
        <div className="flex justify-end">
          <Link
            href="/recuperar-contrasena"
            className="inline-flex min-h-[44px] items-center px-1 text-sm font-medium text-sky-700 hover:text-sky-800 hover:underline"
          >
            ¿Olvidaste tu contraseña?
          </Link>
        </div>
      </div>

      <Button type="submit" className="w-full" disabled={isPending}>
        {isPending ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" />
            Verificando acceso...
          </>
        ) : (
          <>
            <LogIn className="h-4 w-4" />
            Iniciar sesión
          </>
        )}
      </Button>

      <div className="pt-2 text-center text-sm text-slate-600">
        ¿Eres entrenador o delegado y aún no tienes cuenta?{" "}
        <Link
          href="/registro"
          className="font-semibold text-sky-700 hover:text-sky-800 hover:underline"
        >
          Regístrate aquí
        </Link>
      </div>
    </form>
  );
}
