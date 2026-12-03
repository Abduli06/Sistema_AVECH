"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUserProfile } from "@/lib/supabase/auth";

export interface PersonaPendienteSiredRow {
  id: string;
  curp: string;
  nombres: string;
  apellido_paterno: string;
  apellido_materno: string | null;
  fecha_nacimiento: string;
  liga_origen_id: string | null;
  liga_origen_texto: string | null;
  lugar_residencia: string | null;
  liga_nombre: string | null;
}

export interface ActionResult<T = undefined> {
  ok: boolean;
  data?: T;
  error?: string;
}

const asignarFolioSiredSchema = z.object({
  persona_id: z.string().uuid("Identificador de persona inválido."),
  folio_sired: z
    .string()
    .trim()
    .min(4, "El folio SIRED debe tener al menos 4 caracteres.")
    .max(30, "El folio SIRED no puede exceder 30 caracteres.")
    .regex(
      /^[A-Za-z0-9-]+$/,
      "El folio SIRED solo puede contener letras, números y guiones (sin espacios)."
    )
    .transform((val) => val.toUpperCase()),
});

async function validarAdmin(): Promise<
  { ok: true } | { ok: false; error: string }
> {
  const { user, perfil } = await getCurrentUserProfile();
  if (!user || !perfil || perfil.estado !== "ACTIVO" || perfil.rol !== "ADMIN") {
    return {
      ok: false,
      error:
        "Acceso denegado. Solo un Administrador activo puede asignar folios SIRED.",
    };
  }
  return { ok: true };
}

function traducirErrorSired(error: {
  code?: string;
  message?: string;
  details?: string;
}): string {
  const code = error.code ?? "";
  const msg = `${error.message ?? ""} ${error.details ?? ""}`.toLowerCase();

  if (code === "23505" && msg.includes("folio_sired")) {
    return "Ese folio SIRED ya está asignado a otra persona en el padrón.";
  }
  if (code === "23505") {
    return "Conflicto de dato único al guardar el folio SIRED.";
  }
  if (code === "42501") {
    return "Permiso denegado por las políticas de seguridad (RLS) de Supabase.";
  }

  return error.message || "No se pudo guardar el folio SIRED en la base de datos.";
}

export async function asignarFolioSiredAction(
  input: z.input<typeof asignarFolioSiredSchema>
): Promise<ActionResult<{ id: string; folio_sired: string }>> {
  const auth = await validarAdmin();
  if (!auth.ok) return { ok: false, error: auth.error };

  const parsed = asignarFolioSiredSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error:
        parsed.error.issues[0]?.message ??
        "El formato del folio SIRED no es válido.",
    };
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("personas")
    .update({ folio_sired: parsed.data.folio_sired })
    .eq("id", parsed.data.persona_id)
    .select("id, folio_sired")
    .single<{ id: string; folio_sired: string }>();

  if (error || !data) {
    return { ok: false, error: traducirErrorSired(error ?? {}) };
  }

  revalidatePath("/admin/sired-pendientes");
  revalidatePath("/admin");

  return { ok: true, data };
}
