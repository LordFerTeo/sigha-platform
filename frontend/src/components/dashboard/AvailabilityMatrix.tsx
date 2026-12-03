"use client";

import React, { useState } from "react";
import {
  AlertTriangle,
  Ban,
  BookOpen,
  CheckCircle2,
  Clock,
  Moon,
  RotateCcw,
  Sun,
} from "lucide-react";
import { apiFetch } from "@/lib/api";
import {
  Asignacion,
  BloqueHorario,
  Docente,
  Franja,
  Indisponibilidad,
  UsuarioSesion,
} from "@/types/sigha";
import { DIAS, HORAS_LISTA } from "@/components/dashboard/ScheduleBoard";

const MOTIVOS_RAPIDOS = [
  "Gestión académica / Tutorías",
  "Investigación / Vinculación",
  "Reunión de comisión",
  "Clases en otra facultad / sede",
  "Restricción personal",
];

interface AvailabilityMatrixProps {
  usuario: UsuarioSesion;
  periodoId: number;
  periodoCerrado?: boolean;
  docentes: Docente[];
  franjas: Franja[];
  asignaciones: Asignacion[];
  bloques: BloqueHorario[];
  indisponibilidades: Indisponibilidad[];
  onIrAlTablero?: () => void;
  onRefresh: () => Promise<void>;
  onSuccess: (msg: string) => void;
  onError: (msg: string) => void;
}

