"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import {
  getCurrentUserProfile,
  type PerfilUsuario,
} from "@/lib/supabase/auth";

export interface ActionResult<T = undefined> {
  ok: boolean;
  data?: T;
  error?: string;
}

const cambiarRolSchema = z.object({
  usuario_id: z.string().uuid("Identificador de usuario inválido."),
  rol: z.enum(["ADMIN", "ENTRENADOR"], {
    message: "El rol seleccionado no es válido.",
  }),
});

const cambiarEstadoSchema = z.object({
  usuario_id: z.string().uuid("Identificador de usuario inválido."),
  estado: z.enum(["ACTIVO", "SUSPENDIDO"], {
    message: "El estado seleccionado no es válido.",
  }),
});

async function validarAdminConId(): Promise<
  { ok: true; adminId: string } | { ok: false; error: string }
> {
  const { user, perfil } = await getCurrentUserProfile();
  if (!user || !perfil || perfil.estado !== "ACTIVO" || perfil.rol !== "ADMIN") {
    return {
      ok: false,
      error:
        "Acceso denegado. Solo un Administrador activo puede gestionar usuarios y roles.",
    };
  }
  return { ok: true, adminId: user.id };
}

function traducirErrorUsuario(error: {
  code?: string;
  message?: string;
}): string {
  if (error.code === "42501") {
    return "Permiso denegado por las políticas de seguridad (RLS) de Supabase.";
  }
  if (error.code === "PGRST116") {
    return "No se encontró el perfil de usuario solicitado.";
  }
  return (
    error.message ||
    "No se pudo actualizar el usuario en la base de datos."
  );
}

export async function cambiarRolUsuarioAction(
  input: z.input<typeof cambiarRolSchema>
): Promise<ActionResult<PerfilUsuario>> {
  const auth = await validarAdminConId();
  if (!auth.ok) return { ok: false, error: auth.error };

  const parsed = cambiarRolSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Solicitud inválida.",
    };
  }

  if (parsed.data.usuario_id === auth.adminId && parsed.data.rol !== "ADMIN") {
    return {
      ok: false,
      error:
        "Por seguridad, no puedes quitarte tu propio rol de Administrador.",
    };
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("perfiles_usuario")
    .update({
      rol: parsed.data.rol,
      updated_at: new Date().toISOString(),
    })
    .eq("id", parsed.data.usuario_id)
    .select(
      "id, nombre_completo, correo, telefono, rol, estado, created_at, updated_at"
    )
    .single<PerfilUsuario>();

  if (error || !data) {
    return { ok: false, error: traducirErrorUsuario(error ?? {}) };
  }

  revalidatePath("/admin/usuarios");
  return { ok: true, data };
}

export async function cambiarEstadoUsuarioAction(
  input: z.input<typeof cambiarEstadoSchema>
): Promise<ActionResult<PerfilUsuario>> {
  const auth = await validarAdminConId();
  if (!auth.ok) return { ok: false, error: auth.error };

  const parsed = cambiarEstadoSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Solicitud inválida.",
    };
  }

  if (
    parsed.data.usuario_id === auth.adminId &&
    parsed.data.estado !== "ACTIVO"
  ) {
    return {
      ok: false,
      error:
        "Por seguridad, no puedes suspender o desactivar tu propia cuenta.",
    };
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("perfiles_usuario")
    .update({
      estado: parsed.data.estado,
      updated_at: new Date().toISOString(),
    })
    .eq("id", parsed.data.usuario_id)
    .select(
      "id, nombre_completo, correo, telefono, rol, estado, created_at, updated_at"
    )
    .single<PerfilUsuario>();

  if (error || !data) {
    return { ok: false, error: traducirErrorUsuario(error ?? {}) };
  }

  revalidatePath("/admin/usuarios");
  return { ok: true, data };
}
