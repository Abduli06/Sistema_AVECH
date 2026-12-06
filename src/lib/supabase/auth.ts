import { redirect } from "next/navigation";
import type { User } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";

export type RolSistema = "ADMIN" | "ENTRENADOR";
export type EstadoUsuario = "ACTIVO" | "SUSPENDIDO";

export interface PerfilUsuario {
  id: string;
  nombre_completo: string;
  correo: string;
  telefono: string | null;
  rol: RolSistema;
  estado: EstadoUsuario;
  created_at: string;
  updated_at: string;
}

export interface SessionWithProfile {
  user: User | null;
  perfil: PerfilUsuario | null;
}

/**
 * Obtiene el usuario autenticado (validado en servidor con getUser)
 * junto con su perfil en public.perfiles_usuario.
 */
export async function getCurrentUserProfile(): Promise<SessionWithProfile> {
  const supabase = await createClient();

  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return { user: null, perfil: null };
  }

  const { data: perfil, error: perfilError } = await supabase
    .from("perfiles_usuario")
    .select(
      "id, nombre_completo, correo, telefono, rol, estado, created_at, updated_at"
    )
    .eq("id", user.id)
    .single<PerfilUsuario>();

  if (perfilError || !perfil) {
    return { user, perfil: null };
  }

  return { user, perfil };
}

/**
 * Exige sesión activa con rol ADMIN y estado ACTIVO.
 * Redirige automáticamente si no cumple los requisitos.
 */
export async function requireAdmin(): Promise<{
  user: User;
  perfil: PerfilUsuario;
}> {
  const { user, perfil } = await getCurrentUserProfile();

  if (!user) {
    redirect("/login");
  }

  if (!perfil || perfil.estado === "SUSPENDIDO") {
    redirect("/login?error=cuenta_suspendida");
  }

  if (perfil.rol !== "ADMIN") {
    redirect("/entrenador");
  }

  return { user, perfil };
}

/**
 * Exige sesión activa con rol ENTRENADOR y estado ACTIVO.
 * Redirige automáticamente a /admin si es ADMIN, o a /login si no cumple.
 */
export async function requireEntrenador(): Promise<{
  user: User;
  perfil: PerfilUsuario;
}> {
  const { user, perfil } = await getCurrentUserProfile();

  if (!user) {
    redirect("/login");
  }

  if (!perfil || perfil.estado === "SUSPENDIDO") {
    redirect("/login?error=cuenta_suspendida");
  }

  if (perfil.rol === "ADMIN") {
    redirect("/admin");
  }

  if (perfil.rol !== "ENTRENADOR") {
    redirect("/login");
  }

  return { user, perfil };
}

/**
 * Exige sesión activa con estado ACTIVO para usuarios ENTRENADOR o ADMIN.
 * Redirige automáticamente si no hay sesión o la cuenta está suspendida.
 */
export async function requireAuthenticatedActive(): Promise<{
  user: User;
  perfil: PerfilUsuario;
}> {
  const { user, perfil } = await getCurrentUserProfile();

  if (!user) {
    redirect("/login");
  }

  if (!perfil || perfil.estado === "SUSPENDIDO") {
    redirect("/login?error=cuenta_suspendida");
  }

  if (perfil.rol !== "ENTRENADOR" && perfil.rol !== "ADMIN") {
    redirect("/login");
  }

  return { user, perfil };
}
