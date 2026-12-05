"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUserProfile } from "@/lib/supabase/auth";
import {
  ROLES_CEDULA,
  type GeneroNormalizado,
  type RolCedula,
} from "@/lib/sired/parser";

export interface LigaOption {
  id: string;
  nombre: string;
  municipio: string | null;
  activa: boolean;
}

export interface EquipoAsociadoResumen {
  id: string;
  nombre: string;
  estado: "PENDIENTE_APROBACION" | "APROBADO" | "RECHAZADO";
  rol_en_equipo: RolCedula;
}

export interface PersonaPadronRow {
  id: string;
  curp: string;
  nombres: string;
  apellido_paterno: string;
  apellido_materno: string | null;
  fecha_nacimiento: string;
  genero: GeneroNormalizado;
  funcion: RolCedula;
  folio_sired: string | null;
  liga_origen_id: string | null;
  liga_nombre: string | null;
  liga_origen_texto: string | null;
  lugar_residencia: string | null;
  foto_path: string | null;
  foto_url: string | null;
  equipos: EquipoAsociadoResumen[];
}

export interface ActionResult<T = undefined> {
  ok: boolean;
  data?: T;
  error?: string;
}

const FOLIO_SIRED_REGEX = /^[A-Za-z0-9/-]+$/;

const actualizarPersonaPadronSchema = z.object({
  persona_id: z.string().uuid("Identificador de persona inválido."),
  nombres: z
    .string()
    .trim()
    .min(1, "El nombre es obligatorio.")
    .max(120, "El nombre no puede exceder 120 caracteres."),
  apellido_paterno: z
    .string()
    .trim()
    .min(1, "El apellido paterno es obligatorio.")
    .max(120, "El apellido paterno no puede exceder 120 caracteres."),
  apellido_materno: z
    .string()
    .trim()
    .max(120, "El apellido materno no puede exceder 120 caracteres.")
    .nullable()
    .optional()
    .transform((val) => {
      if (!val) return null;
      return val.length > 0 ? val : null;
    }),
  funcion: z.enum(ROLES_CEDULA, {
    message: "Selecciona una función válida del catálogo oficial.",
  }),
  folio_sired: z
    .string()
    .trim()
    .nullable()
    .optional()
    .transform((val) => {
      if (!val || val.length === 0) return null;
      return val.toUpperCase();
    })
    .refine(
      (val) => val === null || (val.length >= 4 && val.length <= 40),
      "El folio SIRED debe tener entre 4 y 40 caracteres (o dejarse vacío si está pendiente)."
    )
    .refine(
      (val) => val === null || FOLIO_SIRED_REGEX.test(val),
      "El folio SIRED solo puede contener letras, números, guiones y diagonales (sin espacios)."
    ),
  liga_origen_id: z
    .string()
    .trim()
    .nullable()
    .optional()
    .transform((val) => (!val || val.length === 0 ? null : val))
    .refine(
      (val) => val === null || z.string().uuid().safeParse(val).success,
      "La liga seleccionada no es válida."
    ),
});

async function validarAdmin(): Promise<
  { ok: true } | { ok: false; error: string }
> {
  const { user, perfil } = await getCurrentUserProfile();
  if (!user || !perfil || perfil.estado !== "ACTIVO" || perfil.rol !== "ADMIN") {
    return {
      ok: false,
      error:
        "Acceso denegado. Solo un Administrador activo puede editar el padrón maestro.",
    };
  }
  return { ok: true };
}

function traducirErrorPadron(error: {
  code?: string;
  message?: string;
  details?: string;
}): string {
  const code = error.code ?? "";
  const msg = `${error.message ?? ""} ${error.details ?? ""}`.toLowerCase();

  if (code === "23505" && msg.includes("folio_sired")) {
    return "Ese folio SIRED ya está asignado a otra persona en el padrón.";
  }
  if (code === "23503" && msg.includes("liga_origen_id")) {
    return "La liga seleccionada ya no existe en el catálogo.";
  }
  if (code === "42703" && msg.includes("funcion")) {
    return "La columna 'funcion' aún no existe en Supabase. Aplica la migración 0004_personas_funcion.sql.";
  }
  if (code === "42501") {
    return "Permiso denegado por las políticas de seguridad (RLS) de Supabase.";
  }

  return (
    error.message ||
    "No se pudieron guardar los cambios en el padrón maestro."
  );
}

export interface PersonaPadronActualizada {
  id: string;
  nombres: string;
  apellido_paterno: string;
  apellido_materno: string | null;
  funcion: RolCedula;
  folio_sired: string | null;
  liga_origen_id: string | null;
}

export async function actualizarPersonaPadronAction(
  input: z.input<typeof actualizarPersonaPadronSchema>
): Promise<ActionResult<PersonaPadronActualizada>> {
  const auth = await validarAdmin();
  if (!auth.ok) return { ok: false, error: auth.error };

  const parsed = actualizarPersonaPadronSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error:
        parsed.error.issues[0]?.message ??
        "Revisa los datos ingresados antes de guardar.",
    };
  }

  const supabase = await createClient();
  const payload = {
    nombres: parsed.data.nombres,
    apellido_paterno: parsed.data.apellido_paterno,
    apellido_materno: parsed.data.apellido_materno,
    funcion: parsed.data.funcion,
    folio_sired: parsed.data.folio_sired,
    liga_origen_id: parsed.data.liga_origen_id,
  };

  const { data, error } = await supabase
    .from("personas")
    .update(payload)
    .eq("id", parsed.data.persona_id)
    .select(
      "id, nombres, apellido_paterno, apellido_materno, funcion, folio_sired, liga_origen_id"
    )
    .single<PersonaPadronActualizada>();

  if (error || !data) {
    return { ok: false, error: traducirErrorPadron(error ?? {}) };
  }

  revalidatePath("/admin/padron");
  revalidatePath("/admin/sired-pendientes");
  revalidatePath("/admin");

  return { ok: true, data };
}
