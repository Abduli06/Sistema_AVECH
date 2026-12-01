"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUserProfile } from "@/lib/supabase/auth";

export interface LigaRow {
  id: string;
  nombre: string;
  municipio: string | null;
  presidente_nombre: string | null;
  activa: boolean;
  created_at: string;
}

export interface ClubRow {
  id: string;
  nombre: string;
  liga_id: string | null;
  ciudad: string | null;
  activo: boolean;
  created_at: string;
}

export interface ActionResult<T = undefined> {
  ok: boolean;
  data?: T;
  error?: string;
}

const optionalTextSchema = z
  .string()
  .trim()
  .max(120, "Máximo 120 caracteres.")
  .optional()
  .nullable()
  .transform((val) => (val && val.length > 0 ? val : null));

const ligaPayloadSchema = z.object({
  nombre: z
    .string()
    .trim()
    .min(2, "El nombre de la liga debe tener al menos 2 caracteres.")
    .max(120, "El nombre de la liga no puede exceder 120 caracteres."),
  municipio: optionalTextSchema,
  presidente_nombre: optionalTextSchema,
});

const actualizarLigaSchema = ligaPayloadSchema.extend({
  id: z.string().uuid("Identificador de liga inválido."),
});

const toggleLigaSchema = z.object({
  id: z.string().uuid("Identificador de liga inválido."),
  activa: z.boolean(),
});

const clubPayloadSchema = z.object({
  nombre: z
    .string()
    .trim()
    .min(2, "El nombre del club debe tener al menos 2 caracteres.")
    .max(120, "El nombre del club no puede exceder 120 caracteres."),
  liga_id: z
    .string()
    .trim()
    .optional()
    .nullable()
    .transform((val) => (val && val.length > 0 ? val : null))
    .refine(
      (val) => val === null || z.string().uuid().safeParse(val).success,
      "La liga seleccionada no es válida."
    ),
  ciudad: optionalTextSchema,
});

const actualizarClubSchema = clubPayloadSchema.extend({
  id: z.string().uuid("Identificador de club inválido."),
});

const toggleClubSchema = z.object({
  id: z.string().uuid("Identificador de club inválido."),
  activo: z.boolean(),
});

async function validarAdmin(): Promise<{ ok: true } | { ok: false; error: string }> {
  const { user, perfil } = await getCurrentUserProfile();
  if (!user || !perfil || perfil.estado !== "ACTIVO" || perfil.rol !== "ADMIN") {
    return {
      ok: false,
      error: "Acceso denegado. Solo un Administrador activo puede modificar catálogos.",
    };
  }
  return { ok: true };
}

function traducirErrorCatalogo(error: {
  code?: string;
  message?: string;
  details?: string;
}): string {
  const code = error.code ?? "";
  const msg = `${error.message ?? ""} ${error.details ?? ""}`.toLowerCase();

  if (code === "23505" && msg.includes("ligas")) {
    return "Ya existe una liga registrada con ese nombre.";
  }
  if (code === "23505" && msg.includes("clubes")) {
    return "Ya existe un club con ese nombre en la liga seleccionada.";
  }
  if (code === "23503") {
    return "La liga vinculada no existe o no está disponible.";
  }
  if (code === "42501") {
    return "Permiso denegado por las políticas de seguridad (RLS) de Supabase.";
  }

  return error.message || "Ocurrió un error al guardar en la base de datos.";
}

export async function crearLigaAction(
  input: z.input<typeof ligaPayloadSchema>
): Promise<ActionResult<LigaRow>> {
  const auth = await validarAdmin();
  if (!auth.ok) return { ok: false, error: auth.error };

  const parsed = ligaPayloadSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Datos inválidos para la liga.",
    };
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("ligas")
    .insert({
      nombre: parsed.data.nombre,
      municipio: parsed.data.municipio,
      presidente_nombre: parsed.data.presidente_nombre,
      activa: true,
    })
    .select("id, nombre, municipio, presidente_nombre, activa, created_at")
    .single<LigaRow>();

  if (error || !data) {
    return { ok: false, error: traducirErrorCatalogo(error ?? {}) };
  }

  revalidatePath("/admin/catalogos");
  return { ok: true, data };
}

