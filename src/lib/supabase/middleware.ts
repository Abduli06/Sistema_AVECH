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
  const { pathname } = request.nextUrl;

  // Permitir el callback PKCE sin interferir en el intercambio de código por sesión
  if (pathname === "/auth/callback") {
    return NextResponse.next({ request });
  }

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

  const isAdminRoute = pathname === "/admin" || pathname.startsWith("/admin/");
  const isEntrenadorRoute =
    pathname === "/entrenador" || pathname.startsWith("/entrenador/");
  const isAuthRoute = pathname === "/login" || pathname === "/registro";
  const isRecuperarRoute = pathname === "/recuperar-contrasena";
  const isActualizarPasswordRoute = pathname === "/actualizar-contrasena";

  // Permitir /recuperar-contrasena sin bucles de redirección
  if (isRecuperarRoute) {
    return supabaseResponse;
  }

  // /actualizar-contrasena exige sesión autenticada válida (proveniente de PKCE)
  if (isActualizarPasswordRoute && !user) {
    const recuperarUrl = request.nextUrl.clone();
    recuperarUrl.pathname = "/recuperar-contrasena";
    recuperarUrl.search = "?error=enlace_invalido";
    return redirectWithCookies(recuperarUrl, supabaseResponse);
  }

  // Rutas protegidas sin sesión -> /login
  if ((isAdminRoute || isEntrenadorRoute) && !user) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/login";
    loginUrl.searchParams.set("next", pathname);
    return redirectWithCookies(loginUrl, supabaseResponse);
  }

  // Si hay usuario y accede a rutas protegidas, de autenticación o cambio de contraseña, validar perfil/rol/estado
  if (
    user &&
    (isAdminRoute ||
      isEntrenadorRoute ||
      isAuthRoute ||
      isActualizarPasswordRoute)
  ) {
    const { data: perfil } = await supabase
      .from("perfiles_usuario")
      .select("rol, estado")
      .eq("id", user.id)
      .single<PerfilMinimo>();

    // Cuenta suspendida o sin perfil válido
    if (!perfil || perfil.estado === "SUSPENDIDO") {
      if (isAdminRoute || isEntrenadorRoute || isActualizarPasswordRoute) {
        await supabase.auth.signOut();
        const loginUrl = request.nextUrl.clone();
        loginUrl.pathname = "/login";
        loginUrl.search = "?error=cuenta_suspendida";
        return redirectWithCookies(loginUrl, supabaseResponse);
      }
      return supabaseResponse;
    }

    // Usuario autenticado y activo puede completar /actualizar-contrasena sin redirección
    if (isActualizarPasswordRoute) {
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

    // Redirección estricta de la ruta retirada /entrenador/personas (Modelo A)
    const isEntrenadorPersonasRoute =
      pathname === "/entrenador/personas" ||
      pathname.startsWith("/entrenador/personas/");
    if (isEntrenadorPersonasRoute) {
      const targetUrl = request.nextUrl.clone();
      targetUrl.pathname =
        perfil.rol === "ADMIN" ? "/admin/padron" : "/entrenador";
      targetUrl.search = "";
      return redirectWithCookies(targetUrl, supabaseResponse);
    }

    // Protección estricta de /entrenador/* (exclusivo para ENTRENADOR activo)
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
