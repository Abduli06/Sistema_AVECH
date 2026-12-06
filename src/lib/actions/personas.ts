"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import {
  getCurrentUserProfile,
  type PerfilUsuario,
} from "@/lib/supabase/auth";
import {
  curpSchema,
  extraerFechaNacimientoDesdeCurp,
  extraerGeneroDesdeCurp,
  FOLIO_SIRED_REGEX,
  ROLES_CEDULA,
  type GeneroNormalizado,
  type RolCedula,
} from "@/lib/personas/curp";

export interface LigaSelectOption {
  id: string;
  nombre: string;
  municipio: string | null;
}

export interface PersonaFicha {
  id: string;
  curp: string;
  nombres: string;
  apellido_paterno: string;
  apellido_materno: string | null;
  fecha_nacimiento: string;
  genero: GeneroNormalizado | null;
  folio_sired: string | null;
  funcion: RolCedula;
  liga_origen_id: string | null;
  liga_nombre: string | null;
  liga_origen_texto: string | null;
  lugar_residencia: string | null;
  foto_path: string | null;
  foto_url: string | null;
}

export type BusquedaCurpResult =
  | {
      encontrada: true;
      persona: PersonaFicha;
    }
  | {
      encontrada: false;
      curp: string;
      fecha_nacimiento_sugerida: string;
      genero_sugerido: GeneroNormalizado;
    };

export interface ActionResult<T = undefined> {
  ok: boolean;
  data?: T;
  error?: string;
}

interface PersonaDbRow {
  id: string;
  curp: string;
  nombres: string;
  apellido_paterno: string;
  apellido_materno: string | null;
  fecha_nacimiento: string;
  folio_sired: string | null;
  funcion: RolCedula | null;
  liga_origen_id: string | null;
  liga_origen_texto: string | null;
  lugar_residencia: string | null;
  foto_path: string | null;
  ligas: { nombre: string } | { nombre: string }[] | null;
}

const PERSONA_SELECT =
  "id, curp, nombres, apellido_paterno, apellido_materno, fecha_nacimiento, folio_sired, funcion, liga_origen_id, liga_origen_texto, lugar_residencia, foto_path, ligas(nombre)";

const fechaNacimientoSchema = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "La fecha de nacimiento debe tener formato AAAA-MM-DD.")
  .refine((val) => {
    const [y, m, d] = val.split("-").map(Number);
    const fecha = new Date(Date.UTC(y, m - 1, d));
    return (
      fecha.getUTCFullYear() === y &&
      fecha.getUTCMonth() === m - 1 &&
      fecha.getUTCDate() === d
    );
  }, "La fecha de nacimiento ingresada no es una fecha válida.");

const optionalTextSchema = (max: number, label: string) =>
  z
    .string()
    .trim()
    .max(max, `${label} no puede exceder ${max} caracteres.`)
    .nullable()
    .optional()
    .transform((val) => (!val || val.length === 0 ? null : val));

const optionalUuidSchema = z
  .string()
  .trim()
  .nullable()
  .optional()
  .transform((val) => (!val || val.length === 0 ? null : val))
  .refine(
    (val) => val === null || z.string().uuid().safeParse(val).success,
    "La liga seleccionada no es válida."
  );

const optionalFolioSiredSchema = z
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
  );

const registrarPersonaSchema = z.object({
  curp: curpSchema,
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
  apellido_materno: optionalTextSchema(120, "El apellido materno"),
  fecha_nacimiento: fechaNacimientoSchema,
  funcion: z.enum(ROLES_CEDULA, {
    message: "Selecciona una función válida del catálogo oficial.",
  }),
  liga_origen_id: optionalUuidSchema,
  lugar_residencia: optionalTextSchema(120, "El lugar de residencia"),
  folio_sired: optionalFolioSiredSchema,
});

const actualizarPersonaAdminSchema = registrarPersonaSchema.extend({
  persona_id: z.string().uuid("Identificador de persona inválido."),
});

const buscarNombreSchema = z
  .string()
  .trim()
  .min(2, "Escribe al menos 2 caracteres para buscar por nombre.")
  .max(80, "El texto de búsqueda es demasiado largo.");

async function validarUsuarioActivo(): Promise<
  { ok: true; userId: string; perfil: PerfilUsuario } | { ok: false; error: string }
> {
  const { user, perfil } = await getCurrentUserProfile();
  if (
    !user ||
    !perfil ||
    perfil.estado !== "ACTIVO" ||
    (perfil.rol !== "ENTRENADOR" && perfil.rol !== "ADMIN")
  ) {
    return {
      ok: false,
      error: "Tu sesión no es válida o tu cuenta está suspendida. Inicia sesión nuevamente.",
    };
  }
  return { ok: true, userId: user.id, perfil };
}

