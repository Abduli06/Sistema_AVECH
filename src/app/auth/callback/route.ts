import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

const DEFAULT_NEXT_PATH = "/actualizar-contrasena";
const INVALID_LINK_PATH = "/recuperar-contrasena?error=enlace_invalido";

/**
 * Sanitiza el parámetro `next` para prevenir ataques de Open Redirect.
 * Solo permite rutas internas que comiencen con `/` (no `//`), sin `\`
 * ni esquemas (`http:`, `https:`, `javascript:`, etc.).
 */
function sanitizarRutaInterna(rawNext: string | null): string {
  if (!rawNext) {
    return DEFAULT_NEXT_PATH;
  }

  const candidate = rawNext.trim();

  if (
    !candidate.startsWith("/") ||
    candidate.startsWith("//") ||
    candidate.includes("\\") ||
    /[\u0000-\u001F\u007F]/.test(candidate)
  ) {
    return DEFAULT_NEXT_PATH;
  }

  // Bloquea cualquier esquema en la ruta (http:, https:, javascript:, data:, etc.)
  const pathWithoutQueryOrHash = candidate.split(/[?#]/, 1)[0] ?? "";
  if (
    pathWithoutQueryOrHash.includes(":") ||
    /^(?:https?|javascript|data|vbscript|file):/i.test(candidate)
  ) {
    return DEFAULT_NEXT_PATH;
  }

  try {
    const parsed = new URL(candidate, "https://avech.internal");
    if (
      parsed.origin !== "https://avech.internal" ||
      !parsed.pathname.startsWith("/") ||
      parsed.pathname.startsWith("//")
    ) {
      return DEFAULT_NEXT_PATH;
    }

    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return DEFAULT_NEXT_PATH;
  }
}

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const code = searchParams.get("code");
  const safeNext = sanitizarRutaInterna(searchParams.get("next"));

  if (!code) {
    return NextResponse.redirect(new URL(INVALID_LINK_PATH, request.url));
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.exchangeCodeForSession(code);

  if (error) {
    return NextResponse.redirect(new URL(INVALID_LINK_PATH, request.url));
  }

  return NextResponse.redirect(new URL(safeNext, request.url));
}
