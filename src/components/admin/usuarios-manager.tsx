"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Loader2,
  Mail,
  Phone,
  Search,
  Shield,
  ShieldAlert,
  UserCheck,
  UserX,
  Users,
  X,
} from "lucide-react";
import { toast } from "sonner";
import type {
  EstadoUsuario,
  PerfilUsuario,
  RolSistema,
} from "@/lib/supabase/auth";
import {
  cambiarEstadoUsuarioAction,
  cambiarRolUsuarioAction,
} from "@/lib/actions/usuarios";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface UsuariosManagerProps {
  usuariosIniciales: PerfilUsuario[];
  currentUserId: string;
  errorCarga: string | null;
}

function normalizarTexto(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

export function UsuariosManager({
  usuariosIniciales,
  currentUserId,
  errorCarga,
}: UsuariosManagerProps) {
  const router = useRouter();
  const [usuarios, setUsuarios] = useState<PerfilUsuario[]>(usuariosIniciales);
  const [busqueda, setBusqueda] = useState("");
  const [filtroRol, setFiltroRol] = useState<"TODOS" | RolSistema>("TODOS");
  const [filtroEstado, setFiltroEstado] = useState<"TODOS" | EstadoUsuario>(
    "TODOS"
  );
  const [procesandoRolIds, setProcesandoRolIds] = useState<
    Record<string, boolean>
  >({});
  const [procesandoEstadoIds, setProcesandoEstadoIds] = useState<
    Record<string, boolean>
  >({});

  const resumen = useMemo(() => {
    let admins = 0;
    let entrenadores = 0;
    let suspendidos = 0;

    for (const u of usuarios) {
      if (u.rol === "ADMIN") admins += 1;
      else entrenadores += 1;
      if (u.estado === "SUSPENDIDO") suspendidos += 1;
    }

    return {
      total: usuarios.length,
      admins,
      entrenadores,
      suspendidos,
    };
  }, [usuarios]);

  const usuariosFiltrados = useMemo(() => {
    const q = normalizarTexto(busqueda);

    return usuarios.filter((u) => {
      if (filtroRol !== "TODOS" && u.rol !== filtroRol) return false;
      if (filtroEstado !== "TODOS" && u.estado !== filtroEstado) return false;

      if (!q) return true;

      return (
        normalizarTexto(u.nombre_completo).includes(q) ||
        normalizarTexto(u.correo).includes(q) ||
        normalizarTexto(u.telefono ?? "").includes(q)
      );
    });
  }, [usuarios, busqueda, filtroRol, filtroEstado]);

  const handleCambiarRol = async (
    usuario: PerfilUsuario,
    nuevoRol: RolSistema
  ) => {
    if (usuario.rol === nuevoRol) return;

    if (usuario.id === currentUserId && nuevoRol !== "ADMIN") {
      toast.error(
        "Por seguridad, no puedes quitarte tu propio rol de Administrador."
      );
      return;
    }

    setProcesandoRolIds((prev) => ({ ...prev, [usuario.id]: true }));
    try {
      const res = await cambiarRolUsuarioAction({
        usuario_id: usuario.id,
        rol: nuevoRol,
      });

      if (!res.ok || !res.data) {
        toast.error(res.error ?? "No se pudo actualizar el rol del usuario.");
        return;
      }

      setUsuarios((prev) =>
        prev.map((item) => (item.id === usuario.id ? res.data! : item))
      );
      toast.success(
        `Rol de ${usuario.nombre_completo} actualizado a ${nuevoRol}.`
      );
      router.refresh();
    } catch {
      toast.error("Ocurrió un error de conexión al actualizar el rol.");
    } finally {
      setProcesandoRolIds((prev) => {
        const next = { ...prev };
        delete next[usuario.id];
        return next;
      });
    }
  };

  const handleCambiarEstado = async (
    usuario: PerfilUsuario,
    nuevoEstado: EstadoUsuario
  ) => {
    if (usuario.estado === nuevoEstado) return;

    if (usuario.id === currentUserId && nuevoEstado !== "ACTIVO") {
      toast.error(
        "Por seguridad, no puedes desactivar o suspender tu propia cuenta."
      );
      return;
    }

    setProcesandoEstadoIds((prev) => ({ ...prev, [usuario.id]: true }));
    try {
      const res = await cambiarEstadoUsuarioAction({
        usuario_id: usuario.id,
        estado: nuevoEstado,
      });

      if (!res.ok || !res.data) {
        toast.error(
          res.error ?? "No se pudo actualizar el estado de la cuenta."
        );
        return;
      }

      setUsuarios((prev) =>
        prev.map((item) => (item.id === usuario.id ? res.data! : item))
      );
      toast.success(
        nuevoEstado === "ACTIVO"
          ? `Acceso activado para ${usuario.nombre_completo}.`
          : `Acceso suspendido para ${usuario.nombre_completo}.`
      );
      router.refresh();
    } catch {
      toast.error("Ocurrió un error de conexión al actualizar el estado.");
    } finally {
      setProcesandoEstadoIds((prev) => {
        const next = { ...prev };
        delete next[usuario.id];
        return next;
      });
    }
  };

  const limpiarFiltros = () => {
    setBusqueda("");
    setFiltroRol("TODOS");
    setFiltroEstado("TODOS");
  };

  const hayFiltrosActivos =
    busqueda.trim().length > 0 ||
    filtroRol !== "TODOS" ||
    filtroEstado !== "TODOS";

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Gestión de Usuarios y Roles
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Administra los permisos de acceso (`ADMIN` / `ENTRENADOR`) y el
            estado de cada cuenta registrada en A.V.E.CH.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="default">{resumen.admins} Admin</Badge>
          <Badge variant="secondary">
            {resumen.entrenadores} Entrenadores
          </Badge>
          {resumen.suspendidos > 0 && (
            <Badge variant="destructive">
              {resumen.suspendidos} Suspendidos
            </Badge>
          )}
        </div>
      </div>

      {errorCarga && (
        <div
          role="alert"
          className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900"
        >
          {errorCarga}
        </div>
      )}

      <Card>
        <CardHeader className="pb-4">
          <CardTitle className="text-base">Buscar y filtrar usuarios</CardTitle>
          <CardDescription>
            Filtra por nombre, correo, rol del sistema o estado de acceso.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
            <div className="space-y-1.5 md:col-span-5">
              <Label htmlFor="busqueda-usuarios">
                Buscar por nombre o correo
              </Label>
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <Input
                  id="busqueda-usuarios"
                  type="search"
                  value={busqueda}
                  onChange={(e) => setBusqueda(e.target.value)}
                  placeholder="Ej. Juan Pérez o correo@ejemplo.com..."
                  className="pl-9"
                />
              </div>
            </div>

            <div className="space-y-1.5 md:col-span-3">
              <Label htmlFor="filtro-rol-usuarios">Rol</Label>
              <select
                id="filtro-rol-usuarios"
                value={filtroRol}
                onChange={(e) =>
                  setFiltroRol(e.target.value as "TODOS" | RolSistema)
                }
                className="flex min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600 focus-visible:ring-offset-1"
              >
                <option value="TODOS">Todos los roles</option>
                <option value="ADMIN">Administrador (ADMIN)</option>
                <option value="ENTRENADOR">Entrenador (ENTRENADOR)</option>
              </select>
            </div>

            <div className="space-y-1.5 md:col-span-2">
              <Label htmlFor="filtro-estado-usuarios">Estado</Label>
              <select
                id="filtro-estado-usuarios"
                value={filtroEstado}
                onChange={(e) =>
                  setFiltroEstado(e.target.value as "TODOS" | EstadoUsuario)
                }
                className="flex min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600 focus-visible:ring-offset-1"
              >
                <option value="TODOS">Todos</option>
                <option value="ACTIVO">Activos</option>
                <option value="SUSPENDIDO">Suspendidos</option>
              </select>
            </div>

            <div className="flex items-end md:col-span-2">
              <Button
                type="button"
                variant="outline"
                onClick={limpiarFiltros}
                disabled={!hayFiltrosActivos}
                className="w-full"
              >
                <X className="h-4 w-4" />
                Limpiar
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {usuariosFiltrados.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-10 text-center">
            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-500">
              <Users className="h-6 w-6" />
            </div>
            <h2 className="text-base font-semibold text-slate-900">
              No se encontraron usuarios
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Ajusta los filtros de búsqueda para ver otras cuentas registradas.
            </p>
            {hayFiltrosActivos && (
              <Button
                type="button"
                variant="outline"
                onClick={limpiarFiltros}
                className="mt-4"
              >
                Limpiar filtros
              </Button>
            )}
          </CardContent>
        </Card>
      ) : (
        <>
          {/* Vista móvil (< 768px): Tarjetas apiladas */}
          <div className="space-y-3 md:hidden">
            {usuariosFiltrados.map((usuario) => {
              const esCuentaPropia = usuario.id === currentUserId;
              const cargandoRol = Boolean(procesandoRolIds[usuario.id]);
              const cargandoEstado = Boolean(procesandoEstadoIds[usuario.id]);
              const estaActivo = usuario.estado === "ACTIVO";

              return (
                <Card key={usuario.id}>
                  <CardContent className="space-y-3 p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="font-semibold text-slate-900">
                            {usuario.nombre_completo}
                          </p>
                          {esCuentaPropia && (
                            <Badge variant="default">Tú</Badge>
                          )}
                        </div>
                        <p className="mt-0.5 flex items-center gap-1.5 truncate text-xs text-slate-600">
                          <Mail className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                          <span className="truncate">{usuario.correo}</span>
                        </p>
                        {usuario.telefono && (
                          <p className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-500">
                            <Phone className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                            <span>{usuario.telefono}</span>
                          </p>
                        )}
                      </div>
                      <Badge
                        variant={estaActivo ? "success" : "destructive"}
                        className="shrink-0"
                      >
                        {estaActivo ? "ACTIVO" : "SUSPENDIDO"}
                      </Badge>
                    </div>

                    {esCuentaPropia ? (
                      <div className="flex items-center gap-2 rounded-lg border border-sky-200 bg-sky-50 px-3 py-2.5 text-xs text-sky-900">
                        <ShieldAlert className="h-4 w-4 shrink-0 text-sky-700" />
                        <span>
                          Tu cuenta actual de Administrador está protegida
                          contra cambios de rol o suspensión propia.
                        </span>
                      </div>
                    ) : (
                      <div className="space-y-2.5 pt-1">
                        <div className="space-y-1">
                          <Label
                            htmlFor={`rol-mobile-${usuario.id}`}
                            className="text-xs"
                          >
                            Rol en el sistema
                          </Label>
                          <div className="relative">
                            <select
                              id={`rol-mobile-${usuario.id}`}
                              value={usuario.rol}
                              disabled={cargandoRol || cargandoEstado}
                              onChange={(e) =>
                                void handleCambiarRol(
                                  usuario,
                                  e.target.value as RolSistema
                                )
                              }
                              className="flex min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600 disabled:opacity-50"
                            >
                              <option value="ENTRENADOR">ENTRENADOR</option>
                              <option value="ADMIN">ADMIN</option>
                            </select>
                          </div>
                        </div>

                        <Button
                          type="button"
                          variant={estaActivo ? "destructive" : "default"}
                          disabled={cargandoEstado || cargandoRol}
                          onClick={() =>
                            void handleCambiarEstado(
                              usuario,
                              estaActivo ? "SUSPENDIDO" : "ACTIVO"
                            )
                          }
                          className="w-full"
                        >
                          {cargandoEstado ? (
                            <>
                              <Loader2 className="h-4 w-4 animate-spin" />
                              Actualizando...
                            </>
                          ) : estaActivo ? (
                            <>
                              <UserX className="h-4 w-4" />
                              Suspender acceso
                            </>
                          ) : (
                            <>
                              <UserCheck className="h-4 w-4" />
                              Activar acceso
                            </>
                          )}
                        </Button>
                      </div>
                    )}
                  </CardContent>
                </Card>
              );
            })}
          </div>

          {/* Vista escritorio (>= 768px): Tabla limpia */}
          <Card className="hidden md:block">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-600">
                    <th className="px-4 py-3">Usuario</th>
                    <th className="px-4 py-3">Contacto</th>
                    <th className="px-4 py-3">Estado</th>
                    <th className="w-52 px-4 py-3">Rol</th>
                    <th className="w-48 px-4 py-3 text-right">Acceso</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {usuariosFiltrados.map((usuario) => {
                    const esCuentaPropia = usuario.id === currentUserId;
                    const cargandoRol = Boolean(procesandoRolIds[usuario.id]);
                    const cargandoEstado = Boolean(
                      procesandoEstadoIds[usuario.id]
                    );
                    const estaActivo = usuario.estado === "ACTIVO";

                    return (
                      <tr
                        key={usuario.id}
                        className="transition-colors hover:bg-slate-50/70"
                      >
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-slate-900">
                              {usuario.nombre_completo}
                            </span>
                            {esCuentaPropia && (
                              <Badge variant="default">Tú</Badge>
                            )}
                          </div>
                          <p className="mt-0.5 font-mono text-[11px] text-slate-400">
                            {usuario.id.slice(0, 8)}...
                          </p>
                        </td>

                        <td className="px-4 py-3 text-xs text-slate-600">
                          <p className="font-medium text-slate-800">
                            {usuario.correo}
                          </p>
                          {usuario.telefono && (
                            <p className="mt-0.5 text-slate-500">
                              {usuario.telefono}
                            </p>
                          )}
                        </td>

                        <td className="px-4 py-3">
                          <Badge
                            variant={estaActivo ? "success" : "destructive"}
                          >
                            {estaActivo ? "ACTIVO" : "SUSPENDIDO"}
                          </Badge>
                        </td>

                        <td className="px-4 py-3">
                          {esCuentaPropia ? (
                            <div className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600">
                              <Shield className="h-4 w-4 text-sky-600" />
                              <span>ADMIN (protegido)</span>
                            </div>
                          ) : (
                            <div className="flex items-center gap-2">
                              <select
                                aria-label={`Rol de ${usuario.nombre_completo}`}
                                value={usuario.rol}
                                disabled={cargandoRol || cargandoEstado}
                                onChange={(e) =>
                                  void handleCambiarRol(
                                    usuario,
                                    e.target.value as RolSistema
                                  )
                                }
                                className="flex min-h-10 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600 disabled:opacity-50"
                              >
                                <option value="ENTRENADOR">ENTRENADOR</option>
                                <option value="ADMIN">ADMIN</option>
                              </select>
                              {cargandoRol && (
                                <Loader2 className="h-4 w-4 shrink-0 animate-spin text-sky-600" />
                              )}
                            </div>
                          )}
                        </td>

                        <td className="px-4 py-3 text-right">
                          {esCuentaPropia ? (
                            <span className="text-xs text-slate-400">
                              Sesión actual
                            </span>
                          ) : (
                            <Button
                              type="button"
                              size="sm"
                              variant={estaActivo ? "outline" : "default"}
                              disabled={cargandoEstado || cargandoRol}
                              onClick={() =>
                                void handleCambiarEstado(
                                  usuario,
                                  estaActivo ? "SUSPENDIDO" : "ACTIVO"
                                )
                              }
                              className={
                                estaActivo
                                  ? "border-red-200 text-red-700 hover:bg-red-50 hover:text-red-800"
                                  : undefined
                              }
                            >
                              {cargandoEstado ? (
                                <Loader2 className="h-4 w-4 animate-spin" />
                              ) : estaActivo ? (
                                <UserX className="h-4 w-4" />
                              ) : (
                                <UserCheck className="h-4 w-4" />
                              )}
                              {estaActivo ? "Suspender" : "Activar"}
                            </Button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}
    </div>
  );
}