function traducirErrorPersona(error: {
  code?: string;
  message?: string;
  details?: string;
}): string {
  const code = error.code ?? "";
  const msg = `${error.message ?? ""} ${error.details ?? ""}`.toLowerCase();

  if (code === "23505" && msg.includes("curp")) {
    return "Ya existe una persona registrada con esa CURP en el padrón oficial.";
  }
  if (code === "23505" && msg.includes("folio_sired")) {
    return "Ese folio SIRED ya está asignado a otra persona en el padrón.";
  }
  if (code === "23514" && msg.includes("curp")) {
    return "La CURP no cumple con el formato oficial de 18 caracteres.";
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
  if (msg.includes("solo el administrador puede modificar datos oficiales")) {
    return "Solo un Administrador puede modificar datos oficiales del padrón.";
  }

  return (
    error.message || "Ocurrió un error al consultar o guardar la ficha de la persona."
  );
}

function mapearPersonaFicha(
  row: PersonaDbRow,
  supabase: Awaited<ReturnType<typeof createClient>>
): PersonaFicha {
  const ligaRel = Array.isArray(row.ligas) ? row.ligas[0] : row.ligas;

  let fotoUrl: string | null = null;
  if (row.foto_path) {
    if (
      row.foto_path.startsWith("http://") ||
      row.foto_path.startsWith("https://")
    ) {
      fotoUrl = row.foto_path;
    } else {
      const { data } = supabase.storage
        .from("fotos-atletas")
        .getPublicUrl(row.foto_path);
      fotoUrl = data.publicUrl || null;
    }
  }

  return {
    id: row.id,
    curp: row.curp,
    nombres: row.nombres,
    apellido_paterno: row.apellido_paterno,
    apellido_materno: row.apellido_materno,
    fecha_nacimiento: row.fecha_nacimiento,
    genero: extraerGeneroDesdeCurp(row.curp),
    folio_sired: row.folio_sired,
    funcion: row.funcion ?? "JUGADOR",
    liga_origen_id: row.liga_origen_id,
    liga_nombre: ligaRel?.nombre ?? null,
    liga_origen_texto: row.liga_origen_texto,
    lugar_residencia: row.lugar_residencia,
    foto_path: row.foto_path,
    foto_url: fotoUrl,
  };
}

/**
 * Busca una persona por CURP exacta.
 * Si no existe, devuelve los datos sugeridos extraídos de la CURP para alta nueva.
 */
export async function buscarPersonaPorCurpAction(
  curpInput: string
): Promise<ActionResult<BusquedaCurpResult>> {
  const auth = await validarUsuarioActivo();
  if (!auth.ok) return { ok: false, error: auth.error };

  const parsed = curpSchema.safeParse(curpInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "CURP inválida.",
    };
  }

  const curp = parsed.data;
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("personas")
    .select(PERSONA_SELECT)
    .eq("curp", curp)
    .maybeSingle<PersonaDbRow>();

  if (error) {
    return { ok: false, error: traducirErrorPersona(error) };
  }

  if (data) {
    return {
      ok: true,
      data: {
        encontrada: true,
        persona: mapearPersonaFicha(data, supabase),
      },
    };
  }

  const fechaSugerida = extraerFechaNacimientoDesdeCurp(curp);
  const generoSugerido = extraerGeneroDesdeCurp(curp);

  if (!fechaSugerida || !generoSugerido) {
    return {
      ok: false,
      error: "No se pudo derivar fecha de nacimiento y género desde la CURP ingresada.",
    };
  }

  return {
    ok: true,
    data: {
      encontrada: false,
      curp,
      fecha_nacimiento_sugerida: fechaSugerida,
      genero_sugerido: generoSugerido,
    },
  };
}

/**
 * Búsqueda libre por nombre o apellidos.
 * Restringida estrictamente a rol ADMIN en servidor (Modelo A de Privacidad).
 */
