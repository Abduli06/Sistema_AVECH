"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUserProfile } from "@/lib/supabase/auth";

export type RamaTorneo = "VARONIL" | "FEMENIL" | "MIXTO";

export interface CategoriaTorneoRow {
  id: string;
  torneo_id: string;
  nombre: string;
  rama: RamaTorneo;
  anio_nacimiento_min: number | null;
  anio_nacimiento_max: number | null;
  cupo_min_jugadores: number;
  cupo_max_jugadores: number;
  max_refuerzos: number;
  permite_doble_participacion: boolean;
  created_at: string;
}

export interface TorneoRow {
  id: string;
  nombre: string;
  sede: string | null;
  fecha_inicio: string;
  fecha_fin: string | null;
  edicion_abierta: boolean;
  requiere_sired: boolean;
  activo: boolean;
  created_at: string;
}

export interface TorneoConCategorias extends TorneoRow {
  categorias_torneo: CategoriaTorneoRow[];
}

export interface TorneoActionResult<T = undefined> {
  ok: boolean;
  data?: T;
  error?: string;
}

const dateRegex = /^\d{4}-\d{2}-\d{2}$/;

const optionalTextSchema = z
  .string()
  .trim()
  .max(150, "Máximo 150 caracteres.")
  .optional()
  .nullable()
  .transform((val) => (val && val.length > 0 ? val : null));

const optionalDateSchema = z
  .string()
  .trim()
  .optional()
  .nullable()
  .transform((val) => (val && val.length > 0 ? val : null))
  .refine(
    (val) => val === null || dateRegex.test(val),
    "La fecha de fin debe tener formato AAAA-MM-DD."
  );

const torneoBaseSchema = z.object({
  nombre: z
    .string()
    .trim()
    .min(3, "El nombre del torneo debe tener al menos 3 caracteres.")
    .max(150, "El nombre del torneo no puede exceder 150 caracteres."),
  sede: optionalTextSchema,
  fecha_inicio: z
    .string()
    .trim()
    .regex(dateRegex, "La fecha de inicio es obligatoria (AAAA-MM-DD)."),
  fecha_fin: optionalDateSchema,
  edicion_abierta: z.boolean().default(true),
  requiere_sired: z.boolean().default(true),
});

const crearTorneoSchema = torneoBaseSchema.refine(
  (data) => !data.fecha_fin || data.fecha_fin >= data.fecha_inicio,
  {
    message: "La fecha de fin no puede ser anterior a la fecha de inicio.",
    path: ["fecha_fin"],
  }
);

const actualizarTorneoSchema = torneoBaseSchema
  .extend({
    id: z.string().uuid("Identificador de torneo inválido."),
  })
  .refine((data) => !data.fecha_fin || data.fecha_fin >= data.fecha_inicio, {
    message: "La fecha de fin no puede ser anterior a la fecha de inicio.",
    path: ["fecha_fin"],
  });

const toggleEdicionSchema = z.object({
  id: z.string().uuid("Identificador de torneo inválido."),
  edicion_abierta: z.boolean(),
});

const toggleRequiereSiredSchema = z.object({
  id: z.string().uuid("Identificador de torneo inválido."),
  requiere_sired: z.boolean(),
});

const toggleTorneoActivoSchema = z.object({
  id: z.string().uuid("Identificador de torneo inválido."),
  activo: z.boolean(),
});

const optionalYearSchema = z
  .union([z.number(), z.string(), z.null(), z.undefined()])
  .transform((val) => {
    if (val === null || val === undefined || val === "") return null;
    const parsed = typeof val === "number" ? val : Number.parseInt(val, 10);
    return Number.isNaN(parsed) ? Number.NaN : parsed;
  })
  .refine(
    (val) => val === null || (Number.isInteger(val) && val >= 1940 && val <= 2035),
    "El año de nacimiento debe estar entre 1940 y 2035."
  );

