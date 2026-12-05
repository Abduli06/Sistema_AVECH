"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ArrowLeftRight,
  LayoutDashboard,
  LogOut,
  Menu,
  SearchCheck,
  ShieldCheck,
  UserCheck,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { logoutAction } from "@/lib/actions/auth";
import type { PerfilUsuario } from "@/lib/supabase/auth";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

interface NavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
}

const ENTRENADOR_NAV_ITEMS: NavItem[] = [
  { label: "Inicio", href: "/entrenador", icon: LayoutDashboard },
  {
    label: "Buscar / Registrar Persona",
    href: "/entrenador/personas",
    icon: SearchCheck,
  },
];

interface EntrenadorShellProps {
  perfil: PerfilUsuario;
  children: React.ReactNode;
}

export function EntrenadorShell({ perfil, children }: EntrenadorShellProps) {
  const pathname = usePathname();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const esAdmin = perfil.rol === "ADMIN";

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMobileMenuOpen(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [mobileMenuOpen]);

  const isRouteActive = (href: string) => {
    if (href === "/entrenador") {
      return pathname === "/entrenador";
    }
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  const renderSidebarContent = (onNavigate?: () => void) => (
    <div className="flex h-full flex-col bg-slate-900 text-slate-100">
      <div className="flex h-16 items-center justify-between border-b border-slate-800 px-4">
        <Link
          href="/entrenador"
          onClick={onNavigate}
          className="flex items-center gap-2.5"
        >
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-600 text-white">
            <UserCheck className="h-5 w-5" />
          </div>
          <div className="leading-tight">
            <p className="text-sm font-bold tracking-tight text-white">
              A.V.E.CH.
            </p>
            <p className="text-[11px] text-slate-400">Portal Entrenador</p>
          </div>
        </Link>

        {onNavigate && (
          <button
            type="button"
            onClick={onNavigate}
            aria-label="Cerrar menú de navegación"
            className="inline-flex h-11 w-11 items-center justify-center rounded-lg text-slate-300 hover:bg-slate-800 hover:text-white lg:hidden"
          >
            <X className="h-5 w-5" />
          </button>
        )}
      </div>

      <nav
        aria-label="Navegación principal del portal entrenador"
        className="flex-1 space-y-1 overflow-y-auto px-3 py-4"
      >
        {ENTRENADOR_NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = isRouteActive(item.href);

          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={onNavigate}
              className={cn(
                "flex min-h-11 items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
                active
                  ? "bg-emerald-600 text-white shadow-xs"
                  : "text-slate-300 hover:bg-slate-800 hover:text-white"
              )}
            >
              <Icon
                className={cn(
                  "h-5 w-5 shrink-0",
                  active ? "text-white" : "text-slate-400"
                )}
              />
              <span>{item.label}</span>
            </Link>
          );
        })}

        {esAdmin && (
          <div className="pt-3 mt-3 border-t border-slate-800">
            <Link
              href="/admin"
              onClick={onNavigate}
              className="flex min-h-11 items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-sky-300 transition-colors hover:bg-slate-800 hover:text-sky-200"
            >
              <ArrowLeftRight className="h-5 w-5 shrink-0 text-sky-400" />
              <span>Volver al Panel Admin</span>
            </Link>
          </div>
        )}
      </nav>

      <div className="border-t border-slate-800 p-4 space-y-3">
        <div className="rounded-lg bg-slate-800/70 p-3">
          <div className="flex items-center justify-between gap-2">
            <p className="truncate text-sm font-semibold text-white">
              {perfil.nombre_completo}
            </p>
            <Badge
              className={cn(
                "shrink-0",
                esAdmin
                  ? "bg-sky-500/20 text-sky-200"
                  : "bg-emerald-500/20 text-emerald-200"
              )}
            >
              {perfil.rol}
            </Badge>
          </div>
          <p className="mt-0.5 truncate text-xs text-slate-400">
            {perfil.correo}
          </p>
        </div>

        <form action={logoutAction}>
          <Button
            type="submit"
            variant="outline"
            className="min-h-11 w-full justify-center border-slate-700 bg-transparent text-slate-200 hover:bg-slate-800 hover:text-white"
          >
            <LogOut className="h-4 w-4" />
            Cerrar sesión
          </Button>
        </form>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Sidebar fijo en escritorio */}
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:flex lg:w-64 lg:flex-col">
        {renderSidebarContent()}
      </aside>

      {/* Barra superior móvil */}
      <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-slate-200 bg-white px-4 shadow-xs lg:hidden">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            aria-label="Abrir menú de navegación"
            aria-expanded={mobileMenuOpen}
            className="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100"
          >
            <Menu className="h-5 w-5" />
          </button>
          <div className="leading-tight">
            <p className="text-sm font-bold text-slate-900">A.V.E.CH.</p>
            <p className="text-xs text-slate-500">Portal Entrenador</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {esAdmin && (
            <Link
              href="/admin"
              className="inline-flex h-11 items-center gap-1.5 rounded-lg border border-sky-200 bg-sky-50 px-3 text-xs font-semibold text-sky-700 hover:bg-sky-100"
            >
              <ShieldCheck className="h-4 w-4" />
              <span>Admin</span>
            </Link>
          )}
          <Badge variant={esAdmin ? "default" : "success"}>{perfil.rol}</Badge>
        </div>
      </header>

      {/* Drawer / Sheet móvil */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 flex lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Menú de navegación"
        >
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-[1px]"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative z-10 flex w-72 max-w-[85vw] flex-col shadow-xl">
            {renderSidebarContent(() => setMobileMenuOpen(false))}
          </div>
        </div>
      )}

      {/* Área principal de contenido */}
      <div className="flex min-h-screen flex-col lg:pl-64">
        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8">{children}</main>
      </div>
    </div>
  );
}
