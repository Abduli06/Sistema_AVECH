"use client";

import { useActionState, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  LockKeyhole,
} from "lucide-react";
import { toast } from "sonner";
import {
  updatePasswordAction,
  type AuthActionState,
} from "@/lib/actions/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const initialState: AuthActionState = {};

export function ActualizarForm() {
  const router = useRouter();
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const [state, formAction, isPending] = useActionState(
    updatePasswordAction,
    initialState
  );

  useEffect(() => {
    if (state.success && state.redirectTo) {
      toast.success(state.success);
      router.replace(state.redirectTo);
      return;
    }

    if (state.error && state.redirectTo) {
      toast.error(state.error);
      router.replace(state.redirectTo);
    }
  }, [state, router]);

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

      {state.success && (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-lg border border-emerald-200 bg-emerald-50 p-3.5 text-sm text-emerald-900"
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
          <span>{state.success} Redirigiendo a tu panel...</span>
        </div>
      )}

      <div className="space-y-1.5">
        <Label htmlFor="password">Nueva contraseña</Label>
        <div className="relative">
          <Input
            id="password"
            name="password"
            type={showPassword ? "text" : "password"}
            autoComplete="new-password"
            placeholder="Mínimo 8 caracteres"
            minLength={8}
            required
            disabled={isPending || Boolean(state.success)}
            className="min-h-[44px] pr-12"
          />
          <button
            type="button"
            onClick={() => setShowPassword((prev) => !prev)}
            aria-label={
              showPassword ? "Ocultar contraseña" : "Mostrar contraseña"
            }
            disabled={isPending || Boolean(state.success)}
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
        <Label htmlFor="confirmar_password">Confirmar nueva contraseña</Label>
        <div className="relative">
          <Input
            id="confirmar_password"
            name="confirmar_password"
            type={showConfirm ? "text" : "password"}
            autoComplete="new-password"
            placeholder="Repite tu nueva contraseña"
            minLength={8}
            required
            disabled={isPending || Boolean(state.success)}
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
            disabled={isPending || Boolean(state.success)}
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

      <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600">
        <p className="font-medium text-slate-700">
          Requisitos de la nueva contraseña:
        </p>
        <ul className="mt-1 list-disc space-y-0.5 pl-4">
          <li>Mínimo 8 caracteres</li>
          <li>Al menos una letra mayúscula y una minúscula</li>
          <li>Al menos un número</li>
        </ul>
      </div>

      <Button
        type="submit"
        className="min-h-[44px] w-full"
        disabled={isPending || Boolean(state.success)}
      >
        {isPending ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" />
            Actualizando contraseña...
          </>
        ) : (
          <>
            <LockKeyhole className="h-4 w-4" />
            Guardar nueva contraseña
          </>
        )}
      </Button>
    </form>
  );
}
