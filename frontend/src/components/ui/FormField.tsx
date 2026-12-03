"use client";

import React, { useState } from "react";
import { AlertCircle, AlertTriangle, Eye, EyeOff } from "lucide-react";

interface FormFieldProps {
  label: string;
  name?: string;
  type?: "text" | "email" | "password" | "number";
  value: string | number;
  onChange: (value: string) => void;
  placeholder?: string;
  error?: string | null;
  hint?: string;
  maxLength?: number;
  inputMode?: "text" | "numeric" | "email";
  icon?: React.ReactNode;
  disabled?: boolean;
  autoComplete?: string;
}

export function FormField({
  label,
  name,
  type = "text",
  value,
  onChange,
  placeholder,
  error,
  hint,
  maxLength,
  inputMode,
  icon,
  disabled,
  autoComplete,
}: FormFieldProps) {
  const [verClave, setVerClave] = useState(false);
  const [capsLock, setCapsLock] = useState(false);
  const esPassword = type === "password";
  const tipoReal = esPassword ? (verClave ? "text" : "password") : type;

  const verificarCaps = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (esPassword && typeof e.getModifierState === "function") {
      setCapsLock(e.getModifierState("CapsLock"));
    }
  };

  return (
    <div className="space-y-1.5">
      <label
        htmlFor={name}
        className="block text-xs font-semibold uppercase tracking-wide text-slate-600"
      >
        {label}
      </label>
      <div className="relative">
        {icon && (
          <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-slate-400">
            {icon}
          </div>
        )}
        <input
          id={name}
          name={name}
          type={tipoReal}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyUp={verificarCaps}
          onKeyDown={verificarCaps}
          onBlur={() => setCapsLock(false)}
          placeholder={placeholder}
          maxLength={maxLength}
          inputMode={inputMode}
          disabled={disabled}
          autoComplete={autoComplete}
          className={`w-full rounded-xl border bg-white py-2.5 text-sm text-slate-900 placeholder:text-slate-400 transition focus:outline-none focus:ring-2 ${
            icon ? "pl-10" : "pl-3.5"
          } ${esPassword ? "pr-11" : "pr-3.5"} ${
            error
              ? "border-red-400 focus:border-red-500 focus:ring-red-100"
              : "border-slate-300 focus:border-blue-600 focus:ring-blue-100"
          } disabled:bg-slate-100 disabled:text-slate-500`}
        />
        {esPassword && (
          <button
            type="button"
            tabIndex={-1}
            onClick={() => setVerClave((prev) => !prev)}
            className="absolute inset-y-0 right-0 flex items-center pr-3.5 text-slate-400 hover:text-slate-700 transition cursor-pointer"
            aria-label={verClave ? "Ocultar contraseña" : "Mostrar contraseña"}
          >
            {verClave ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
        )}
      </div>
      {capsLock && !error && (
        <p className="flex items-center gap-1.5 text-xs font-medium text-amber-600">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
          <span>Bloq Mayús está activado.</span>
        </p>
      )}
      {error ? (
        <p className="flex items-center gap-1.5 text-xs font-medium text-red-600">
          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
          <span>{error}</span>
        </p>
      ) : hint ? (
        <p className="text-xs text-slate-500">{hint}</p>
      ) : null}
    </div>
  );
}