export async function actualizarLigaAction(
  input: z.input<typeof actualizarLigaSchema>
): Promise<ActionResult<LigaRow>> {
  const auth = await validarAdmin();
  if (!auth.ok) return { ok: false, error: auth.error };

  const parsed = actualizarLigaSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Datos inválidos para actualizar la liga.",
    };
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("ligas")
    .update({
      nombre: parsed.data.nombre,
      municipio: parsed.data.municipio,
      presidente_nombre: parsed.data.presidente_nombre,
    })
    .eq("id", parsed.data.id)
    .select("id, nombre, municipio, presidente_nombre, activa, created_at")
    .single<LigaRow>();

  if (error || !data) {
    return { ok: false, error: traducirErrorCatalogo(error ?? {}) };
  }

  revalidatePath("/admin/catalogos");
  return { ok: true, data };
}

export async function toggleLigaActivaAction(
  input: z.input<typeof toggleLigaSchema>
): Promise<ActionResult<LigaRow>> {
  const auth = await validarAdmin();
  if (!auth.ok) return { ok: false, error: auth.error };

  const parsed = toggleLigaSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Solicitud inválida.",
    };
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("ligas")
    .update({ activa: parsed.data.activa })
    .eq("id", parsed.data.id)
    .select("id, nombre, municipio, presidente_nombre, activa, created_at")
    .single<LigaRow>();

  if (error || !data) {
    return { ok: false, error: traducirErrorCatalogo(error ?? {}) };
  }

  revalidatePath("/admin/catalogos");
  return { ok: true, data };
}

export async function crearClubAction(
  input: z.input<typeof clubPayloadSchema>
): Promise<ActionResult<ClubRow>> {
  const auth = await validarAdmin();
  if (!auth.ok) return { ok: false, error: auth.error };

  const parsed = clubPayloadSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Datos inválidos para el club.",
    };
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("clubes")
    .insert({
      nombre: parsed.data.nombre,
      liga_id: parsed.data.liga_id,
      ciudad: parsed.data.ciudad,
      activo: true,
    })
    .select("id, nombre, liga_id, ciudad, activo, created_at")
    .single<ClubRow>();

  if (error || !data) {
    return { ok: false, error: traducirErrorCatalogo(error ?? {}) };
  }

  revalidatePath("/admin/catalogos");
  return { ok: true, data };
}

export async function actualizarClubAction(
  input: z.input<typeof actualizarClubSchema>
): Promise<ActionResult<ClubRow>> {
  const auth = await validarAdmin();
  if (!auth.ok) return { ok: false, error: auth.error };

  const parsed = actualizarClubSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Datos inválidos para actualizar el club.",
    };
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("clubes")
    .update({
      nombre: parsed.data.nombre,
      liga_id: parsed.data.liga_id,
      ciudad: parsed.data.ciudad,
    })
    .eq("id", parsed.data.id)
    .select("id, nombre, liga_id, ciudad, activo, created_at")
    .single<ClubRow>();

  if (error || !data) {
    return { ok: false, error: traducirErrorCatalogo(error ?? {}) };
  }

  revalidatePath("/admin/catalogos");
  return { ok: true, data };
}

export async function toggleClubActivoAction(
  input: z.input<typeof toggleClubSchema>
): Promise<ActionResult<ClubRow>> {
  const auth = await validarAdmin();
  if (!auth.ok) return { ok: false, error: auth.error };

  const parsed = toggleClubSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Solicitud inválida.",
    };
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("clubes")
    .update({ activo: parsed.data.activo })
    .eq("id", parsed.data.id)
    .select("id, nombre, liga_id, ciudad, activo, created_at")
    .single<ClubRow>();

  if (error || !data) {
    return { ok: false, error: traducirErrorCatalogo(error ?? {}) };
  }

  revalidatePath("/admin/catalogos");
  return { ok: true, data };
}
