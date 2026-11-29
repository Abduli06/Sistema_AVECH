import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import type { EstadoUsuario, RolSistema } from "@/lib/supabase/auth";

interface PerfilMinimo {
  rol: RolSistema;
  estado: EstadoUsuario;
}

function redirectWithCookies(
  url: URL,
  sourceResponse: NextResponse
): NextResponse {
  const redirectResponse = NextResponse.redirect(url);
  sourceResponse.cookies.getAll().forEach((cookie) => {
    redirectResponse.cookies.set(cookie);
  });
  return redirectResponse;
}

export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({
    request,
  });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          );
          supabaseResponse = NextResponse.next({
            request,
          });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  // Refresca el token de sesión si está expirado y valida el usuario en Supabase Auth
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { pathname } = request.nextUrl;
  const isAdminRoute = pathname === "/admin" || pathname.startsWith("/admin/");
  const isEntrenadorRoute =
    pathname === "/entrenador" || pathname.startsWith("/entrenador/");
  const isAuthRoute = pathname === "/login" || pathname === "/registro";

  // Rutas protegidas sin sesión -> /login
  if ((isAdminRoute || isEntrenadorRoute) && !user) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/login";
    loginUrl.searchParams.set("next", pathname);
    return redirectWithCookies(loginUrl, supabaseResponse);
  }

  // Si hay usuario y accede a rutas protegidas o de autenticación, validar perfil/rol/estado
  if (user && (isAdminRoute || isEntrenadorRoute || isAuthRoute)) {
    const { data: perfil } = await supabase
      .from("perfiles_usuario")
      .select("rol, estado")
      .eq("id", user.id)
      .single<PerfilMinimo>();

    // Cuenta suspendida o sin perfil válido
    if (!perfil || perfil.estado === "SUSPENDIDO") {
      if (isAdminRoute || isEntrenadorRoute) {
        const loginUrl = request.nextUrl.clone();
        loginUrl.pathname = "/login";
        loginUrl.search = "?error=cuenta_suspendida";
        return redirectWithCookies(loginUrl, supabaseResponse);
      }
      return supabaseResponse;
    }

    // Protección estricta de /admin/*
    if (isAdminRoute && perfil.rol !== "ADMIN") {
      const targetUrl = request.nextUrl.clone();
      targetUrl.pathname =
        perfil.rol === "ENTRENADOR" ? "/entrenador" : "/login";
      targetUrl.search = "";
      return redirectWithCookies(targetUrl, supabaseResponse);
    }

    // Protección estricta de /entrenador/*
    if (isEntrenadorRoute && perfil.rol !== "ENTRENADOR") {
      const targetUrl = request.nextUrl.clone();
      targetUrl.pathname = perfil.rol === "ADMIN" ? "/admin" : "/login";
      targetUrl.search = "";
      return redirectWithCookies(targetUrl, supabaseResponse);
    }

    // Si ya está autenticado y activo, evitar mostrar /login o /registro
    if (isAuthRoute) {
      const targetUrl = request.nextUrl.clone();
      targetUrl.pathname = perfil.rol === "ADMIN" ? "/admin" : "/entrenador";
      targetUrl.search = "";
      return redirectWithCookies(targetUrl, supabaseResponse);
    }
  }

  return supabaseResponse;
}