const categoriaBaseSchema = z.object({
  torneo_id: z.string().uuid("Torneo inválido."),
  nombre: z
    .string()
    .trim()
    .min(2, "El nombre de la categoría debe tener al menos 2 caracteres.")
    .max(100, "El nombre de la categoría no puede exceder 100 caracteres."),
  rama: z.enum(["VARONIL", "FEMENIL", "MIXTO"], {
    error: "Selecciona una rama válida (Varonil, Femenil o Mixto).",
  }),
  anio_nacimiento_min: optionalYearSchema,
  anio_nacimiento_max: optionalYearSchema,
  cupo_min_jugadores: z.coerce
    .number()
    .int("El cupo mínimo debe ser un número entero.")
    .min(1, "El cupo mínimo debe ser al menos 1 jugador.")
    .max(20, "El cupo mínimo no puede exceder 20 jugadores."),
  cupo_max_jugadores: z.coerce
    .number()
    .int("El cupo máximo debe ser un número entero.")
    .min(1, "El cupo máximo debe ser al menos 1 jugador.")
    .max(20, "El cupo máximo no puede exceder 20 jugadores."),
  max_refuerzos: z.coerce
    .number()
    .int("El máximo de refuerzos debe ser un número entero.")
    .min(0, "El máximo de refuerzos no puede ser negativo.")
    .max(20, "El máximo de refuerzos no puede exceder 20."),
  permite_doble_participacion: z.boolean().default(false),
});

function refinarCategoria<T extends z.infer<typeof categoriaBaseSchema>>(
  data: T,
  ctx: z.RefinementCtx
) {
  if (
    data.anio_nacimiento_min !== null &&
    data.anio_nacimiento_max !== null &&
    data.anio_nacimiento_min > data.anio_nacimiento_max
  ) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["anio_nacimiento_max"],
      message:
        "El año de nacimiento máximo no puede ser menor al año mínimo.",
    });
  }

  if (data.cupo_min_jugadores > data.cupo_max_jugadores) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["cupo_max_jugadores"],
      message:
        "El cupo máximo de jugadores no puede ser menor al cupo mínimo.",
    });
  }

  if (data.max_refuerzos > data.cupo_max_jugadores) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["max_refuerzos"],
      message:
        "El máximo de refuerzos no puede superar el cupo máximo de jugadores.",
    });
  }
}

const crearCategoriaSchema = categoriaBaseSchema.superRefine(refinarCategoria);

const actualizarCategoriaSchema = categoriaBaseSchema
  .extend({
    id: z.string().uuid("Identificador de categoría inválido."),
  })
  .superRefine(refinarCategoria);

const eliminarCategoriaSchema = z.object({
  id: z.string().uuid("Identificador de categoría inválido."),
});

const CATEGORIA_SELECT =
  "id, torneo_id, nombre, rama, anio_nacimiento_min, anio_nacimiento_max, cupo_min_jugadores, cupo_max_jugadores, max_refuerzos, permite_doble_participacion, created_at";

const TORNEO_SELECT =
  "id, nombre, sede, fecha_inicio, fecha_fin, edicion_abierta, requiere_sired, activo, created_at";

async function validarAdmin(): Promise<{ ok: true } | { ok: false; error: string }> {
  const { user, perfil } = await getCurrentUserProfile();
  if (!user || !perfil || perfil.estado !== "ACTIVO" || perfil.rol !== "ADMIN") {
    return {
      ok: false,
      error: "Acceso denegado. Solo un Administrador activo puede gestionar torneos.",
    };
  }
  return { ok: true };
}

function traducirErrorTorneo(error: {
  code?: string;
  message?: string;
  details?: string;
}): string {
  const code = error.code ?? "";
  const msg = `${error.message ?? ""} ${error.details ?? ""}`.toLowerCase();

  if (code === "23505" && msg.includes("categorias_torneo")) {
    return "Ya existe una categoría con ese mismo nombre y rama en este torneo.";
  }
  if (code === "23503" && msg.includes("equipos")) {
    return "No se puede eliminar la categoría porque ya tiene equipos registrados.";
  }
  if (code === "23514") {
    return "Los rangos de años, cupos o refuerzos no cumplen con las reglas de validación.";
  }
  if (code === "42703") {
    return "Falta aplicar las migraciones pendientes (0002 / 0003) en Supabase.";
  }
  if (code === "42501") {
    return "Permiso denegado por las políticas de seguridad (RLS) de Supabase.";
  }

  return error.message || "Ocurrió un error al guardar en la base de datos.";
}