export async function buscarPersonasPorNombreAction(
  terminoInput: string
): Promise<ActionResult<PersonaFicha[]>> {
  const auth = await validarUsuarioActivo();
  if (!auth.ok) return { ok: false, error: auth.error };

  if (auth.perfil.rol !== "ADMIN") {
    return {
      ok: false,
      error:
        "Acceso denegado. La búsqueda libre por nombre está restringida al Administrador; consulta mediante CURP exacta de 18 caracteres.",
    };
  }

  const parsed = buscarNombreSchema.safeParse(terminoInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Ingresa un nombre válido.",
    };
  }

  const tokens = parsed.data
    .split(/\s+/)
    .map((t) => t.replace(/[%_,()*]/g, "").trim())
    .filter((t) => t.length >= 2)
    .slice(0, 4);

  if (tokens.length === 0) {
    return {
      ok: false,
      error: "Escribe al menos una palabra de 2 o más letras para buscar.",
    };
  }

  const supabase = await createClient();
  let query = supabase.from("personas").select(PERSONA_SELECT);

  for (const token of tokens) {
    const patron = `%${token}%`;
    query = query.or(
      `nombres.ilike.${patron},apellido_paterno.ilike.${patron},apellido_materno.ilike.${patron}`
    );
  }

  const { data, error } = await query
    .order("apellido_paterno", { ascending: true })
    .order("apellido_materno", { ascending: true })
    .order("nombres", { ascending: true })
    .limit(12);

  if (error) {
    return { ok: false, error: traducirErrorPersona(error) };
  }

  const rows = (data ?? []) as unknown as PersonaDbRow[];
  return {
    ok: true,
    data: rows.map((row) => mapearPersonaFicha(row, supabase)),
  };
}

/**
 * Registra una persona nueva en public.personas.
 * Para rol ENTRENADOR, folio_sired se fuerza obligatoriamente a NULL (entra a Pendientes SIRED).
 */
export async function registrarPersonaAction(
  input: z.input<typeof registrarPersonaSchema>
): Promise<ActionResult<PersonaFicha>> {
  const auth = await validarUsuarioActivo();
  if (!auth.ok) return { ok: false, error: auth.error };

  const parsed = registrarPersonaSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error:
        parsed.error.issues[0]?.message ??
        "Revisa los datos capturados antes de guardar.",
    };
  }

  const esAdmin = auth.perfil.rol === "ADMIN";
  const supabase = await createClient();

  const payload = {
    curp: parsed.data.curp,
    nombres: parsed.data.nombres.toUpperCase(),
    apellido_paterno: parsed.data.apellido_paterno.toUpperCase(),
    apellido_materno: parsed.data.apellido_materno
      ? parsed.data.apellido_materno.toUpperCase()
      : null,
    fecha_nacimiento: parsed.data.fecha_nacimiento,
    funcion: parsed.data.funcion,
    liga_origen_id: parsed.data.liga_origen_id,
    lugar_residencia: parsed.data.lugar_residencia,
    folio_sired: esAdmin ? parsed.data.folio_sired : null,
    creado_por: auth.userId,
  };

  const { data, error } = await supabase
    .from("personas")
    .insert(payload)
    .select(PERSONA_SELECT)
    .single<PersonaDbRow>();

  if (error || !data) {
    return { ok: false, error: traducirErrorPersona(error ?? {}) };
  }

  revalidatePath("/entrenador");
  revalidatePath("/admin/padron");
  revalidatePath("/admin/sired-pendientes");
  revalidatePath("/admin");

  return {
    ok: true,
    data: mapearPersonaFicha(data, supabase),
  };
}

/**
 * Edita datos biográficos y folio SIRED de una persona existente.
 * Restringido estrictamente a rol ADMIN (validado en servidor + trigger SQL).
 */
export async function actualizarPersonaAdminAction(
  input: z.input<typeof actualizarPersonaAdminSchema>
): Promise<ActionResult<PersonaFicha>> {
  const auth = await validarUsuarioActivo();
  if (!auth.ok) return { ok: false, error: auth.error };

  if (auth.perfil.rol !== "ADMIN") {
    return {
      ok: false,
      error:
        "Datos oficiales protegidos. Solo un Administrador puede modificar información biográfica.",
    };
  }

  const parsed = actualizarPersonaAdminSchema.safeParse(input);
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
    curp: parsed.data.curp,
    nombres: parsed.data.nombres.toUpperCase(),
    apellido_paterno: parsed.data.apellido_paterno.toUpperCase(),
    apellido_materno: parsed.data.apellido_materno
      ? parsed.data.apellido_materno.toUpperCase()
      : null,
    fecha_nacimiento: parsed.data.fecha_nacimiento,
    funcion: parsed.data.funcion,
    liga_origen_id: parsed.data.liga_origen_id,
    lugar_residencia: parsed.data.lugar_residencia,
    folio_sired: parsed.data.folio_sired,
  };

  const { data, error } = await supabase
    .from("personas")
    .update(payload)
    .eq("id", parsed.data.persona_id)
    .select(PERSONA_SELECT)
    .single<PersonaDbRow>();

  if (error || !data) {
    return { ok: false, error: traducirErrorPersona(error ?? {}) };
  }

  revalidatePath("/admin/padron");
  revalidatePath("/admin/sired-pendientes");
  revalidatePath("/admin");

  return {
    ok: true,
    data: mapearPersonaFicha(data, supabase),
  };
}

