"use client";

import React, { useState } from "react";
import {
  Calendar,
  Check,
  Edit3,
  KeyRound,
  Palette,
  Pipette,
  ShieldCheck,
  Trash2,
  UserCheck,
  X,
} from "lucide-react";
import { apiFetch } from "@/lib/api";
import { soloDigitos, validarCedulaEC, validarCorreo } from "@/lib/validators";
import { Carrera, Coordinador, Institucion, Periodo, UsuarioSesion } from "@/types/sigha";
import { FormField } from "@/components/ui/FormField";
import { ConfirmModal } from "@/components/ui/ConfirmModal";

const PALETA_MARCA = [
  "#1e40af",
  "#0f766e",
  "#4338ca",
  "#9f1239",
  "#0f172a",
  "#b45309",
];

interface AdminPanelProps {
  usuario: UsuarioSesion;
  periodos: Periodo[];
  carreras: Carrera[];
  coordinadores: Coordinador[];
  totalDocentes?: number;
  totalEspacios?: number;
  onRefresh: () => Promise<void>;
  onUpdateInstitucion: (inst: Institucion) => void;
  onSuccess: (msg: string) => void;
  onError: (msg: string) => void;
  onShowTempPassword: (info: { titulo: string; nombre: string; correo: string; clave: string }) => void;
}

