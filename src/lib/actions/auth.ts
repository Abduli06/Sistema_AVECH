"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import type { EstadoUsuario, RolSistema } from "@/lib/supabase/auth";

export interface AuthActionState {
  error?: string;
  success?: string;
  redirectTo?: string;
}

const MENSAJE_RECUPERACION_NEUTRO =
  "Si el correo está registrado en A.V.E.CH., recibirás un enlace de recuperación en unos minutos.";

const requestPasswordResetSchema = z.object({
  correo: z
    .string()
    .trim()
    .toLowerCase()
    .email("Ingresa un correo electrónico válido."),
});

const updatePasswordSchema = z
  .object({
    password: z
      .string()
      .min(8, "La contraseña debe tener al menos 8 caracteres.")
      .max(128, "La contraseña es demasiado larga.")
      .regex(
        /[A-Z]/,
        "La contraseña debe incluir al menos una letra mayúscula."
      )
      .regex(
        /[a-z]/,
        "La contraseña debe incluir al menos una letra minúscula."
      )
      .regex(/[0-9]/, "La contraseña debe incluir al menos un número."),
    confirmar_password: z.string(),
  })
  .refine((data) => data.password === data.confirmar_password, {
    message: "Las contraseñas no coinciden.",
    path: ["confirmar_password"],
  });

/**
 * Construye el origen confiable de la aplicación a partir de variables de entorno
 * controladas por el servidor (nunca desde headers HTTP manipulables sin validar).
 */
function obtenerOrigenConfiable(): string {
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (siteUrl) {
    try {
      const parsed = new URL(siteUrl);
      if (parsed.protocol === "http:" || parsed.protocol === "https:") {
        return parsed.origin;
      }
    } catch {
      // Continúa al respaldo seguro si NEXT_PUBLIC_SITE_URL es inválida
    }
  }

  const vercelUrl = process.env.VERCEL_URL?.trim();
  if (vercelUrl) {
    try {
      const normalized = vercelUrl.startsWith("http")
        ? vercelUrl
        : `https://${vercelUrl}`;
      const parsed = new URL(normalized);
      if (parsed.protocol === "http:" || parsed.protocol === "https:") {
        return parsed.origin;
      }
    } catch {
      // Continúa al respaldo local
    }
  }

  return "http://localhost:3000";
}

const loginSchema = z.object({
  correo: z
    .string()
    .trim()
    .toLowerCase()
    .email("Ingresa un correo electrónico válido."),
  password: z
    .string()
    .min(6, "La contraseña debe tener al menos 6 caracteres."),
});

const registerSchema = z
  .object({
    nombre_completo: z
      .string()
      .trim()
      .min(3, "Ingresa tu nombre completo (mínimo 3 caracteres).")
      .max(120, "El nombre completo es demasiado largo."),
    correo: z
      .string()
      .trim()
      .toLowerCase()
      .email("Ingresa un correo electrónico válido."),
    telefono: z
      .string()
      .trim()
      .min(10, "Ingresa un teléfono válido de al menos 10 dígitos.")
      .max(20, "El teléfono es demasiado largo.")
      .regex(/^[0-9+\-\s()]+$/, "El teléfono contiene caracteres no válidos."),
    password: z
      .string()
      .min(6, "La contraseña debe tener al menos 6 caracteres."),
    confirmar_password: z.string(),
  })
  .refine((data) => data.password === data.confirmar_password, {
    message: "Las contraseñas no coinciden.",
    path: ["confirmar_password"],
  });

function traducirErrorAuth(mensaje: string): string {
  const lower = mensaje.toLowerCase();
  if (lower.includes("invalid login credentials")) {
    return "Correo electrónico o contraseña incorrectos.";
  }
  if (lower.includes("email not confirmed")) {
    return "Tu correo aún no ha sido confirmado. Revisa tu bandeja de entrada o spam.";
  }
  if (
    lower.includes("user already registered") ||
    lower.includes("already been registered")
  ) {
    return "Ya existe una cuenta registrada con este correo electrónico.";
  }
  if (lower.includes("rate limit") || lower.includes("too many requests")) {
    return "Demasiados intentos. Espera unos minutos e inténtalo de nuevo.";
  }
  return "No se pudo completar la operación. Verifica tus datos e inténtalo nuevamente.";
}