export interface FotoPersonaActualizada {
  persona_id: string;
  foto_path: string | null;
  foto_url: string | null;
}

const FOTO_MAX_BYTES_SERVER = 150 * 1024;
const FOTO_ALLOWED_SERVER_MIMES = new Set(["image/webp", "image/jpeg"]);
const BUCKET_FOTOS = "fotos-atletas";

const personaIdSchema = z.string().uuid("Identificador de persona inválido.");

function traducirErrorStorage(error: { message?: string; statusCode?: string | number }): string {
  const msg = (error.message ?? "").toLowerCase();
  if (
    msg.includes("row-level security") ||
    msg.includes("violates") ||
    msg.includes("unauthorized") ||
    msg.includes("not allowed") ||
    error.statusCode === "403" ||
    error.statusCode === 403
  ) {
    return "Permiso denegado en el bucket 'fotos-atletas'. Verifica que la migración 0005_storage_fotos_atletas_policies.sql esté aplicada en Supabase.";
  }
  if (msg.includes("bucket not found")) {
    return "El bucket 'fotos-atletas' no existe en Supabase Storage.";
  }
  return error.message || "Error al gestionar la fotografía en Supabase Storage.";
}

/**
 * Valida en servidor si el usuario activo puede gestionar la fotografía oficial de una persona.
 * - ADMIN: permiso completo sobre todo el padrón.
 * - ENTRENADOR: únicamente si la persona está inscrita en al menos un equipo suyo (vía cedula_integrantes).
 */
async function validarPermisoFotoPersona(
  supabase: Awaited<ReturnType<typeof createClient>>,
  auth: { userId: string; perfil: PerfilUsuario },
  personaId: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  if (auth.perfil.rol === "ADMIN") {
    return { ok: true };
  }

  const { data: vinculos, error } = await supabase
    .from("cedula_integrantes")
    .select("id, equipos!inner(id, entrenador_id)")
    .eq("persona_id", personaId)
    .eq("equipos.entrenador_id", auth.userId)
    .limit(1);

  if (error) {
    return {
      ok: false,
      error:
        "No se pudo verificar la pertenencia del atleta a tus equipos. Intenta nuevamente.",
    };
  }

  if (!vinculos || vinculos.length === 0) {
    return {
      ok: false,
      error:
        "No tienes permiso para modificar la fotografía de esta persona. Solo puedes gestionar fotos de integrantes inscritos en tus equipos.",
    };
  }

  return { ok: true };
}

/**
 * Sube o reemplaza la fotografía oficial de una persona en el bucket `fotos-atletas`
 * y actualiza `public.personas.foto_path`.
 * ADMIN tiene permiso completo; ENTRENADOR solo sobre personas inscritas en sus equipos.
 */