export async function crearTorneoAction(
  input: z.input<typeof crearTorneoSchema>
): Promise<TorneoActionResult<TorneoRow>> {
  const auth = await validarAdmin();
  if (!auth.ok) return { ok: false, error: auth.error };

  const parsed = crearTorneoSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Datos inválidos para el torneo.",
    };
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("torneos")
    .insert({
      nombre: parsed.data.nombre,
      sede: parsed.data.sede,
      fecha_inicio: parsed.data.fecha_inicio,
      fecha_fin: parsed.data.fecha_fin,
      edicion_abierta: parsed.data.edicion_abierta,
      requiere_sired: parsed.data.requiere_sired,
      activo: true,
    })
    .select(TORNEO_SELECT)
    .single<TorneoRow>();

  if (error || !data) {
    return { ok: false, error: traducirErrorTorneo(error ?? {}) };
  }

  revalidatePath("/admin/torneos");
  revalidatePath("/admin");
  return { ok: true, data };
}

export async function actualizarTorneoAction(
  input: z.input<typeof actualizarTorneoSchema>
): Promise<TorneoActionResult<TorneoRow>> {
  const auth = await validarAdmin();
  if (!auth.ok) return { ok: false, error: auth.error };

  const parsed = actualizarTorneoSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error:
        parsed.error.issues[0]?.message ?? "Datos inválidos para actualizar el torneo.",
    };
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("torneos")
    .update({
      nombre: parsed.data.nombre,
      sede: parsed.data.sede,
      fecha_inicio: parsed.data.fecha_inicio,
      fecha_fin: parsed.data.fecha_fin,
      edicion_abierta: parsed.data.edicion_abierta,
      requiere_sired: parsed.data.requiere_sired,
    })
    .eq("id", parsed.data.id)
    .select(TORNEO_SELECT)
    .single<TorneoRow>();

  if (error || !data) {
    return { ok: false, error: traducirErrorTorneo(error ?? {}) };
  }

  revalidatePath("/admin/torneos");
  revalidatePath("/admin");
  return { ok: true, data };
}

export async function toggleTorneoEdicionAbiertaAction(
  input: z.input<typeof toggleEdicionSchema>
): Promise<TorneoActionResult<TorneoRow>> {
  const auth = await validarAdmin();
  if (!auth.ok) return { ok: false, error: auth.error };

  const parsed = toggleEdicionSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Solicitud inválida.",
    };
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("torneos")
    .update({ edicion_abierta: parsed.data.edicion_abierta })
    .eq("id", parsed.data.id)
    .select(TORNEO_SELECT)
    .single<TorneoRow>();

  if (error || !data) {
    return { ok: false, error: traducirErrorTorneo(error ?? {}) };
  }

  revalidatePath("/admin/torneos");
  revalidatePath("/admin");
  return { ok: true, data };
}

export async function toggleTorneoRequiereSiredAction(
  input: z.input<typeof toggleRequiereSiredSchema>
): Promise<TorneoActionResult<TorneoRow>> {
  const auth = await validarAdmin();
  if (!auth.ok) return { ok: false, error: auth.error };

  const parsed = toggleRequiereSiredSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Solicitud inválida.",
    };
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("torneos")
    .update({ requiere_sired: parsed.data.requiere_sired })
    .eq("id", parsed.data.id)
    .select(TORNEO_SELECT)
    .single<TorneoRow>();

  if (error || !data) {
    return { ok: false, error: traducirErrorTorneo(error ?? {}) };
  }

  revalidatePath("/admin/torneos");
  revalidatePath("/admin");
  return { ok: true, data };
}