export function AdminPanel({
  usuario,
  periodos,
  carreras,
  coordinadores,
  totalDocentes = 0,
  totalEspacios = 0,
  onRefresh,
  onUpdateInstitucion,
  onSuccess,
  onError,
  onShowTempPassword,
}: AdminPanelProps) {
  const color = usuario.institucion?.color_primario || "#1e40af";
  const [guardando, setGuardando] = useState(false);

  // Confirmación global de borrado
  const [confirmDel, setConfirmDel] = useState<{
    titulo: string;
    desc: string;
    url: string;
  } | null>(null);

  // Identidad Institucional
  const [formInst, setFormInst] = useState({
    nombre: usuario.institucion?.nombre || "",
    siglas: usuario.institucion?.siglas || "",
    subtitulo: usuario.institucion?.subtitulo || "",
    color_primario: usuario.institucion?.color_primario || "#1e40af",
  });
  const [errInst, setErrInst] = useState<Record<string, string | null>>({});

  // Periodos
  const [formPer, setFormPer] = useState({ codigo: "", estado: "PLANIFICACION" });
  const [errPer, setErrPer] = useState<string | null>(null);
  const [confirmCerrarPeriodo, setConfirmCerrarPeriodo] = useState<Periodo | null>(null);

  // Carreras (Crear / Editar)
  const [editCarId, setEditCarId] = useState<number | null>(null);
  const [formCar, setFormCar] = useState({ codigo: "", nombre: "" });
  const [errCar, setErrCar] = useState<Record<string, string | null>>({});

  // Coordinadores (Crear / Editar)
  const [editCoordId, setEditCoordId] = useState<number | null>(null);
  const [formCoord, setFormCoord] = useState({
    cedula: "",
    nombres: "",
    correo: "",
    carreras_ids: carreras[0] ? [carreras[0].id] : ([] as number[]),
  });
  const [errCoord, setErrCoord] = useState<Record<string, string | null>>({});

  const periodosActivos = periodos.filter((p) => p.estado === "ACTIVO").length;

  const guardarIdentidad = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string | null> = {
      nombre: formInst.nombre.trim().length < 4 ? "Mínimo 4 caracteres." : null,
      siglas: formInst.siglas.trim().length < 2 ? "Mínimo 2 caracteres." : null,
    };
    setErrInst(errs);
    if (Object.values(errs).some(Boolean)) return;

    setGuardando(true);
    try {
      const res = await apiFetch<{ mensaje: string; institucion: Institucion }>("/admin/institucion", {
        method: "PATCH",
        body: JSON.stringify(formInst),
      });
      onUpdateInstitucion(res.institucion);
      onSuccess(res.mensaje);
    } catch (err: any) {
      onError(err.message);
    } finally {
      setGuardando(false);
    }
  };

  const crearPeriodo = async (e: React.FormEvent) => {
    e.preventDefault();
    const codPer = formPer.codigo.trim().toUpperCase();
    if (!/^\d{4}-[A-Z0-9]{1,10}$/.test(codPer)) {
      setErrPer("Usa el formato AAAA-N (ej. 2027-2, 2028-1, 2027-P1).");
      return;
    }
    setErrPer(null);
    setGuardando(true);
    try {
      const res = await apiFetch<{ mensaje: string }>("/admin/periodos", {
        method: "POST",
        body: JSON.stringify(formPer),
      });
      onSuccess(res.mensaje);
      setFormPer({ codigo: "", estado: "PLANIFICACION" });
      await onRefresh();
    } catch (err: any) {
      onError(err.message);
    } finally {
      setGuardando(false);
    }
  };

  const aplicarCambioEstadoPeriodo = async (id: number, estado: string) => {
    setGuardando(true);
    try {
      const res = await apiFetch<{ mensaje: string }>(`/admin/periodos/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ estado }),
      });
      setConfirmCerrarPeriodo(null);
      onSuccess(res.mensaje);
      await onRefresh();
    } catch (err: any) {
      setConfirmCerrarPeriodo(null);
      onError(err.message);
    } finally {
      setGuardando(false);
    }
  };

  const cambiarEstadoPeriodo = (p: Periodo, estadoNuevo: string) => {
    if (estadoNuevo === p.estado) return;
    if (estadoNuevo === "CERRADO") {
      setConfirmCerrarPeriodo(p);
      return;
    }
    aplicarCambioEstadoPeriodo(p.id, estadoNuevo);
  };

  const guardarCarrera = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string | null> = {
      codigo: !/^[A-Z0-9-]{2,15}$/.test(formCar.codigo.trim().toUpperCase())
        ? "Usa 2–15 caracteres alfanuméricos sin espacios (ej. TI, IA)."
        : null,
      nombre: formCar.nombre.trim().length < 3 ? "Nombre mínimo 3 caracteres." : null,
    };
    setErrCar(errs);
    if (Object.values(errs).some(Boolean)) return;

    setGuardando(true);
    try {
      const res = await apiFetch<{ mensaje: string }>(
        editCarId ? `/admin/carreras/${editCarId}` : "/admin/carreras",
        {
          method: editCarId ? "PUT" : "POST",
          body: JSON.stringify(formCar),
        }
      );
      onSuccess(res.mensaje);
      setEditCarId(null);
      setFormCar({ codigo: "", nombre: "" });
      await onRefresh();
    } catch (err: any) {
      onError(err.message);
    } finally {
      setGuardando(false);
    }
  };

  const guardarCoordinador = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string | null> = {
      cedula: validarCedulaEC(formCoord.cedula),
      nombres: formCoord.nombres.trim().length < 5 ? "Nombres completos (mín. 5)." : null,
      correo: validarCorreo(formCoord.correo),
      carreras: formCoord.carreras_ids.length === 0 ? "Selecciona al menos una carrera." : null,
    };
    setErrCoord(errs);
    if (Object.values(errs).some(Boolean)) return;

    setGuardando(true);
    try {
      const payload = {
        cedula: formCoord.cedula.trim(),
        nombres: formCoord.nombres.trim(),
        correo: formCoord.correo.trim().toLowerCase(),
        carreras_ids: formCoord.carreras_ids,
      };
      if (editCoordId) {
        const res = await apiFetch<{ mensaje: string }>(`/admin/coordinadores/${editCoordId}`, {
          method: "PUT",
          body: JSON.stringify(payload),
        });
        onSuccess(res.mensaje);
        setEditCoordId(null);
      } else {
        const res = await apiFetch<{ mensaje: string; clave_temporal?: string }>("/admin/coordinadores", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        onSuccess(res.mensaje);
        if (res.clave_temporal) {
          onShowTempPassword({
            titulo: "Coordinador creado",
            nombre: payload.nombres,
            correo: payload.correo,
            clave: res.clave_temporal,
          });
        }
      }
      setFormCoord({
        cedula: "",
        nombres: "",
        correo: "",
        carreras_ids: carreras[0] ? [carreras[0].id] : [],
      });
      await onRefresh();
    } catch (err: any) {
      onError(err.message);
    } finally {
      setGuardando(false);
    }
  };

  const resetearClaveCoord = async (c: Coordinador) => {
    try {
      const res = await apiFetch<{ mensaje: string; clave_temporal: string }>(
        `/admin/usuarios/${c.id}/reset-clave`,
        { method: "POST" }
      );
      onSuccess(res.mensaje);
      onShowTempPassword({
        titulo: "Clave de coordinador restablecida",
        nombre: c.nombres,
        correo: c.correo,
        clave: res.clave_temporal,
      });
    } catch (err: any) {
      onError(err.message);
    }
  };

  const ejecutarBorrado = async () => {
    if (!confirmDel) return;
    setGuardando(true);
    try {
      const res = await apiFetch<{ mensaje: string }>(confirmDel.url, { method: "DELETE" });
      setConfirmDel(null);
      onSuccess(res.mensaje);
      await onRefresh();
    } catch (err: any) {
      onError(err.message);
      setConfirmDel(null);
    } finally {
      setGuardando(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* KPIs ejecutivos de la institución */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            Carreras activas
          </p>
          <p className="mt-1 text-2xl font-bold text-slate-900">{carreras.length}</p>
          <p className="text-[11px] text-slate-400">Gestión multi-carrera</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            Periodos académicos
          </p>
          <p className="mt-1 text-2xl font-bold text-slate-900">{periodos.length}</p>
          <p className="text-[11px] text-emerald-700 font-medium">
            {periodosActivos} en estado ACTIVO
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            Coordinadores
          </p>
          <p className="mt-1 text-2xl font-bold text-slate-900">{coordinadores.length}</p>
          <p className="text-[11px] text-slate-400">Responsables académicos</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            Capacidad registrada
          </p>
          <p className="mt-1 text-2xl font-bold text-slate-900">
            {totalDocentes}
            <span className="text-sm font-medium text-slate-400"> doc · {totalEspacios} esp.</span>
          </p>
          <p className="text-[11px] text-slate-400">Planta docente e infraestructura</p>
        </div>
      </div>

      {/* Identidad Institucional */}
      <form
        onSubmit={guardarIdentidad}
        noValidate
        className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div
              className="flex h-9 w-9 items-center justify-center rounded-xl text-white transition-colors"
              style={{ backgroundColor: formInst.color_primario }}
            >
              <Palette className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">Identidad Institucional</h3>
              <p className="text-xs text-slate-500">
                Personaliza el nombre, siglas y color corporativo reflejados en el panel, acceso, Excel y reportes PDF.
              </p>
            </div>
          </div>
          <span
            className="rounded-lg px-2.5 py-1 text-[11px] font-bold text-white"
            style={{ backgroundColor: formInst.color_primario }}
          >
            Vista previa: {formInst.siglas || "SIGHA"}
          </span>
        </div>

        <div className="grid md:grid-cols-3 gap-4">
          <div className="md:col-span-2">
            <FormField
              label="Nombre oficial de la institución"
              value={formInst.nombre}
              onChange={(v) => {
                setFormInst((p) => ({ ...p, nombre: v }));
                setErrInst((p) => ({ ...p, nombre: null }));
              }}
              error={errInst.nombre}
            />
          </div>
          <FormField
            label="Siglas"
            value={formInst.siglas}
            maxLength={20}
            onChange={(v) => {
              setFormInst((p) => ({ ...p, siglas: v.toUpperCase().replace(/[^A-Z0-9-]/g, "") }));
              setErrInst((p) => ({ ...p, siglas: null }));
            }}
            error={errInst.siglas}
          />
        </div>

        <div className="grid md:grid-cols-3 gap-4 items-end">
          <div className="md:col-span-2">
            <FormField
              label="Subtítulo en reportes y acceso"
              value={formInst.subtitulo}
              onChange={(v) => setFormInst((p) => ({ ...p, subtitulo: v }))}
            />
          </div>
          <div className="space-y-1.5">
            <span className="block text-xs font-semibold uppercase tracking-wide text-slate-600">
              Color corporativo ({formInst.color_primario.toUpperCase()})
            </span>
            <div className="flex flex-wrap items-center gap-2">
              {PALETA_MARCA.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => setFormInst((p) => ({ ...p, color_primario: hex }))}
                  style={{ backgroundColor: hex }}
                  className={`flex h-8 w-8 items-center justify-center rounded-lg text-white cursor-pointer transition ${
                    formInst.color_primario.toLowerCase() === hex
                      ? "ring-2 ring-offset-2 ring-slate-900 scale-105"
                      : "opacity-80 hover:opacity-100"
                  }`}
                >
                  {formInst.color_primario.toLowerCase() === hex && <Check className="h-3.5 w-3.5" />}
                </button>
              ))}
              <label
                title="Elegir cualquier color hexadecimal"
                className="flex h-8 px-2.5 items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-50 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <Pipette className="h-3.5 w-3.5" />
                <span>Otro</span>
                <input
                  type="color"
                  value={formInst.color_primario}
                  onChange={(e) => setFormInst((p) => ({ ...p, color_primario: e.target.value }))}
                  className="sr-only"
                />
              </label>
            </div>
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={guardando}
            style={{ backgroundColor: formInst.color_primario }}
            className="rounded-xl px-5 py-2.5 text-xs font-bold text-white shadow-xs hover:opacity-95 disabled:opacity-60 cursor-pointer"
          >
            Aplicar identidad institucional
          </button>
        </div>
      </form>

      {/* Carreras + Periodos */}
      <div className="grid lg:grid-cols-2 gap-6">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-blue-600" />
              {editCarId ? "Editar carrera" : "Carreras de la Institución"}
            </h3>
            {editCarId && (
              <button
                type="button"
                onClick={() => {
                  setEditCarId(null);
                  setFormCar({ codigo: "", nombre: "" });
                  setErrCar({});
                }}
                className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" /> Cancelar
              </button>
            )}
          </div>

          <form onSubmit={guardarCarrera} noValidate className="grid grid-cols-3 gap-2.5 items-start">
            <FormField
              label="Código"
              value={formCar.codigo}
              maxLength={15}
              onChange={(v) => {
                setFormCar((p) => ({ ...p, codigo: v.toUpperCase().replace(/[^A-Z0-9-]/g, "") }));
                setErrCar((p) => ({ ...p, codigo: null }));
              }}
              placeholder="IA"
              error={errCar.codigo}
            />
            <div className="col-span-2">
              <FormField
                label="Nombre de carrera"
                value={formCar.nombre}
                onChange={(v) => {
                  setFormCar((p) => ({ ...p, nombre: v }));
                  setErrCar((p) => ({ ...p, nombre: null }));
                }}
                placeholder="Ingeniería en Inteligencia Artificial"
                error={errCar.nombre}
              />
            </div>
            <button
              type="submit"
              disabled={guardando}
              style={{ backgroundColor: color }}
              className="col-span-3 rounded-xl py-2 text-xs font-bold text-white hover:opacity-95 cursor-pointer"
            >
              {editCarId ? "Guardar cambios de carrera" : "Registrar carrera"}
            </button>
          </form>

          <div className="space-y-2 pt-2">
            {carreras.map((c) => (
              <div
                key={c.id}
                className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs"
              >
                <div>
                  <span className="font-bold text-slate-900">{c.codigo}</span>
                  <span className="text-slate-600"> — {c.nombre}</span>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    title="Editar carrera"
                    onClick={() => {
                      setEditCarId(c.id);
                      setFormCar({ codigo: c.codigo, nombre: c.nombre });
                      setErrCar({});
                    }}
                    className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-200/70 hover:text-slate-900 cursor-pointer"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    title="Eliminar carrera"
                    onClick={() =>
                      setConfirmDel({
                        titulo: "Eliminar carrera",
                        desc: `¿Seguro que deseas eliminar la carrera ${c.nombre}? Solo es posible si no tiene asignaturas ni paralelos.`,
                        url: `/admin/carreras/${c.id}`,
                      })
                    }
                    className="rounded-lg p-1.5 text-red-500 hover:bg-red-50 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
          <div>
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Calendar className="h-4 w-4 text-blue-600" />
              Periodos Académicos
            </h3>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Solo puede existir un periodo ACTIVO a la vez. Los periodos CERRADOS pasan a modo auditoría (solo lectura).
            </p>
          </div>
          <form onSubmit={crearPeriodo} noValidate className="grid grid-cols-3 gap-2.5 items-end">
            <div className="col-span-2">
              <FormField
                label="Nuevo periodo"
                value={formPer.codigo}
                maxLength={20}
                onChange={(v) => {
                  setFormPer((p) => ({ ...p, codigo: v.toUpperCase().replace(/[^A-Z0-9-]/g, "") }));
                  setErrPer(null);
                }}
                placeholder="Ej. 2027-2"
                error={errPer}
              />
            </div>
            <button
              type="submit"
              disabled={guardando}
              style={{ backgroundColor: color }}
              className="rounded-xl py-2.5 text-xs font-bold text-white hover:opacity-95 cursor-pointer"
            >
              Crear periodo
            </button>
          </form>

          <div className="space-y-2 pt-1 text-xs">
            {periodos.map((p) => (
              <div
                key={p.id}
                className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5"
              >
                <div className="flex items-center gap-2">
                  <span
                    className={`h-2 w-2 rounded-full ${
                      p.estado === "ACTIVO"
                        ? "bg-emerald-500"
                        : p.estado === "PLANIFICACION"
                        ? "bg-amber-500"
                        : "bg-slate-400"
                    }`}
                  />
                  <span className="font-bold text-slate-900">{p.codigo}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <select
                    value={p.estado}
                    onChange={(e) => cambiarEstadoPeriodo(p, e.target.value)}
                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-800 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100"
                  >
                    <option value="PLANIFICACION">PLANIFICACION</option>
                    <option value="ACTIVO">ACTIVO</option>
                    <option value="CERRADO">CERRADO</option>
                  </select>
                  <button
                    type="button"
                    title="Eliminar periodo vacío"
                    onClick={() =>
                      setConfirmDel({
                        titulo: "Eliminar periodo académico",
                        desc: `¿Seguro que deseas eliminar el periodo ${p.codigo}? Solo es posible si no tiene paralelos ni horarios creados.`,
                        url: `/admin/periodos/${p.id}`,
                      })
                    }
                    className="rounded-lg p-1.5 text-red-500 hover:bg-red-50 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Coordinadores Multi-Carrera */}
      <div className="grid lg:grid-cols-12 gap-6">
        <form
          onSubmit={guardarCoordinador}
          noValidate
          className="lg:col-span-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3.5 h-fit"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <UserCheck className="h-4 w-4 text-blue-600" />
              {editCoordId ? "Editar Coordinador" : "Crear Coordinador Multi-Carrera"}
            </h3>
            {editCoordId && (
              <button
                type="button"
                onClick={() => {
                  setEditCoordId(null);
                  setFormCoord({
                    cedula: "",
                    nombres: "",
                    correo: "",
                    carreras_ids: carreras[0] ? [carreras[0].id] : [],
                  });
                  setErrCoord({});
                }}
                className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" /> Cancelar
              </button>
            )}
          </div>

          <FormField
            label="Cédula ecuatoriana"
            value={formCoord.cedula}
            inputMode="numeric"
            maxLength={10}
            onChange={(v) => {
              setFormCoord((p) => ({ ...p, cedula: soloDigitos(v, 10) }));
              setErrCoord((p) => ({ ...p, cedula: null }));
            }}
            placeholder="10 dígitos (Módulo 10)"
            error={errCoord.cedula}
          />
          <FormField
            label="Nombres completos"
            value={formCoord.nombres}
            onChange={(v) => {
              setFormCoord((p) => ({ ...p, nombres: v }));
              setErrCoord((p) => ({ ...p, nombres: null }));
            }}
            placeholder="Ej. Mgtr. Elena Cedeño"
            error={errCoord.nombres}
          />
          <FormField
            label="Correo institucional"
            type="email"
            value={formCoord.correo}
            onChange={(v) => {
              setFormCoord((p) => ({ ...p, correo: v.trim() }));
              setErrCoord((p) => ({ ...p, correo: null }));
            }}
            placeholder="ecedeno@institucion.edu.ec"
            error={errCoord.correo}
          />
          <div className="space-y-1.5">
            <span className="block text-xs font-semibold uppercase tracking-wide text-slate-600">
              Carreras asignadas
            </span>
            <div className="flex flex-wrap gap-2">
              {carreras.map((c) => {
                const checked = formCoord.carreras_ids.includes(c.id);
                return (
                  <label
                    key={c.id}
                    className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                      checked
                        ? "border-blue-600 bg-blue-50 text-blue-800"
                        : "border-slate-200 bg-slate-50 text-slate-600"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) => {
                        const ids = e.target.checked
                          ? [...formCoord.carreras_ids, c.id]
                          : formCoord.carreras_ids.filter((id) => id !== c.id);
                        setFormCoord((p) => ({ ...p, carreras_ids: ids }));
                        setErrCoord((p) => ({ ...p, carreras: null }));
                      }}
                    />
                    {c.codigo}
                  </label>
                );
              })}
            </div>
            {errCoord.carreras && (
              <p className="text-xs font-medium text-red-600">{errCoord.carreras}</p>
            )}
          </div>
          <button
            type="submit"
            disabled={guardando}
            style={{ backgroundColor: color }}
            className="w-full rounded-xl py-2.5 text-xs font-bold text-white shadow-xs hover:opacity-95 cursor-pointer"
          >
            {editCoordId ? "Guardar cambios del coordinador" : "Crear coordinador y generar clave"}
          </button>
        </form>

        <div className="lg:col-span-7 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
          <h3 className="text-sm font-bold text-slate-900">
            Coordinadores Activos ({coordinadores.length})
          </h3>
          <div className="space-y-2.5">
            {coordinadores.length === 0 && (
              <p className="text-xs text-slate-400">No hay coordinadores registrados aún.</p>
            )}
            {coordinadores.map((c) => (
              <div
                key={c.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <p className="font-bold text-slate-900">{c.nombres}</p>
                    {c.debe_cambiar_clave && (
                      <span className="rounded-md bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                        Clave temporal
                      </span>
                    )}
                  </div>
                  <p className="text-slate-500">
                    {c.correo} · CI {c.cedula}
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="rounded-lg bg-blue-100 px-2.5 py-1 font-bold text-blue-800">
                    {c.carreras.join(", ") || "Sin carreras"}
                  </span>
                  <button
                    type="button"
                    title="Editar coordinador y carreras"
                    onClick={() => {
                      setEditCoordId(c.id);
                      setFormCoord({
                        cedula: c.cedula,
                        nombres: c.nombres,
                        correo: c.correo,
                        carreras_ids:
                          c.carreras_ids && c.carreras_ids.length > 0
                            ? c.carreras_ids
                            : carreras
                                .filter((car) => c.carreras.includes(car.codigo))
                                .map((car) => car.id),
                      });
                      setErrCoord({});
                    }}
                    className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-200/70 hover:text-slate-900 cursor-pointer"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => resetearClaveCoord(c)}
                    title="Restablecer clave temporal"
                    className="rounded-lg p-1.5 text-amber-600 hover:bg-amber-100 cursor-pointer"
                  >
                    <KeyRound className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    title="Eliminar coordinador"
                    onClick={() =>
                      setConfirmDel({
                        titulo: "Eliminar coordinador",
                        desc: `¿Seguro que deseas eliminar a ${c.nombres}? Perderá acceso inmediato a la plataforma.`,
                        url: `/admin/coordinadores/${c.id}`,
                      })
                    }
                    className="rounded-lg p-1.5 text-red-500 hover:bg-red-50 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <ConfirmModal
        open={Boolean(confirmCerrarPeriodo)}
        title={`Cerrar periodo ${confirmCerrarPeriodo?.codigo || ""}`}
        description="Al cerrar este periodo pasará a modo auditoría (solo lectura). Se podrán consultar y exportar reportes Excel/PDF, pero no se permitirán cambios en horarios, paralelos, cargas ni disponibilidad."
        confirmLabel="Cerrar periodo"
        danger={false}
        loading={guardando}
        onConfirm={() =>
          confirmCerrarPeriodo && aplicarCambioEstadoPeriodo(confirmCerrarPeriodo.id, "CERRADO")
        }
        onCancel={() => setConfirmCerrarPeriodo(null)}
      />

      <ConfirmModal
        open={Boolean(confirmDel)}
        title={confirmDel?.titulo || ""}
        description={confirmDel?.desc || ""}
        confirmLabel="Eliminar"
        loading={guardando}
        onConfirm={ejecutarBorrado}
        onCancel={() => setConfirmDel(null)}
      />
    </div>
  );
}
