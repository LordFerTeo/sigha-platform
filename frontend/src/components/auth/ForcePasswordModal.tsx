"use client";

import React, { useState } from "react";
import { AlertCircle, Check, KeyRound, Lock, ShieldCheck, X } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { evaluarFortalezaClave, validarClaveFuerte } from "@/lib/validators";
import { FormField } from "@/components/ui/FormField";

interface ForcePasswordModalProps {
  obligatorio: boolean;
  nombreUsuario: string;
  onSuccess: () => void;
  onCancel?: () => void;
}

export function ForcePasswordModal({
  obligatorio,
  nombreUsuario,
  onSuccess,
  onCancel,
}: ForcePasswordModalProps) {
  const [actual, setActual] = useState("");
  const [nueva, setNueva] = useState("");
  const [confirmar, setConfirmar] = useState("");
  const [errores, setErrores] = useState<Record<string, string | null>>({});
  const [errorGeneral, setErrorGeneral] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);

  const fortaleza = evaluarFortalezaClave(nueva);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorGeneral(null);

    const errs: Record<string, string | null> = {
      actual: actual ? null : "Ingresa tu contraseña actual o temporal.",
      nueva: validarClaveFuerte(nueva),
      confirmar:
        confirmar !== nueva
          ? "Las contraseñas no coinciden."
          : confirmar
          ? null
          : "Confirma tu nueva contraseña.",
    };
    if (!errs.nueva && actual && nueva === actual) {
      errs.nueva = "La nueva contraseña debe ser diferente a la actual.";
    }
    setErrores(errs);
    if (Object.values(errs).some(Boolean)) return;

    setGuardando(true);
    try {
      await apiFetch("/auth/cambiar-clave", {
        method: "POST",
        body: JSON.stringify({
          password_actual: actual,
          password_nueva: nueva,
        }),
      });
      onSuccess();
    } catch (err: any) {
      setErrorGeneral(err.message || "No se pudo actualizar la contraseña.");
    } finally {
      setGuardando(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white shadow-2xl overflow-hidden">
        <div className="flex items-start justify-between border-b border-slate-100 bg-slate-50 px-6 py-5">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-600 text-white shadow-sm">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                {obligatorio ? "Actualización obligatoria de contraseña" : "Cambiar contraseña"}
              </h2>
              <p className="text-xs text-slate-500">
                {obligatorio
                  ? `Hola ${nombreUsuario}, define tu clave personal para continuar.`
                  : "Refuerza la seguridad de tu cuenta institucional."}
              </p>
            </div>
          </div>
          {!obligatorio && onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <form onSubmit={handleSubmit} noValidate className="p-6 space-y-4">
          {errorGeneral && (
            <div className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-3 text-xs font-medium text-red-700">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{errorGeneral}</span>
            </div>
          )}

          <FormField
            label={obligatorio ? "Contraseña temporal recibida" : "Contraseña actual"}
            name="password_actual"
            type="password"
            value={actual}
            onChange={(v) => {
              setActual(v);
              setErrores((p) => ({ ...p, actual: null }));
            }}
            placeholder="Ingresa tu contraseña actual"
            icon={<KeyRound className="h-4 w-4" />}
            error={errores.actual}
            autoComplete="current-password"
          />

          <FormField
            label="Nueva contraseña personal"
            name="password_nueva"
            type="password"
            value={nueva}
            onChange={(v) => {
              setNueva(v);
              setErrores((p) => ({ ...p, nueva: null }));
            }}
            placeholder="Mínimo 8 caracteres"
            icon={<Lock className="h-4 w-4" />}
            error={errores.nueva}
            autoComplete="new-password"
          />

          {nueva.length > 0 && (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-slate-600">Seguridad de la clave</span>
                <span className="font-semibold text-slate-800">{fortaleza.etiqueta}</span>
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {[1, 2, 3, 4].map((lvl) => (
                  <div
                    key={lvl}
                    className={`h-1.5 rounded-full transition-all ${
                      fortaleza.score >= lvl ? fortaleza.colorBarra : "bg-slate-200"
                    }`}
                  />
                ))}
              </div>
              <div className="grid grid-cols-2 gap-1 pt-1 text-[11px]">
                {[
                  { ok: fortaleza.checks.minLen, txt: "8+ caracteres" },
                  { ok: fortaleza.checks.upper, txt: "Una mayúscula" },
                  { ok: fortaleza.checks.lower, txt: "Una minúscula" },
                  { ok: fortaleza.checks.number, txt: "Un número" },
                ].map((item) => (
                  <div
                    key={item.txt}
                    className={`flex items-center gap-1 ${
                      item.ok ? "text-emerald-700 font-medium" : "text-slate-400"
                    }`}
                  >
                    <Check className="h-3 w-3" />
                    <span>{item.txt}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <FormField
            label="Confirmar nueva contraseña"
            name="password_confirmar"
            type="password"
            value={confirmar}
            onChange={(v) => {
              setConfirmar(v);
              setErrores((p) => ({ ...p, confirmar: null }));
            }}
            placeholder="Repite tu nueva contraseña"
            icon={<Lock className="h-4 w-4" />}
            error={errores.confirmar}
            autoComplete="new-password"
          />

          <div className="flex items-center justify-end gap-2.5 pt-2">
            {!obligatorio && onCancel && (
              <button
                type="button"
                onClick={onCancel}
                className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition"
              >
                Cancelar
              </button>
            )}
            <button
              type="submit"
              disabled={guardando}
              className="w-full sm:w-auto flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-700 disabled:opacity-60 transition"
            >
              {guardando ? "Guardando..." : "Guardar contraseña"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
