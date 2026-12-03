"use client";

import React, { useState } from "react";
import { Check, Copy, KeyRound, ShieldAlert, X } from "lucide-react";

interface TempPasswordModalProps {
  info: {
    titulo: string;
    nombre: string;
    correo: string;
    clave: string;
  } | null;
  onClose: () => void;
}

export function TempPasswordModal({ info, onClose }: TempPasswordModalProps) {
  const [copiado, setCopiado] = useState(false);

  if (!info) return null;

  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(info.clave);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2000);
    } catch {
      // Fallback silencioso
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-4 no-print">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-600 text-white">
              <KeyRound className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">{info.titulo}</h3>
              <p className="text-xs text-slate-500">Credencial temporal de primer acceso</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs space-y-1">
            <p className="text-slate-500">
              Usuario: <strong className="text-slate-900">{info.nombre}</strong>
            </p>
            <p className="text-slate-500">
              Correo: <strong className="text-slate-900">{info.correo}</strong>
            </p>
          </div>

          <div className="space-y-1.5">
            <span className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Contraseña temporal generada
            </span>
            <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3">
              <code className="font-mono text-base font-bold tracking-wider text-emerald-950">
                {info.clave}
              </code>
              <button
                type="button"
                onClick={copiar}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 transition cursor-pointer"
              >
                {copiado ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copiado ? "Copiada" : "Copiar"}</span>
              </button>
            </div>
          </div>

          <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
            <ShieldAlert className="h-4 w-4 shrink-0 text-amber-600 mt-0.5" />
            <span>
              Entrega esta clave al usuario. Al iniciar sesión por primera vez, SIGHA le exigirá definir su contraseña personal definitiva.
            </span>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-full rounded-xl bg-slate-900 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 transition cursor-pointer"
          >
            Entendido
          </button>
        </div>
      </div>
    </div>
  );
}