export async function toggleTorneoActivoAction(
  input: z.input<typeof toggleTorneoActivoSchema>
): Promise<TorneoActionResult<TorneoRow>> {
  const auth = await validarAdmin();
  if (!auth.ok) return { ok: false, error: auth.error };

  const parsed = toggleTorneoActivoSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Solicitud inválida.",
    };
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("torneos")
    .update({ activo: parsed.data.activo })
    .eq("id", parsed.data.id)
    .select(TORNEO_SELECT)
    .single<TorneoRow>();

  if (error || !data) {
    return { ok: false, error: traducirErrorTorneo(error ?? {}) };
  }

  revalidatePath("/admin/torneos");
  revalidatePath("/admin");
  return { ok: true, data };
}

export async function crearCategoriaTorneoAction(
  input: z.input<typeof crearCategoriaSchema>
): Promise<TorneoActionResult<CategoriaTorneoRow>> {
  const auth = await validarAdmin();
  if (!auth.ok) return { ok: false, error: auth.error };

  const parsed = crearCategoriaSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Datos inválidos para la categoría.",
    };
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("categorias_torneo")
    .insert({
      torneo_id: parsed.data.torneo_id,
      nombre: parsed.data.nombre,
      rama: parsed.data.rama,
      anio_nacimiento_min: parsed.data.anio_nacimiento_min,
      anio_nacimiento_max: parsed.data.anio_nacimiento_max,
      cupo_min_jugadores: parsed.data.cupo_min_jugadores,
      cupo_max_jugadores: parsed.data.cupo_max_jugadores,
      max_refuerzos: parsed.data.max_refuerzos,
      permite_doble_participacion: parsed.data.permite_doble_participacion,
    })
    .select(CATEGORIA_SELECT)
    .single<CategoriaTorneoRow>();

  if (error || !data) {
    return { ok: false, error: traducirErrorTorneo(error ?? {}) };
  }

  revalidatePath("/admin/torneos");
  return { ok: true, data };
}

export async function actualizarCategoriaTorneoAction(
  input: z.input<typeof actualizarCategoriaSchema>
): Promise<TorneoActionResult<CategoriaTorneoRow>> {
  const auth = await validarAdmin();
  if (!auth.ok) return { ok: false, error: auth.error };

  const parsed = actualizarCategoriaSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error:
        parsed.error.issues[0]?.message ??
        "Datos inválidos para actualizar la categoría.",
    };
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("categorias_torneo")
    .update({
      nombre: parsed.data.nombre,
      rama: parsed.data.rama,
      anio_nacimiento_min: parsed.data.anio_nacimiento_min,
      anio_nacimiento_max: parsed.data.anio_nacimiento_max,
      cupo_min_jugadores: parsed.data.cupo_min_jugadores,
      cupo_max_jugadores: parsed.data.cupo_max_jugadores,
      max_refuerzos: parsed.data.max_refuerzos,
      permite_doble_participacion: parsed.data.permite_doble_participacion,
    })
    .eq("id", parsed.data.id)
    .select(CATEGORIA_SELECT)
    .single<CategoriaTorneoRow>();

  if (error || !data) {
    return { ok: false, error: traducirErrorTorneo(error ?? {}) };
  }

  revalidatePath("/admin/torneos");
  return { ok: true, data };
}

export async function eliminarCategoriaTorneoAction(
  input: z.input<typeof eliminarCategoriaSchema>
): Promise<TorneoActionResult<{ id: string }>> {
  const auth = await validarAdmin();
  if (!auth.ok) return { ok: false, error: auth.error };

  const parsed = eliminarCategoriaSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Identificador inválido.",
    };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("categorias_torneo")
    .delete()
    .eq("id", parsed.data.id);

  if (error) {
    return { ok: false, error: traducirErrorTorneo(error) };
  }

  revalidatePath("/admin/torneos");
  return { ok: true, data: { id: parsed.data.id } };
}
