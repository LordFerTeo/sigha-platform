"use client";

import React from "react";
import {
  Calendar,
  CalendarRange,
  Clock,
  KeyRound,
  LogOut,
  ShieldCheck,
  Sliders,
  X,
} from "lucide-react";
import { Periodo, UsuarioSesion } from "@/types/sigha";

export type PestanaApp = "tablero" | "disponibilidad" | "parametrizacion" | "admin";

interface AppSidebarProps {
  usuario: UsuarioSesion;
  pestana: PestanaApp;
  onChangePestana: (p: PestanaApp) => void;
  periodos: Periodo[];
  periodoId: number;
  onChangePeriodo: (id: number) => void;
  onOpenChangePassword: () => void;
  onLogout: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export function AppSidebar({
  usuario,
  pestana,
  onChangePestana,
  periodos,
  periodoId,
  onChangePeriodo,
  onOpenChangePassword,
  onLogout,
  mobileOpen,
  onCloseMobile,
}: AppSidebarProps) {
  const color = usuario.institucion?.color_primario || "#1e40af";

  const navItems: { id: PestanaApp; label: string; icon: React.ReactNode; visible: boolean }[] = [
    {
      id: "tablero",
      label: usuario.rol === "DOCENTE" ? "Mi Horario" : "Tablero de Horarios",
      icon: <Calendar className="h-4 w-4" />,
      visible: true,
    },
    {
      id: "disponibilidad",
      label: usuario.rol === "DOCENTE" ? "Mi Disponibilidad" : "Disponibilidad Docente",
      icon: <Clock className="h-4 w-4" />,
      visible: true,
    },
    {
      id: "parametrizacion",
      label: "Parametrización y Excel",
      icon: <Sliders className="h-4 w-4" />,
      visible: usuario.rol !== "DOCENTE",
    },
    {
      id: "admin",
      label: "Administración e Identidad",
      icon: <ShieldCheck className="h-4 w-4" />,
      visible: usuario.rol === "ADMIN",
    },
  ];

  const contenido = (
    <div className="flex h-full flex-col bg-slate-950 text-slate-100">
      {/* Brand header */}
      <div className="flex items-center justify-between border-b border-slate-800/80 px-5 py-4">
        <div className="flex items-center gap-3 min-w-0">
          <div
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white shadow-md"
            style={{ backgroundColor: color }}
          >
            <CalendarRange className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="font-bold text-sm tracking-tight text-white">SIGHA</span>
              <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-semibold text-slate-300">
                {usuario.institucion?.siglas || "CLOUD"}
              </span>
            </div>
            <p className="truncate text-[11px] text-slate-400">
              {usuario.institucion?.nombre || "Plataforma Académica"}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onCloseMobile}
          className="lg:hidden rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Periodo activo */}
      <div className="px-4 pt-4 pb-2">
        <label className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
          Periodo Académico
        </label>
        <select
          value={periodoId}
          onChange={(e) => onChangePeriodo(Number(e.target.value))}
          className="w-full rounded-xl border border-slate-800 bg-slate-900 px-3 py-2 text-xs font-semibold text-white focus:border-blue-500 focus:outline-none"
        >
          {periodos.map((p) => (
            <option key={p.id} value={p.id} className="bg-slate-900">
              {p.codigo} — {p.estado}
            </option>
          ))}
        </select>
      </div>

      {/* Navegación */}
      <nav className="flex-1 space-y-1 px-3 py-3 overflow-y-auto">
        <p className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
          Módulos
        </p>
        {navItems
          .filter((i) => i.visible)
          .map((item) => {
            const activo = pestana === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onChangePestana(item.id);
                  onCloseMobile();
                }}
                style={activo ? { backgroundColor: color } : undefined}
                className={`w-full flex items-center gap-3 rounded-xl px-3 py-2.5 text-xs font-semibold transition cursor-pointer ${
                  activo
                    ? "text-white shadow-sm"
                    : "text-slate-400 hover:bg-slate-900 hover:text-white"
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            );
          })}
      </nav>

      {/* Perfil y acciones de cuenta */}
      <div className="border-t border-slate-800/80 px-4 pt-4 pb-12 lg:pb-12 space-y-3">
        <div className="rounded-xl bg-slate-900/90 border border-slate-800 p-3">
          <div className="flex items-center justify-between gap-2">
            <p className="truncate text-xs font-bold text-white">{usuario.nombres}</p>
            <span className="shrink-0 rounded-md bg-white/10 px-1.5 py-0.5 text-[10px] font-bold text-blue-300">
              {usuario.rol}
            </span>
          </div>
          <p className="truncate text-[11px] text-slate-400 mt-0.5">{usuario.correo}</p>
          {usuario.rol === "COORDINADOR" && usuario.carreras && usuario.carreras.length > 0 && (
            <div className="mt-2 flex flex-wrap items-center gap-1">
              <span className="text-[10px] text-slate-500">Carreras:</span>
              {usuario.carreras.map((c) => (
                <span
                  key={c.id}
                  className="rounded bg-blue-500/20 px-1.5 py-0.5 text-[10px] font-bold text-blue-300 border border-blue-500/30"
                >
                  {c.codigo}
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={onOpenChangePassword}
            className="flex items-center justify-center gap-1.5 rounded-xl border border-slate-800 bg-slate-900 px-2.5 py-2 text-[11px] font-semibold text-slate-300 hover:bg-slate-800 hover:text-white transition cursor-pointer"
          >
            <KeyRound className="h-3.5 w-3.5" />
            <span>Mi Clave</span>
          </button>
          <button
            type="button"
            onClick={onLogout}
            className="flex items-center justify-center gap-1.5 rounded-xl border border-red-900/60 bg-red-950/40 px-2.5 py-2 text-[11px] font-semibold text-red-300 hover:bg-red-900/60 hover:text-white transition cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Salir</span>
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:block lg:w-68 no-print">
        {contenido}
      </aside>
      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden no-print">
          <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs" onClick={onCloseMobile} />
          <div className="relative z-10 w-72 max-w-[85vw]">{contenido}</div>
        </div>
      )}
    </>
  );
}
