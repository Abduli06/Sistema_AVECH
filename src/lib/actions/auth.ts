"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import type { EstadoUsuario, RolSistema } from "@/lib/supabase/auth";

export interface AuthActionState {
  error?: string;
  success?: string;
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

export async function logoutAction(): Promise<void> {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