export async function subirFotoPersonaAction(
  formData: FormData
): Promise<ActionResult<FotoPersonaActualizada>> {
  const auth = await validarUsuarioActivo();
  if (!auth.ok) return { ok: false, error: auth.error };

  const personaIdRaw = formData.get("persona_id");
  const parsedId = personaIdSchema.safeParse(
    typeof personaIdRaw === "string" ? personaIdRaw : ""
  );
  if (!parsedId.success) {
    return {
      ok: false,
      error: parsedId.error.issues[0]?.message ?? "Persona inválida.",
    };
  }

  const fileEntry = formData.get("file");
  if (!(fileEntry instanceof File)) {
    return {
      ok: false,
      error: "No se recibió el archivo de fotografía para subir.",
    };
  }

  if (!FOTO_ALLOWED_SERVER_MIMES.has(fileEntry.type)) {
    return {
      ok: false,
      error: "La fotografía debe comprimirse en formato WebP o JPEG antes de subirla.",
    };
  }

  if (fileEntry.size === 0) {
    return { ok: false, error: "El archivo de fotografía está vacío." };
  }

  if (fileEntry.size > FOTO_MAX_BYTES_SERVER) {
    return {
      ok: false,
      error: "La fotografía excede el límite máximo permitido de 150 KB.",
    };
  }

  const personaId = parsedId.data;
  const supabase = await createClient();

  const permisoFoto = await validarPermisoFotoPersona(supabase, auth, personaId);
  if (!permisoFoto.ok) {
    return { ok: false, error: permisoFoto.error };
  }

  const { data: personaActual, error: fetchError } = await supabase
    .from("personas")
    .select("id, curp, foto_path")
    .eq("id", personaId)
    .maybeSingle<{ id: string; curp: string; foto_path: string | null }>();

  if (fetchError) {
    return { ok: false, error: traducirErrorPersona(fetchError) };
  }
  if (!personaActual) {
    return {
      ok: false,
      error: "La persona seleccionada ya no existe en el padrón oficial.",
    };
  }

  const extension = fileEntry.type === "image/webp" ? "webp" : "jpg";
  const storagePath = `personas/${personaActual.curp}.${extension}`;
  const buffer = new Uint8Array(await fileEntry.arrayBuffer());

  const { error: uploadError } = await supabase.storage
    .from(BUCKET_FOTOS)
    .upload(storagePath, buffer, {
      contentType: fileEntry.type,
      upsert: true,
      cacheControl: "3600",
    });

  if (uploadError) {
    return { ok: false, error: traducirErrorStorage(uploadError) };
  }

  const { error: updateError } = await supabase
    .from("personas")
    .update({ foto_path: storagePath })
    .eq("id", personaId);

  if (updateError) {
    if (personaActual.foto_path !== storagePath) {
      await supabase.storage.from(BUCKET_FOTOS).remove([storagePath]);
    }
    return { ok: false, error: traducirErrorPersona(updateError) };
  }

  // Si existía un archivo previo con otra ruta/extensión (ej. .jpg -> .webp), eliminarlo para no dejar huérfanos
  if (
    personaActual.foto_path &&
    personaActual.foto_path !== storagePath &&
    !personaActual.foto_path.startsWith("http://") &&
    !personaActual.foto_path.startsWith("https://")
  ) {
    await supabase.storage
      .from(BUCKET_FOTOS)
      .remove([personaActual.foto_path]);
  }

  const { data: urlData } = supabase.storage
    .from(BUCKET_FOTOS)
    .getPublicUrl(storagePath);

  revalidatePath("/entrenador");
  revalidatePath("/admin/padron");
  revalidatePath("/admin/sired-pendientes");

  return {
    ok: true,
    data: {
      persona_id: personaId,
      foto_path: storagePath,
      foto_url: urlData.publicUrl || null,
    },
  };
}

/**
 * Elimina la fotografía oficial de una persona en Storage y limpia `foto_path = NULL`.
 * ADMIN tiene permiso completo; ENTRENADOR solo sobre personas inscritas en sus equipos.
 */
export async function eliminarFotoPersonaAction(
  personaIdInput: string
): Promise<ActionResult<FotoPersonaActualizada>> {
  const auth = await validarUsuarioActivo();
  if (!auth.ok) return { ok: false, error: auth.error };

  const parsedId = personaIdSchema.safeParse(personaIdInput);
  if (!parsedId.success) {
    return {
      ok: false,
      error: parsedId.error.issues[0]?.message ?? "Persona inválida.",
    };
  }

  const personaId = parsedId.data;
  const supabase = await createClient();

  const permisoFoto = await validarPermisoFotoPersona(supabase, auth, personaId);
  if (!permisoFoto.ok) {
    return { ok: false, error: permisoFoto.error };
  }

  const { data: personaActual, error: fetchError } = await supabase
    .from("personas")
    .select("id, foto_path")
    .eq("id", personaId)
    .maybeSingle<{ id: string; foto_path: string | null }>();

  if (fetchError) {
    return { ok: false, error: traducirErrorPersona(fetchError) };
  }
  if (!personaActual) {
    return {
      ok: false,
      error: "La persona seleccionada ya no existe en el padrón oficial.",
    };
  }

  if (
    personaActual.foto_path &&
    !personaActual.foto_path.startsWith("http://") &&
    !personaActual.foto_path.startsWith("https://")
  ) {
    const { error: removeError } = await supabase.storage
      .from(BUCKET_FOTOS)
      .remove([personaActual.foto_path]);

    if (removeError) {
      return { ok: false, error: traducirErrorStorage(removeError) };
    }
  }

  const { error: updateError } = await supabase
    .from("personas")
    .update({ foto_path: null })
    .eq("id", personaId);

  if (updateError) {
    return { ok: false, error: traducirErrorPersona(updateError) };
  }

  revalidatePath("/entrenador");
  revalidatePath("/admin/padron");
  revalidatePath("/admin/sired-pendientes");

  return {
    ok: true,
    data: {
      persona_id: personaId,
      foto_path: null,
      foto_url: null,
    },
  };
}