export async function loginAction(
  _prevState: AuthActionState,
  formData: FormData
): Promise<AuthActionState> {
  const parsed = loginSchema.safeParse({
    correo: formData.get("correo"),
    password: formData.get("password"),
  });

  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? "Datos de acceso inválidos.",
    };
  }

  const supabase = await createClient();

  const { data: authData, error: authError } =
    await supabase.auth.signInWithPassword({
      email: parsed.data.correo,
      password: parsed.data.password,
    });

  if (authError || !authData.user) {
    return {
      error: authError
        ? traducirErrorAuth(authError.message)
        : "No se pudo iniciar sesión.",
    };
  }

  const { data: perfil, error: perfilError } = await supabase
    .from("perfiles_usuario")
    .select("rol, estado")
    .eq("id", authData.user.id)
    .single<{ rol: RolSistema; estado: EstadoUsuario }>();

  if (perfilError || !perfil) {
    await supabase.auth.signOut();
    return {
      error:
        "No se encontró tu perfil de usuario en el sistema. Contacta al Administrador de A.V.E.CH.",
    };
  }

  if (perfil.estado === "SUSPENDIDO") {
    await supabase.auth.signOut();
    return {
      error:
        "Tu cuenta se encuentra suspendida. Comunícate con la directiva de A.V.E.CH.",
    };
  }

  if (perfil.rol === "ADMIN") {
    redirect("/admin");
  }

  redirect("/entrenador");
}

export async function registerAction(
  _prevState: AuthActionState,
  formData: FormData
): Promise<AuthActionState> {
  const parsed = registerSchema.safeParse({
    nombre_completo: formData.get("nombre_completo"),
    correo: formData.get("correo"),
    telefono: formData.get("telefono"),
    password: formData.get("password"),
    confirmar_password: formData.get("confirmar_password"),
  });

  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? "Verifica los campos del formulario.",
    };
  }

  const supabase = await createClient();

  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.correo,
    password: parsed.data.password,
    options: {
      data: {
        nombre_completo: parsed.data.nombre_completo,
        telefono: parsed.data.telefono,
      },
    },
  });

  if (error) {
    return {
      error: traducirErrorAuth(error.message),
    };
  }

  // Si Supabase otorgó sesión inmediata (sin confirmación de correo obligatoria)
  if (data.session) {
    redirect("/entrenador");
  }

  return {
    success:
      "Cuenta creada correctamente. Revisa tu correo electrónico para confirmar tu acceso y después inicia sesión.",
  };
}

export async function requestPasswordResetAction(
  _prevState: AuthActionState,
  formData: FormData
): Promise<AuthActionState> {
  const parsed = requestPasswordResetSchema.safeParse({
    correo: formData.get("correo"),
  });

  if (!parsed.success) {
    return {
      error:
        parsed.error.issues[0]?.message ??
        "Ingresa un correo electrónico válido.",
    };
  }

  const redirectTo = `${obtenerOrigenConfiable()}/auth/callback?next=/actualizar-contrasena`;

  try {
    const supabase = await createClient();
    // Ignoramos silenciosamente errores (incluyendo rate limit o usuario inexistente)
    // para garantizar anti-enumeración de cuentas.
    await supabase.auth.resetPasswordForEmail(parsed.data.correo, {
      redirectTo,
    });
  } catch {
    // Silencioso intencionalmente para no filtrar información de cuentas ni proveedor
  }

  return {
    success: MENSAJE_RECUPERACION_NEUTRO,
  };
}

export async function updatePasswordAction(
  _prevState: AuthActionState,
  formData: FormData
): Promise<AuthActionState> {
  const parsed = updatePasswordSchema.safeParse({
    password: formData.get("password"),
    confirmar_password: formData.get("confirmar_password"),
  });

  if (!parsed.success) {
    return {
      error:
        parsed.error.issues[0]?.message ??
        "Verifica que la nueva contraseña cumpla con los requisitos.",
    };
  }

  const supabase = await createClient();

  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return {
      error:
        "Tu sesión de recuperación expiró o no es válida. Solicita un nuevo enlace.",
      redirectTo: "/recuperar-contrasena?error=enlace_invalido",
    };
  }

  const { data: perfil, error: perfilError } = await supabase
    .from("perfiles_usuario")
    .select("rol, estado")
    .eq("id", user.id)
    .single<{ rol: RolSistema; estado: EstadoUsuario }>();

  if (perfilError || !perfil || perfil.estado === "SUSPENDIDO") {
    await supabase.auth.signOut();
    return {
      error:
        "Tu cuenta se encuentra suspendida o sin permisos activos. Comunícate con la directiva de A.V.E.CH.",
      redirectTo: "/login?error=cuenta_suspendida",
    };
  }

  const { error: updateError } = await supabase.auth.updateUser({
    password: parsed.data.password,
  });

  if (updateError) {
    const lower = updateError.message.toLowerCase();
    if (lower.includes("same password") || lower.includes("different from")) {
      return {
        error: "La nueva contraseña debe ser diferente a la contraseña actual.",
      };
    }
    return {
      error: traducirErrorAuth(updateError.message),
    };
  }

  return {
    success: "Contraseña actualizada correctamente.",
    redirectTo: perfil.rol === "ADMIN" ? "/admin" : "/entrenador",
  };
}

export async function logoutAction(): Promise<void> {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