export function AvailabilityMatrix({
  usuario,
  periodoId,
  periodoCerrado = false,
  docentes,
  franjas,
  asignaciones,
  bloques,
  indisponibilidades,
  onIrAlTablero,
  onRefresh,
  onSuccess,
  onError,
}: AvailabilityMatrixProps) {
  const esDocente = usuario.rol === "DOCENTE";
  const [docenteSel, setDocenteSel] = useState<number>(
    esDocente ? usuario.id : docentes[0]?.id || 0
  );
  const [motivo, setMotivo] = useState(MOTIVOS_RAPIDOS[0]);
  const [procesando, setProcesando] = useState<string | null>(null);

  const docenteEfectivo = esDocente
    ? usuario.id
    : docentes.some((d) => d.id === docenteSel)
    ? docenteSel
    : docentes[0]?.id || 0;

  const docenteObj = docentes.find((d) => d.id === docenteEfectivo);

  // Métricas del docente seleccionado
  const indispDoc = indisponibilidades.filter((i) => i.docente_id === docenteEfectivo);
  const franjasBloqueadasSet = new Set(indispDoc.map((i) => i.franja_id));
  const totalFranjas = franjas.length;
  const totalBloqueadas = indispDoc.length;
  const horasDisponibles = Math.max(0, (totalFranjas - totalBloqueadas) * 2);

  const asigDocente = asignaciones.filter((a) => a.docente_id === docenteEfectivo);
  const horasCargaAsignada = asigDocente.reduce((acc, a) => acc + a.horas_semanales, 0);
  const horasMatRequeridas = asigDocente
    .filter((a) => !a.paralelo_texto.includes("VESPERTINA"))
    .reduce((acc, a) => acc + a.horas_semanales, 0);
  const horasVespRequeridas = asigDocente
    .filter((a) => a.paralelo_texto.includes("VESPERTINA"))
    .reduce((acc, a) => acc + a.horas_semanales, 0);

  const bloquesDocente = bloques.filter((b) => b.docente_id === docenteEfectivo);
  const conflictosActivos = bloquesDocente.filter((b) => franjasBloqueadasSet.has(b.franja_id));

  // Franjas por jornada para botones masivos y viabilidad real por jornada
  const franjasMatutina = franjas.filter((f) => f.jornada === "MATUTINA");
  const franjasVespertina = franjas.filter((f) => f.jornada === "VESPERTINA");
  const todaMatutinaBloqueada =
    franjasMatutina.length > 0 && franjasMatutina.every((f) => franjasBloqueadasSet.has(f.id));
  const todaVespertinaBloqueada =
    franjasVespertina.length > 0 && franjasVespertina.every((f) => franjasBloqueadasSet.has(f.id));

  const horasMatDisponibles =
    franjasMatutina.filter((f) => !franjasBloqueadasSet.has(f.id)).length * 2;
  const horasVespDisponibles =
    franjasVespertina.filter((f) => !franjasBloqueadasSet.has(f.id)).length * 2;

  const deficitMat = Math.max(0, horasMatRequeridas - horasMatDisponibles);
  const deficitVesp = Math.max(0, horasVespRequeridas - horasVespDisponibles);
  const esViable = deficitMat === 0 && deficitVesp === 0 && horasDisponibles >= horasCargaAsignada;

  const detalleDeficit = [
    deficitMat > 0 ? `${deficitMat}h en MATUTINA` : null,
    deficitVesp > 0 ? `${deficitVesp}h en VESPERTINA` : null,
  ]
    .filter(Boolean)
    .join(" y ");

  const toggleFranja = async (franjaId: number) => {
    if (!docenteEfectivo || periodoCerrado) return;
    setProcesando(`f-${franjaId}`);
    try {
      const data = await apiFetch<{ mensaje: string }>("/docentes/disponibilidad/toggle", {
        method: "POST",
        body: JSON.stringify({
          periodo_id: periodoId,
          docente_id: docenteEfectivo,
          franja_id: franjaId,
          motivo: motivo.trim() || "No disponible / Gestión",
        }),
      });
      onSuccess(data.mensaje);
      await onRefresh();
    } catch (err: any) {
      onError(err.message);
    } finally {
      setProcesando(null);
    }
  };

  const aplicarLote = async (franjasIds: number[], bloquear: boolean, keyAccion: string) => {
    if (!docenteEfectivo || periodoCerrado || franjasIds.length === 0) return;
    setProcesando(keyAccion);
    try {
      const data = await apiFetch<{ mensaje: string }>("/docentes/disponibilidad/lote", {
        method: "POST",
        body: JSON.stringify({
          periodo_id: periodoId,
          docente_id: docenteEfectivo,
          franjas_ids: franjasIds,
          bloquear,
          motivo: motivo.trim() || "No disponible / Gestión",
        }),
      });
      onSuccess(data.mensaje);
      await onRefresh();
    } catch (err: any) {
      onError(err.message);
    } finally {
      setProcesando(null);
    }
  };

  const toggleDiaCompleto = (diaId: number) => {
    const franjasDia = franjas.filter((f) => f.dia_semana === diaId);
    if (franjasDia.length === 0) return;
    const todoBloqueado = franjasDia.every((f) => franjasBloqueadasSet.has(f.id));
    aplicarLote(
      franjasDia.map((f) => f.id),
      !todoBloqueado,
      `dia-${diaId}`
    );
  };

  return (
    <div className="space-y-5">
      {/* KPIs de Viabilidad del Docente */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            Horas disponibles
          </p>
          <p className="mt-1 text-2xl font-bold text-slate-900">
            {horasDisponibles}h
            <span className="text-sm font-medium text-slate-400"> / {totalFranjas * 2}h</span>
          </p>
          <p className="text-[11px] text-slate-400">
            {totalFranjas - totalBloqueadas} franjas libres para asignar
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            Carga asignada
          </p>
          <p className="mt-1 text-2xl font-bold text-slate-900">
            {horasCargaAsignada}h
            <span className="text-sm font-medium text-slate-400">
              {" "}
              / {docenteObj?.max_horas_docencia || 20}h
            </span>
          </p>
          <p className="text-[11px] text-slate-400">Horas requeridas en este periodo</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            Franjas bloqueadas
          </p>
          <p className="mt-1 text-2xl font-bold text-red-600">
            {totalBloqueadas}
            <span className="text-sm font-medium text-slate-400"> / {totalFranjas}</span>
          </p>
          <p className="text-[11px] text-slate-400">{esDocente ? "Bloques marcados como no disponibles" : "Restricciones respetadas al asignar"}</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            Viabilidad horaria
          </p>
          {!esViable ? (
            <>
              <p className="mt-1 text-base font-bold text-red-600 flex items-center gap-1.5">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                Insuficiente
              </p>
              <p className="text-[11px] text-red-600">
                Faltan {detalleDeficit || `${horasCargaAsignada - horasDisponibles}h libres`}
              </p>
            </>
          ) : conflictosActivos.length > 0 ? (
            <>
              <p className="mt-1 text-base font-bold text-amber-600 flex items-center gap-1.5">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                {conflictosActivos.length} por reubicar
              </p>
              <p className="text-[11px] text-amber-700">
                {esDocente ? "Pendiente de ajuste por coordinación" : "Regenera el horario para mover clases"}
              </p>
            </>
          ) : (
            <>
              <p className="mt-1 text-base font-bold text-emerald-700 flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                Viable
              </p>
              <p className="text-[11px] text-slate-400">Sin conflictos con clases actuales</p>
            </>
          )}
        </div>
      </div>

      {/* Alertas preventivas */}
      {!esViable && (
        <div className="flex items-start gap-3 rounded-2xl border border-red-300 bg-red-50 px-4 py-3.5 text-xs text-red-900">
          <AlertTriangle className="h-4 w-4 shrink-0 text-red-600 mt-0.5" />
          <div>
            <p className="font-bold">Disponibilidad insuficiente para la carga asignada</p>
            <p className="mt-0.5 text-red-800">
              {docenteObj?.nombres} requiere {horasMatRequeridas}h en jornada MATUTINA (disponibles: {horasMatDisponibles}h) y{" "}
              {horasVespRequeridas}h en VESPERTINA (disponibles: {horasVespDisponibles}h). Habilita al menos{" "}
              <strong>{detalleDeficit}</strong> {esDocente ? "para poder cubrir tu carga horaria asignada sin conflictos." : "para que el generador pueda ubicar sus clases sin errores."}
            </p>
          </div>
        </div>
      )}

      {esViable && conflictosActivos.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3.5 text-xs text-amber-950">
          <div className="flex items-start gap-3">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 mt-0.5" />
            <div>
              <p className="font-bold">
                {esDocente
                  ? `Tienes ${conflictosActivos.length} clase(s) programada(s) en franjas que marcaste como No Disponibles`
                  : `Hay ${conflictosActivos.length} clase(s) programada(s) sobre franjas recién bloqueadas`}
              </p>
              <p className="mt-0.5 text-amber-900">
                {esDocente
                  ? "Tus preferencias ya quedaron guardadas. Informa a tu Coordinación de Carrera para que reubique estas clases en tus horarios disponibles."
                  : "Ve al Tablero de Horarios y pulsa Generar Horarios (o arrastra esas tarjetas) para reubicarlas automáticamente."}
              </p>
            </div>
          </div>
          {!esDocente && onIrAlTablero && (
            <button
              type="button"
              onClick={onIrAlTablero}
              className="rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-amber-700 transition cursor-pointer shrink-0"
            >
              Ir al Tablero
            </button>
          )}
        </div>
      )}

      {/* Panel principal de la matriz */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
              <Clock className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                {esDocente ? "Mi Matriz de Disponibilidad Semanal" : "Disponibilidad Horaria por Docente"}
              </h2>
              <p className="text-xs text-slate-500">
                {esDocente ? "Haz clic en cualquier bloque verde para marcarlo como No Disponible, o pulsa un día para cambiarlo completo." : "Haz clic en una celda para alternarla, o pulsa el nombre de un día para bloquear/habilitar el día completo."}
              </p>
            </div>
          </div>

          {!esDocente && (
            <select
              value={docenteEfectivo}
              onChange={(e) => setDocenteSel(Number(e.target.value))}
              className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100"
            >
              {docentes.map((d) => {
                const bloqCount = indisponibilidades.filter((i) => i.docente_id === d.id).length;
                const cargaDoc = asignaciones
                  .filter((a) => a.docente_id === d.id)
                  .reduce((acc, a) => acc + a.horas_semanales, 0);
                return (
                  <option key={d.id} value={d.id}>
                    {d.nombres} · {cargaDoc}h/{d.max_horas_docencia}h ({bloqCount} bloq.)
                  </option>
                );
              })}
            </select>
          )}
        </div>

        {/* Barra de Motivo + Presets + Acciones Masivas */}
        <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 space-y-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[260px]">
              <label className="font-semibold text-slate-700 shrink-0">Motivo al bloquear:</label>
              <input
                value={motivo}
                disabled={periodoCerrado}
                onChange={(e) => setMotivo(e.target.value)}
                maxLength={120}
                placeholder="Ej. Tutorías de titulación, investigación, clases en otra sede..."
                className="flex-1 min-w-[200px] rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-800 focus:border-blue-500 focus:outline-none disabled:bg-slate-100"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={periodoCerrado || procesando !== null || franjasMatutina.length === 0}
                onClick={() =>
                  aplicarLote(
                    franjasMatutina.map((f) => f.id),
                    !todaMatutinaBloqueada,
                    "matutina"
                  )
                }
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 font-semibold transition cursor-pointer disabled:opacity-50 ${
                  todaMatutinaBloqueada
                    ? "border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
                    : "border-slate-300 bg-white text-slate-700 hover:bg-slate-100"
                }`}
              >
                <Sun className="h-3.5 w-3.5 text-amber-500" />
                <span>{todaMatutinaBloqueada ? "Habilitar Matutina" : "Bloquear Matutina"}</span>
              </button>

              <button
                type="button"
                disabled={periodoCerrado || procesando !== null || franjasVespertina.length === 0}
                onClick={() =>
                  aplicarLote(
                    franjasVespertina.map((f) => f.id),
                    !todaVespertinaBloqueada,
                    "vespertina"
                  )
                }
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 font-semibold transition cursor-pointer disabled:opacity-50 ${
                  todaVespertinaBloqueada
                    ? "border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
                    : "border-slate-300 bg-white text-slate-700 hover:bg-slate-100"
                }`}
              >
                <Moon className="h-3.5 w-3.5 text-indigo-500" />
                <span>{todaVespertinaBloqueada ? "Habilitar Vespertina" : "Bloquear Vespertina"}</span>
              </button>

              <button
                type="button"
                disabled={periodoCerrado || procesando !== null || totalBloqueadas === 0}
                onClick={() =>
                  aplicarLote(
                    franjas.map((f) => f.id),
                    false,
                    "limpiar"
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-white px-3 py-1.5 font-semibold text-emerald-700 hover:bg-emerald-50 disabled:opacity-40 transition cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Habilitar todo</span>
              </button>
            </div>
          </div>

          {/* Chips rápidos de motivo */}
          <div className="flex flex-wrap items-center gap-1.5 pt-1">
            <span className="text-[11px] font-medium text-slate-500 mr-1">Motivos rápidos:</span>
            {MOTIVOS_RAPIDOS.map((preset) => {
              const activo = motivo === preset;
              return (
                <button
                  key={preset}
                  type="button"
                  disabled={periodoCerrado}
                  onClick={() => setMotivo(preset)}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition cursor-pointer ${
                    activo
                      ? "bg-slate-900 text-white"
                      : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-100"
                  }`}
                >
                  {preset}
                </button>
              );
            })}
          </div>
        </div>

        {/* Leyenda rápida */}
        <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-500">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-emerald-400" />
            Disponible
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-blue-500" />
            Disponible con clase actual
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-red-500" />
            No disponible (bloqueada)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-amber-500" />
            Bloqueada con clase pendiente de reubicar
          </span>
        </div>

        {/* Tabla Semanal */}
        <div className="overflow-x-auto">
          <table className="w-full border-collapse min-w-[780px] text-xs">
            <thead>
              <tr className="bg-slate-900 text-white uppercase tracking-wide">
                <th className="p-3 text-left border-r border-slate-800 w-36">Franja</th>
                {DIAS.map((d) => (
                  <th key={d.id} className="p-2 text-center border-r border-slate-800 last:border-r-0">
                    <button
                      type="button"
                      disabled={periodoCerrado || procesando !== null}
                      onClick={() => toggleDiaCompleto(d.id)}
                      title={`Clic para bloquear o habilitar todo el ${d.nombre}`}
                      className="w-full rounded-lg py-1 px-2 text-xs font-bold uppercase tracking-wide text-white hover:bg-white/10 transition cursor-pointer disabled:cursor-default"
                    >
                      {d.nombre}
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {HORAS_LISTA.map((h, idx) => (
                <tr
                  key={h.ini}
                  className={idx === 3 ? "border-t-2 border-slate-300" : undefined}
                >
                  <td className="p-3 font-bold bg-slate-50 border-r border-slate-200 text-slate-700">
                    <div>
                      {h.ini} – {h.fin}
                    </div>
                    <span className="text-[10px] font-semibold uppercase text-slate-400">
                      {h.jornada}
                    </span>
                  </td>
                  {DIAS.map((d) => {
                    const franjaObj = franjas.find(
                      (f) => f.dia_semana === d.id && f.hora_inicio === h.ini
                    );
                    const regIndisp = franjaObj
                      ? indispDoc.find((i) => i.franja_id === franjaObj.id)
                      : undefined;
                    const claseActual = franjaObj
                      ? bloquesDocente.find((b) => b.franja_id === franjaObj.id)
                      : undefined;

                    const bloqueado = Boolean(regIndisp);
                    const tieneConflicto = bloqueado && Boolean(claseActual);

                    return (
                      <td key={d.id} className="p-2 border-r border-slate-200 last:border-r-0 text-center">
                        {franjaObj ? (
                          <button
                            type="button"
                            disabled={periodoCerrado || procesando !== null}
                            onClick={() => toggleFranja(franjaObj.id)}
                            title={
                              tieneConflicto
                                ? `Conflicto: dicta ${claseActual?.asignatura_nombre} aquí. Regenera el horario.`
                                : regIndisp?.motivo ||
                                  (claseActual
                                    ? `Clase asignada: ${claseActual.asignatura_nombre}`
                                    : "Disponible para clases")
                            }
                            className={`w-full min-h-[54px] rounded-xl py-2 px-2 transition cursor-pointer disabled:opacity-60 flex flex-col items-center justify-center gap-0.5 ${
                              tieneConflicto
                                ? "bg-amber-50 text-amber-900 border-2 border-amber-400 hover:bg-amber-100"
                                : bloqueado
                                ? "bg-red-50 text-red-700 border border-red-300 hover:bg-red-100"
                                : claseActual
                                ? "bg-blue-50/70 text-blue-900 border border-blue-200 hover:bg-blue-100/70"
                                : "bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100"
                            }`}
                          >
                            {tieneConflicto ? (
                              <>
                                <span className="inline-flex items-center gap-1 font-bold text-[11px]">
                                  <AlertTriangle className="h-3 w-3 text-amber-600" />
                                  NO DISPONIBLE
                                </span>
                                <span className="truncate max-w-full text-[10px] font-semibold text-amber-800">
                                  Reubicar: {claseActual?.asignatura_codigo}
                                </span>
                              </>
                            ) : bloqueado ? (
                              <>
                                <span className="inline-flex items-center gap-1 font-bold text-[11px]">
                                  <Ban className="h-3 w-3" />
                                  NO DISPONIBLE
                                </span>
                                {regIndisp?.motivo && (
                                  <span className="truncate max-w-full text-[10px] font-medium opacity-80">
                                    {regIndisp.motivo}
                                  </span>
                                )}
                              </>
                            ) : claseActual ? (
                              <>
                                <span className="inline-flex items-center gap-1 font-bold text-[11px]">
                                  <BookOpen className="h-3 w-3 text-blue-600" />
                                  {claseActual.asignatura_codigo} · N{claseActual.nivel}-{claseActual.paralelo_codigo}
                                </span>
                                <span className="text-[10px] font-medium text-blue-700">
                                  Disponible ({claseActual.espacio_codigo})
                                </span>
                              </>
                            ) : (
                              <span className="font-bold text-[11px]">DISPONIBLE</span>
                            )}
                          </button>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
