"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Circle,
  Eye,
  EyeOff,
  Loader2,
  UserPlus,
} from "lucide-react";
import { registerAction, type AuthActionState } from "@/lib/actions/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const initialState: AuthActionState = {};

export function RegistroForm() {
  const [password, setPassword] = useState("");
  const [confirmarPassword, setConfirmarPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const [state, formAction, isPending] = useActionState(
    registerAction,
    initialState
  );

  const requisitos = [
    {
      label: "Mínimo 8 caracteres",
      cumplido: password.length >= 8,
    },
    {
      label: "Al menos una letra mayúscula (A-Z)",
      cumplido: /[A-Z]/.test(password),
    },
    {
      label: "Al menos una letra minúscula (a-z)",
      cumplido: /[a-z]/.test(password),
    },
    {
      label: "Al menos un número (0-9)",
      cumplido: /[0-9]/.test(password),
    },
    {
      label: "Las contraseñas coinciden",
      cumplido:
        confirmarPassword.length > 0 && password === confirmarPassword,
    },
  ];

  if (state.success) {
    return (
      <div className="space-y-4">
        <div
          role="status"
          className="flex items-start gap-3 rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900"
        >
          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
          <div className="space-y-1">
            <p className="font-semibold">Registro completado</p>
            <p>{state.success}</p>
          </div>
        </div>
        <Link
          href="/login"
          className="inline-flex min-h-11 w-full items-center justify-center rounded-lg bg-sky-700 px-4 py-2.5 text-sm font-medium text-white shadow-xs transition-colors hover:bg-sky-800"
        >
          Ir a iniciar sesión
        </Link>
      </div>
    );
  }

  return (
    <form action={formAction} className="space-y-4">
      {state.error && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 p-3.5 text-sm text-red-800"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
          <span>{state.error}</span>
        </div>
      )}

      <div className="space-y-1.5">
        <Label htmlFor="nombre_completo">Nombre completo</Label>
        <Input
          id="nombre_completo"
          name="nombre_completo"
          type="text"
          autoComplete="name"
          placeholder="Ej. Carlos Hernández López"
          required
          disabled={isPending}
        />
      </div>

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
        <Label htmlFor="telefono">Teléfono / WhatsApp</Label>
        <Input
          id="telefono"
          name="telefono"
          type="tel"
          autoComplete="tel"
          inputMode="tel"
          placeholder="Ej. 9611234567"
          required
          disabled={isPending}
        />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="password">Contraseña</Label>
          <div className="relative">
            <Input
              id="password"
              name="password"
              type={showPassword ? "text" : "password"}
              autoComplete="new-password"
              placeholder="Mínimo 8 caracteres"
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              disabled={isPending}
              className="min-h-[44px] pr-12"
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={
                showPassword ? "Ocultar contraseña" : "Mostrar contraseña"
              }
              disabled={isPending}
              className="absolute right-0 top-0 flex h-full min-h-[44px] min-w-[44px] items-center justify-center rounded-r-md text-slate-500 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600"
            >
              {showPassword ? (
                <EyeOff className="h-4 w-4" />
              ) : (
                <Eye className="h-4 w-4" />
              )}
            </button>
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="confirmar_password">Confirmar contraseña</Label>
          <div className="relative">
            <Input
              id="confirmar_password"
              name="confirmar_password"
              type={showConfirm ? "text" : "password"}
              autoComplete="new-password"
              placeholder="Repite tu contraseña"
              minLength={8}
              value={confirmarPassword}
              onChange={(e) => setConfirmarPassword(e.target.value)}
              required
              disabled={isPending}
              className="min-h-[44px] pr-12"
            />
            <button
              type="button"
              onClick={() => setShowConfirm((prev) => !prev)}
              aria-label={
                showConfirm
                  ? "Ocultar confirmación de contraseña"
                  : "Mostrar confirmación de contraseña"
              }
              disabled={isPending}
              className="absolute right-0 top-0 flex h-full min-h-[44px] min-w-[44px] items-center justify-center rounded-r-md text-slate-500 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600"
            >
              {showConfirm ? (
                <EyeOff className="h-4 w-4" />
              ) : (
                <Eye className="h-4 w-4" />
              )}
            </button>
          </div>
        </div>
      </div>

      <div
        aria-live="polite"
        className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600"
      >
        <p className="font-medium text-slate-700">
          Requisitos de contraseña segura:
        </p>
        <ul className="mt-1.5 space-y-1">
          {requisitos.map((req) => (
            <li
              key={req.label}
              className={`flex items-center gap-2 transition-colors ${
                req.cumplido ? "font-medium text-emerald-700" : "text-slate-600"
              }`}
            >
              {req.cumplido ? (
                <Check className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
              ) : (
                <Circle className="h-3.5 w-3.5 shrink-0 text-slate-400" />
              )}
              <span>{req.label}</span>
            </li>
          ))}
        </ul>
      </div>

      <Button
        type="submit"
        className="min-h-[44px] w-full"
        disabled={isPending}
      >
        {isPending ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" />
            Creando cuenta...
          </>
        ) : (
          <>
            <UserPlus className="h-4 w-4" />
            Crear cuenta de entrenador
          </>
        )}
      </Button>

      <div className="pt-2 text-center text-sm text-slate-600">
        ¿Ya tienes una cuenta?{" "}
        <Link
          href="/login"
          className="font-semibold text-sky-700 hover:text-sky-800 hover:underline"
        >
          Inicia sesión aquí
        </Link>
      </div>
    </form>
  );
}
