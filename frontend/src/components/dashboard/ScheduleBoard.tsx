"use client";

import React, { useState } from "react";
import {
  AlertCircle,
  Ban,
  Building2,
  Edit3,
  Eraser,
  FileSpreadsheet,
  GripVertical,
  Layers,
  Loader2,
  Lock,
  Plus,
  Printer,
  Sparkles,
  Trash2,
  Unlock,
  Users,
  X,
} from "lucide-react";
import { API_URL, apiFetch } from "@/lib/api";
import {
  Asignacion,
  BloqueHorario,
  Docente,
  Espacio,
  Franja,
  Indisponibilidad,
  Paralelo,
  Periodo,
  UsuarioSesion,
} from "@/types/sigha";
import { ConfirmModal } from "@/components/ui/ConfirmModal";

export const DIAS = [
  { id: 1, nombre: "Lunes" },
  { id: 2, nombre: "Martes" },
  { id: 3, nombre: "Miércoles" },
  { id: 4, nombre: "Jueves" },
  { id: 5, nombre: "Viernes" },
];

export const HORAS_LISTA = [
  { ini: "07:00", fin: "09:00", jornada: "MATUTINA" },
  { ini: "09:00", fin: "11:00", jornada: "MATUTINA" },
  { ini: "11:00", fin: "13:00", jornada: "MATUTINA" },
  { ini: "13:00", fin: "15:00", jornada: "VESPERTINA" },
  { ini: "15:00", fin: "17:00", jornada: "VESPERTINA" },
  { ini: "17:00", fin: "19:00", jornada: "VESPERTINA" },
];

interface ScheduleBoardProps {
  usuario: UsuarioSesion;
  periodoId: number;
  periodoActual?: Periodo;
  paralelos: Paralelo[];
  docentes: Docente[];
  espacios: Espacio[];
  franjas: Franja[];
  asignaciones: Asignacion[];
  indisponibilidades: Indisponibilidad[];
  bloques: BloqueHorario[];
  onRefresh: () => Promise<void>;
  onSuccess: (msg: string) => void;
  onError: (msg: string) => void;
}

export function ScheduleBoard({
  usuario,
  periodoId,
  periodoActual,
  paralelos,
  docentes,
  espacios,
  franjas,
  asignaciones,
  indisponibilidades,
  bloques,
  onRefresh,
  onSuccess,
  onError,
}: ScheduleBoardProps) {
  const esDocente = usuario.rol === "DOCENTE";
  const periodoCerrado = periodoActual?.estado === "CERRADO";
  const soloLectura = esDocente || periodoCerrado;
  const carrerasCoordCodigos = new Set((usuario.carreras || []).map((c) => c.codigo));
  const puedeEditarBloque = (b: BloqueHorario) =>
    !soloLectura && (usuario.rol === "ADMIN" || carrerasCoordCodigos.size === 0 || carrerasCoordCodigos.has(b.carrera_codigo));
  const color = usuario.institucion?.color_primario || "#1e40af";

  const [vistaFiltro, setVistaFiltro] = useState<"paralelo" | "docente" | "espacio">(
    esDocente ? "docente" : "paralelo"
  );
  const [paraleloSel, setParaleloSel] = useState<number>(paralelos[0]?.id || 0);
  const [docenteSel, setDocenteSel] = useState<number>(
    esDocente ? usuario.id : docentes[0]?.id || 0
  );
  const [espacioSel, setEspacioSel] = useState<number>(espacios[0]?.id || 0);
  const [mostrarTodasJornadas, setMostrarTodasJornadas] = useState(false);

  const [nivelGenerar, setNivelGenerar] = useState<string>("TODOS");
  const [generando, setGenerando] = useState(false);

  const [bloqueArrastrado, setBloqueArrastrado] = useState<BloqueHorario | null>(null);
  const [celdaHover, setCeldaHover] = useState<string | null>(null);
  const [bloqueEliminar, setBloqueEliminar] = useState<BloqueHorario | null>(null);
  const [confirmLimpiar, setConfirmLimpiar] = useState(false);
  const [procesandoAccion, setProcesandoAccion] = useState(false);

  // Modal asignación manual
  const [modalManual, setModalManual] = useState(false);
  const [errorModal, setErrorModal] = useState<string | null>(null);
  const [guardandoManual, setGuardandoManual] = useState(false);
  const [formManual, setFormManual] = useState({
    asignacion_id: asignaciones[0]?.id || 0,
    franja_id: franjas[0]?.id || 0,
    espacio_id: espacios[0]?.id || 0,
  });

  // Modal editar/reubicar bloque existente (día/hora y aula/lab)
  const [bloqueEditar, setBloqueEditar] = useState<BloqueHorario | null>(null);
  const [formEditar, setFormEditar] = useState({ franja_id: 0, espacio_id: 0 });
  const [errorEditar, setErrorEditar] = useState<string | null>(null);
  const [guardandoEditar, setGuardandoEditar] = useState(false);

  const paraleloEfectivo = paralelos.some((p) => p.id === paraleloSel)
    ? paraleloSel
    : paralelos[0]?.id || 0;
  const docenteEfectivo = esDocente
    ? usuario.id
    : docentes.some((d) => d.id === docenteSel)
    ? docenteSel
    : docentes[0]?.id || 0;
  const espacioEfectivo = espacios.some((e) => e.id === espacioSel)
    ? espacioSel
    : espacios[0]?.id || 0;

  const nivelesDisponibles = Array.from(new Set(paralelos.map((p) => p.nivel))).sort((a, b) => a - b);

  const bloquesFiltrados = bloques.filter((b) => {
    if (esDocente || vistaFiltro === "docente") return b.docente_id === docenteEfectivo;
    if (vistaFiltro === "paralelo") return b.paralelo_id === paraleloEfectivo;
    if (vistaFiltro === "espacio") return b.espacio_id === espacioEfectivo;
    return true;
  });

  const docenteActivoObj = docentes.find((d) => d.id === docenteEfectivo);
  const paraleloActivoObj = paralelos.find((p) => p.id === paraleloEfectivo);
  const espacioActivoObj = espacios.find((e) => e.id === espacioEfectivo);

  const horasDocenteActivo = bloques
    .filter((b) => b.docente_id === docenteEfectivo)
    .reduce((acc) => acc + 2, 0);

  const horasParaleloProgramadas = bloques
    .filter((b) => b.paralelo_id === paraleloEfectivo)
    .reduce((acc) => acc + 2, 0);
  const horasParaleloRequeridas = asignaciones
    .filter((a) => a.paralelo_id === paraleloEfectivo)
    .reduce((acc, a) => acc + a.horas_semanales, 0);

  const horasEspacioOcupadas = bloques
    .filter((b) => b.espacio_id === espacioEfectivo)
    .reduce((acc) => acc + 2, 0);
  const totalHorasDisponiblesEspacio = Math.max(franjas.length * 2, 60);
  const porcentajeUsoEspacio = Math.round((horasEspacioOcupadas / totalHorasDisponiblesEspacio) * 100);

  // Filtrar filas de jornada en vista Paralelo para eliminar espacio vacío en pantalla y PDF
  const horasVisibles =
    !esDocente && vistaFiltro === "paralelo" && paraleloActivoObj && !mostrarTodasJornadas
      ? HORAS_LISTA.filter((h) => h.jornada === paraleloActivoObj.jornada)
      : HORAS_LISTA;

  // KPIs globales (Admin/Coordinador) y personales (Docente)
  const totalFijados = bloques.filter((b) => b.fijado_manualmente).length;
  const totalNoFijados = bloques.length - totalFijados;
  const docentesActivos = new Set(bloques.map((b) => b.docente_id)).size;
  const espaciosUsados = new Set(bloques.map((b) => b.espacio_id).filter(Boolean)).size;

  const bloquesPersonales = bloques.filter((b) => b.docente_id === usuario.id);
  const materiasPersonalesMap = new Map<
    string,
    { codigo: string; nombre: string; horas: number; paralelos: Set<string>; requiereLab: boolean }
  >();
  bloquesPersonales.forEach((b) => {
    const key = b.asignatura_codigo;
    const prev = materiasPersonalesMap.get(key) || {
      codigo: b.asignatura_codigo,
      nombre: b.asignatura_nombre,
      horas: 0,
      paralelos: new Set<string>(),
      requiereLab: b.requiere_laboratorio,
    };
    prev.horas += 2;
    prev.paralelos.add(`N${b.nivel}-${b.paralelo_codigo}`);
    materiasPersonalesMap.set(key, prev);
  });
  const materiasPersonales = Array.from(materiasPersonalesMap.values());
  const paralelosPersonalesCount = new Set(bloquesPersonales.map((b) => b.paralelo_id)).size;
  const diasConClases = new Set(bloquesPersonales.map((b) => b.dia_semana)).size;
  const espaciosPersonalesLista = Array.from(
    new Set(bloquesPersonales.map((b) => b.espacio_codigo).filter(Boolean))
  );
  const topeDocentePersonal = docenteActivoObj?.max_horas_docencia || 20;

  const horasProgramadasAsignacion = (asigId: number) =>
    bloques.filter((b) => b.asignacion_id === asigId).length * 2;

  const ejecutarGeneracion = async () => {
    setGenerando(true);
    try {
      const data = await apiFetch<{ mensaje: string }>("/horarios/generar", {
        method: "POST",
        body: JSON.stringify({
          periodo_id: periodoId,
          nivel: nivelGenerar === "TODOS" ? null : Number(nivelGenerar),
        }),
      });
      onSuccess(data.mensaje);
      await onRefresh();
    } catch (err: any) {
      onError(err.message);
    } finally {
      setGenerando(false);
    }
  };

  const limpiarNoFijados = async () => {
    setProcesandoAccion(true);
    try {
      const qNivel = nivelGenerar !== "TODOS" ? `?nivel=${nivelGenerar}` : "";
      const data = await apiFetch<{ mensaje: string }>(
        `/horarios/periodo/${periodoId}/no-fijos${qNivel}`,
        { method: "DELETE" }
      );
      setConfirmLimpiar(false);
      onSuccess(data.mensaje);
      await onRefresh();
    } catch (err: any) {
      onError(err.message);
      setConfirmLimpiar(false);
    } finally {
      setProcesandoAccion(false);
    }
  };

  const moverBloquePorDrop = async (dia: number, horaInicio: string) => {
    setCeldaHover(null);
    if (!bloqueArrastrado || soloLectura) return;
    const destino = franjas.find((f) => f.dia_semana === dia && f.hora_inicio === horaInicio);
    const origen = bloqueArrastrado;
    setBloqueArrastrado(null);
    if (!destino || destino.id === origen.franja_id) return;

    try {
      const data = await apiFetch<{ mensaje: string }>(`/horarios/${origen.id}/mover`, {
        method: "PUT",
        body: JSON.stringify({ nueva_franja_id: destino.id }),
      });
      onSuccess(data.mensaje);
      await onRefresh();
    } catch (err: any) {
      onError(err.message);
    }
  };

  const alternarCandado = async (bloqueId: number) => {
    try {
      const data = await apiFetch<{ mensaje: string }>(`/horarios/${bloqueId}/candado`, {
        method: "PATCH",
      });
      onSuccess(data.mensaje);
      await onRefresh();
    } catch (err: any) {
      onError(err.message);
    }
  };

  const confirmarEliminarBloque = async () => {
    if (!bloqueEliminar) return;
    setProcesandoAccion(true);
    try {
      const data = await apiFetch<{ mensaje: string }>(`/horarios/${bloqueEliminar.id}`, {
        method: "DELETE",
      });
      setBloqueEliminar(null);
      onSuccess(data.mensaje);
      await onRefresh();
    } catch (err: any) {
      onError(err.message);
    } finally {
      setProcesandoAccion(false);
    }
  };

  const abrirModalManual = () => {
    const primeraAsig = asignaciones[0];
    const espVal = espacios.find((e) =>
      primeraAsig ? (primeraAsig.requiere_laboratorio ? e.tipo === "LABORATORIO" : e.tipo === "AULA") : true
    );
    const frVal = franjas.find((f) =>
      primeraAsig
        ? f.jornada === (primeraAsig.paralelo_texto.includes("VESPERTINA") ? "VESPERTINA" : "MATUTINA")
        : true
    );
    setFormManual({
      asignacion_id: primeraAsig?.id || 0,
      espacio_id: espVal?.id || espacios[0]?.id || 0,
      franja_id: frVal?.id || franjas[0]?.id || 0,
    });
    setErrorModal(null);
    setModalManual(true);
  };

  const guardarManual = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorModal(null);
    if (!formManual.asignacion_id || !formManual.franja_id) {
      setErrorModal("Selecciona una materia/paralelo y una franja horaria válida.");
      return;
    }
    setGuardandoManual(true);
    try {
      const data = await apiFetch<{ mensaje: string }>("/horarios/manual", {
        method: "POST",
        body: JSON.stringify({
          periodo_id: periodoId,
          asignacion_id: Number(formManual.asignacion_id),
          franja_id: Number(formManual.franja_id),
          espacio_id: Number(formManual.espacio_id) || null,
          fijado_manualmente: true,
        }),
      });
      setModalManual(false);
      onSuccess(data.mensaje);
      await onRefresh();
    } catch (err: any) {
      setErrorModal(err.message);
    } finally {
      setGuardandoManual(false);
    }
  };

  const abrirModalEditar = (b: BloqueHorario) => {
    setBloqueEditar(b);
    setFormEditar({
      franja_id: b.franja_id,
      espacio_id: b.espacio_id || 0,
    });
    setErrorEditar(null);
  };

  const guardarEdicionBloque = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bloqueEditar) return;
    setErrorEditar(null);
    setGuardandoEditar(true);
    try {
      const data = await apiFetch<{ mensaje: string }>(`/horarios/${bloqueEditar.id}/mover`, {
        method: "PUT",
        body: JSON.stringify({
          nueva_franja_id: Number(formEditar.franja_id),
          nuevo_espacio_id: Number(formEditar.espacio_id) || null,
        }),
      });
      setBloqueEditar(null);
      onSuccess(data.mensaje);
      await onRefresh();
    } catch (err: any) {
      setErrorEditar(err.message);
    } finally {
      setGuardandoEditar(false);
    }
  };

  return (
    <div className="space-y-5 print:space-y-3">
      {/* Encabezado oficial dinámico solo para impresión PDF */}
      <div className="hidden print:block border-b-2 border-slate-900 pb-3">
        <div className="flex justify-between items-start gap-4">
          <div>
            <h1 className="text-base font-bold uppercase text-slate-950">
              {usuario.institucion?.nombre || "Institución Educativa"} ({usuario.institucion?.siglas || "SIGHA"})
            </h1>
            <p className="text-[11px] font-semibold text-slate-700">
              {usuario.institucion?.subtitulo || "Reporte Oficial de Distributivo Horario"}
            </p>
          </div>
          <div className="text-right text-[11px] text-slate-800 shrink-0 whitespace-nowrap">
            <p>
              <strong>Periodo Académico:</strong> {periodoActual?.codigo || "—"}
            </p>
            <p>
              <strong>Distributivo:</strong>{" "}
              {!esDocente && vistaFiltro === "paralelo" && paraleloActivoObj
                ? `${paraleloActivoObj.carrera_codigo} · Nivel ${paraleloActivoObj.nivel} Paralelo ${paraleloActivoObj.codigo} (${paraleloActivoObj.jornada})`
                : (esDocente || vistaFiltro === "docente") && docenteActivoObj
                ? `${docenteActivoObj.nombres} (${horasDocenteActivo}h / ${docenteActivoObj.max_horas_docencia}h)`
                : espacioActivoObj
                ? `${espacioActivoObj.codigo} (${espacioActivoObj.tipo} · Aforo ${espacioActivoObj.capacidad})`
                : "General"}
            </p>
          </div>
        </div>
      </div>

      {/* KPIs ejecutivos */}
      {esDocente ? (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 no-print">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Mis horas de clase
            </p>
            <p className="mt-1 text-2xl font-bold text-slate-900">
              {bloquesPersonales.length * 2}h
              <span className="text-sm font-medium text-slate-400"> / {topeDocentePersonal}h</span>
            </p>
            <p className="text-[11px] text-slate-400">
              {bloquesPersonales.length} bloques asignados esta semana
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Mis asignaturas
            </p>
            <p className="mt-1 text-2xl font-bold text-slate-900">{materiasPersonales.length}</p>
            <p className="text-[11px] text-slate-400">
              En {paralelosPersonalesCount} paralelo(s) activo(s)
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Días con clases
            </p>
            <p className="mt-1 text-2xl font-bold text-slate-900">
              {diasConClases}
              <span className="text-sm font-medium text-slate-400"> / 5 días</span>
            </p>
            <p className="text-[11px] text-slate-400">Distribución semanal sin cruces</p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Aulas y laboratorios
            </p>
            <p className="mt-1 text-2xl font-bold text-slate-900">
              {espaciosPersonalesLista.length}
            </p>
            <p className="truncate text-[11px] text-slate-400">
              {espaciosPersonalesLista.join(", ") || "Sin espacios asignados"}
            </p>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 no-print">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Bloques programados
            </p>
            <p className="mt-1 text-2xl font-bold text-slate-900">{bloques.length}</p>
            <p className="text-[11px] text-slate-400">{bloques.length * 2} horas académicas/sem</p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Docentes asignados
            </p>
            <p className="mt-1 text-2xl font-bold text-slate-900">
              {docentesActivos}
              <span className="text-sm font-medium text-slate-400"> / {docentes.length}</span>
            </p>
            <p className="text-[11px] text-slate-400">Con tope semanal validado</p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Aulas y labs en uso
            </p>
            <p className="mt-1 text-2xl font-bold text-slate-900">
              {espaciosUsados}
              <span className="text-sm font-medium text-slate-400"> / {espacios.length}</span>
            </p>
            <p className="text-[11px] text-slate-400">Cero conflictos de aforo</p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Bloques con candado
            </p>
            <p className="mt-1 text-2xl font-bold text-amber-600">{totalFijados}</p>
            <p className="text-[11px] text-slate-400">Inamovibles al regenerar</p>
          </div>
        </div>
      )}

      {/* Barra de Generación y Exportaciones */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs flex flex-wrap items-center justify-between gap-4 no-print">
        <div className="flex items-center gap-3">
          <div
            className="flex h-10 w-10 items-center justify-center rounded-xl text-white shadow-xs"
            style={{ backgroundColor: color }}
          >
            <Sparkles className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-bold text-slate-900">
                {esDocente
                  ? "Mi Distributivo Horario Personal"
                  : "Planificación y Optimización de Horarios"}
              </h2>
              {!esDocente && (
                <span className="hidden sm:inline-block rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600 border border-slate-200">
                  CP-SAT
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500">
              {esDocente
                ? "Consulta tus clases asignadas y descarga tu distributivo oficial en Excel o PDF."
                : "Genera automáticamente sin cruces, edita aulas/horarios, arrastra tarjetas o fija bloques con candado."}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!esDocente && (
            <>
              <select
                value={nivelGenerar}
                onChange={(e) => setNivelGenerar(e.target.value)}
                className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 focus:border-blue-500 focus:outline-none"
              >
                <option value="TODOS">Todos los niveles</option>
                {nivelesDisponibles.map((n) => (
                  <option key={n} value={n}>
                    Solo Nivel {n}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={ejecutarGeneracion}
                disabled={generando || periodoCerrado}
                style={{ backgroundColor: color }}
                className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold text-white shadow-xs hover:opacity-95 disabled:opacity-60 transition cursor-pointer"
              >
                {generando ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Sparkles className="h-4 w-4" />
                )}
                <span>{generando ? "Optimizando..." : "Generar Horarios"}</span>
              </button>

              <button
                type="button"
                onClick={abrirModalManual}
                disabled={asignaciones.length === 0 || periodoCerrado}
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 transition cursor-pointer"
              >
                <Plus className="h-4 w-4" />
                <span>Manual</span>
              </button>

              <button
                type="button"
                onClick={() => setConfirmLimpiar(true)}
                disabled={totalNoFijados === 0 || periodoCerrado}
                title="Elimina los bloques sin candado para regenerar desde cero"
                className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-100 disabled:opacity-40 transition cursor-pointer"
              >
                <Eraser className="h-3.5 w-3.5" />
                <span>Limpiar</span>
              </button>
            </>
          )}

          <a
            href={`${API_URL}/excel/exportar/${periodoId}${esDocente ? `?docente_id=${usuario.id}` : ""}`}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-800 transition"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            <span>Excel SICSE</span>
          </a>

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition cursor-pointer"
          >
            <Printer className="h-3.5 w-3.5" />
            <span>PDF Oficial</span>
          </button>
        </div>
      </div>

      {/* Filtros de vista cruzada + indicadores analíticos */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-3 no-print">
        <div className="flex flex-wrap items-center justify-between gap-4">
          {!esDocente ? (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                Vista:
              </span>
              {[
                { id: "paralelo", label: "Por Paralelo", icon: <Layers className="h-3.5 w-3.5" /> },
                { id: "docente", label: "Por Docente", icon: <Users className="h-3.5 w-3.5" /> },
                { id: "espacio", label: "Por Aula / Lab", icon: <Building2 className="h-3.5 w-3.5" /> },
              ].map((btn) => {
                const activo = vistaFiltro === btn.id;
                return (
                  <button
                    key={btn.id}
                    type="button"
                    onClick={() => setVistaFiltro(btn.id as any)}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                      activo
                        ? "bg-slate-900 text-white"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                    }`}
                  >
                    {btn.icon}
                    <span>{btn.label}</span>
                  </button>
                );
              })}
            </div>
          ) : (
            <span className="text-xs font-bold text-slate-700">
              Horario asignado a {usuario.nombres}
            </span>
          )}

          <div className="flex flex-wrap items-center gap-2.5">
            {!esDocente && vistaFiltro === "paralelo" && (
              <>
                <select
                  value={paraleloEfectivo}
                  onChange={(e) => setParaleloSel(Number(e.target.value))}
                  className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800"
                >
                  {paralelos.length === 0 && <option value={0}>Sin paralelos creados</option>}
                  {paralelos.map((p) => (
                    <option key={p.id} value={p.id}>
                      [{p.carrera_codigo}] Nivel {p.nivel}-{p.codigo} ({p.jornada} · {p.num_estudiantes} est.)
                    </option>
                  ))}
                </select>
                {paraleloActivoObj && (
                  <span
                    className={`rounded-xl border px-3 py-1.5 text-xs font-bold ${
                      horasParaleloProgramadas >= horasParaleloRequeridas && horasParaleloRequeridas > 0
                        ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                        : "border-amber-200 bg-amber-50 text-amber-800"
                    }`}
                  >
                    Cobertura: {horasParaleloProgramadas}h / {horasParaleloRequeridas}h
                  </span>
                )}
              </>
            )}

            {(esDocente || vistaFiltro === "docente") && (
              <>
                {!esDocente && (
                  <select
                    value={docenteEfectivo}
                    onChange={(e) => setDocenteSel(Number(e.target.value))}
                    className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800"
                  >
                    {docentes.length === 0 && <option value={0}>Sin docentes registrados</option>}
                    {docentes.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.nombres} (Tope: {d.max_horas_docencia}h/sem)
                      </option>
                    ))}
                  </select>
                )}
                {docenteActivoObj && (
                  <span
                    className={`rounded-xl border px-3 py-1.5 text-xs font-bold ${
                      horasDocenteActivo > docenteActivoObj.max_horas_docencia
                        ? "border-red-200 bg-red-50 text-red-700"
                        : "border-emerald-200 bg-emerald-50 text-emerald-800"
                    }`}
                  >
                    Carga: {horasDocenteActivo}h / {docenteActivoObj.max_horas_docencia}h
                  </span>
                )}
              </>
            )}

            {!esDocente && vistaFiltro === "espacio" && (
              <>
                <select
                  value={espacioEfectivo}
                  onChange={(e) => setEspacioSel(Number(e.target.value))}
                  className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800"
                >
                  {espacios.length === 0 && <option value={0}>Sin espacios registrados</option>}
                  {espacios.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.codigo} — {e.tipo} (Aforo: {e.capacidad})
                    </option>
                  ))}
                </select>
                {espacioActivoObj && (
                  <span className="rounded-xl border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-bold text-blue-800">
                    Uso semanal: {horasEspacioOcupadas}h ({porcentajeUsoEspacio}%)
                  </span>
                )}
              </>
            )}
          </div>
        </div>

        {/* Leyenda visual + toggle de jornadas */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-2.5 text-[11px] text-slate-500">
          <div className="flex flex-wrap items-center gap-4">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-blue-500" />
              Laboratorio
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500" />
              Aula teórica
            </span>
            {!esDocente && (
              <span className="inline-flex items-center gap-1.5">
                <Lock className="h-3 w-3 text-amber-600" />
                Fijado manualmente
              </span>
            )}
            {(esDocente || vistaFiltro === "docente") && (
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm border border-dashed border-red-400 bg-red-100" />
                Franja no disponible del docente
              </span>
            )}
          </div>

          {!esDocente && vistaFiltro === "paralelo" && paraleloActivoObj && (
            <label className="inline-flex items-center gap-1.5 font-semibold text-slate-600 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={mostrarTodasJornadas}
                onChange={(e) => setMostrarTodasJornadas(e.target.checked)}
                className="rounded border-slate-300"
              />
              <span>Mostrar ambas jornadas</span>
            </label>
          )}
        </div>
      </div>

      {/* Resumen de materias para Docente */}
      {esDocente && materiasPersonales.length > 0 && (
        <div className="rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-xs flex flex-wrap items-center gap-2 no-print">
          <span className="text-[11px] font-bold uppercase tracking-wide text-slate-500 mr-1">
            Mis asignaturas:
          </span>
          {materiasPersonales.map((m) => (
            <span
              key={m.codigo}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1 text-xs font-semibold ${
                m.requiereLab
                  ? "border-blue-200 bg-blue-50 text-blue-900"
                  : "border-emerald-200 bg-emerald-50 text-emerald-900"
              }`}
            >
              <strong>{m.codigo}</strong> · {m.nombre}
              <span className="rounded-md bg-white/80 px-1.5 py-0.5 text-[10px] font-bold">
                {Array.from(m.paralelos).join(", ")} · {m.horas}h
              </span>
            </span>
          ))}
        </div>
      )}

      {/* Matriz Semanal */}
      <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-x-auto print:overflow-visible print:rounded-none print:shadow-none">
        <table className="w-full border-collapse min-w-[860px] print:min-w-0">
          <thead>
            <tr className="bg-slate-900 text-white text-xs uppercase tracking-wide">
              <th className="p-3 text-left w-32 print:w-24 border-r border-slate-800">Franja</th>
              {DIAS.map((d) => (
                <th key={d.id} className="p-3 text-center border-r border-slate-800 last:border-r-0">
                  {d.nombre}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 text-xs">
            {horasVisibles.map((h) => (
              <tr key={h.ini}>
                <td className="p-3 font-bold text-slate-700 bg-slate-50 border-r border-slate-200">
                  <div>
                    {h.ini} – {h.fin}
                  </div>
                  <span className="text-[10px] font-semibold uppercase text-slate-400">
                    {h.jornada}
                  </span>
                </td>
                {DIAS.map((d) => {
                  const keyCelda = `${d.id}-${h.ini}`;
                  const celdaBloques = bloquesFiltrados.filter(
                    (b) => b.dia_semana === d.id && b.hora_inicio === h.ini
                  );
                  const franjaCelda = franjas.find(
                    (f) => f.dia_semana === d.id && f.hora_inicio === h.ini
                  );
                  const indispCelda =
                    (esDocente || vistaFiltro === "docente") && franjaCelda
                      ? indisponibilidades.find(
                          (i) => i.docente_id === docenteEfectivo && i.franja_id === franjaCelda.id
                        )
                      : undefined;
                  const isHover = celdaHover === keyCelda;

                  return (
                    <td
                      key={d.id}
                      onDragOver={(e) => {
                        if (soloLectura) return;
                        e.preventDefault();
                        if (celdaHover !== keyCelda) setCeldaHover(keyCelda);
                      }}
                      onDragLeave={() => {
                        if (celdaHover === keyCelda) setCeldaHover(null);
                      }}
                      onDrop={() => moverBloquePorDrop(d.id, h.ini)}
                      className={`p-2 align-top border-r border-slate-200 last:border-r-0 h-28 w-1/5 transition-colors ${
                        isHover
                          ? "bg-blue-50 ring-2 ring-inset ring-blue-400"
                          : indispCelda && celdaBloques.length === 0
                          ? "bg-red-50/50"
                          : "hover:bg-slate-50/70"
                      }`}
                    >
                      {celdaBloques.length === 0 && indispCelda && (
                        <div className="flex h-full min-h-[76px] flex-col items-center justify-center rounded-xl border border-dashed border-red-200 bg-red-50/70 px-2 text-center text-red-700/80">
                          <Ban className="h-3.5 w-3.5 mb-1 opacity-75 no-print" />
                          <span className="text-[10px] font-bold uppercase tracking-wide">
                            No disponible
                          </span>
                          {indispCelda.motivo && (
                            <span className="mt-0.5 line-clamp-1 text-[10px] opacity-80">
                              {indispCelda.motivo}
                            </span>
                          )}
                        </div>
                      )}

                      {celdaBloques.map((b) => {
                        const editable = puedeEditarBloque(b);
                        return (
                        <div
                          key={b.id}
                          draggable={editable}
                          onDragStart={() => editable && setBloqueArrastrado(b)}
                          onDragEnd={() => {
                            setBloqueArrastrado(null);
                            setCeldaHover(null);
                          }}
                          className={`rounded-xl border p-2.5 print:p-1.5 shadow-xs mb-1.5 transition ${
                            b.requiere_laboratorio
                              ? "bg-blue-50/90 border-blue-200 text-blue-950"
                              : "bg-emerald-50/90 border-emerald-200 text-emerald-950"
                          } ${editable ? "cursor-grab active:cursor-grabbing hover:shadow-md" : "opacity-90"}`}
                        >
                          <div className="flex items-start justify-between gap-1">
                            <div className="flex items-start gap-1 min-w-0">
                              {editable && (
                                <GripVertical className="h-3.5 w-3.5 text-slate-400 shrink-0 mt-0.5 no-print" />
                              )}
                              <span className="font-bold text-[11px] print:text-[10px] leading-snug">
                                {b.asignatura_codigo} · {b.asignatura_nombre}
                              </span>
                            </div>
                            {editable && (
                              <div className="flex items-center gap-0.5 shrink-0 no-print">
                                <button
                                  type="button"
                                  onClick={() => abrirModalEditar(b)}
                                  title="Cambiar horario o aula/laboratorio"
                                  className="rounded p-1 text-slate-400 hover:bg-white/80 hover:text-blue-700 transition cursor-pointer"
                                >
                                  <Edit3 className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => alternarCandado(b.id)}
                                  title={
                                    b.fijado_manualmente
                                      ? "Fijado con candado (clic para liberar)"
                                      : "Fijar bloque con candado"
                                  }
                                  className="rounded p-1 hover:bg-white/80 transition cursor-pointer"
                                >
                                  {b.fijado_manualmente ? (
                                    <Lock className="h-3.5 w-3.5 text-amber-600" />
                                  ) : (
                                    <Unlock className="h-3.5 w-3.5 text-slate-400" />
                                  )}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setBloqueEliminar(b)}
                                  title="Quitar bloque del horario"
                                  className="rounded p-1 text-slate-400 hover:bg-white/80 hover:text-red-600 transition cursor-pointer"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            )}
                          </div>
                          <p className="mt-1 truncate text-[11px] print:text-[9px] font-medium opacity-85">
                            {b.docente_nombre}
                          </p>
                          <div className="mt-1.5 flex items-center justify-between gap-1 text-[10px] print:text-[9px] font-bold">
                            <span className="rounded-md bg-white/90 px-1.5 py-0.5 border border-black/10">
                              {b.espacio_codigo}
                            </span>
                            <span>
                              [{b.carrera_codigo}] N{b.nivel}-{b.paralelo_codigo}
                            </span>
                          </div>
                        </div>
                      );})}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Firmas dinámicas al imprimir PDF (en 1 sola hoja horizontal) */}
      <div className="hidden print:grid mt-10 pt-6 grid-cols-2 gap-16 text-center text-[11px]">
        <div>
          <div className="border-t border-slate-800 w-64 mx-auto pt-1.5 font-bold">
            {esDocente ? usuario.nombres : "Coordinación Académica"}
          </div>
          <p className="text-slate-600">
            {esDocente
              ? "Firma de Conformidad — Docente Titular"
              : "Validación de Carga Horaria e Infraestructura"}
          </p>
        </div>
        <div>
          <div className="border-t border-slate-800 w-64 mx-auto pt-1.5 font-bold">
            {esDocente ? "Coordinación Académica" : "Dirección / Decanato"}
          </div>
          <p className="text-slate-600">
            Aprobación Oficial — {usuario.institucion?.siglas || "SIGHA"}
          </p>
        </div>
      </div>

      {/* Modal Asignación Manual */}
      {modalManual && (() => {
        const asigSel = asignaciones.find((a) => a.id === Number(formManual.asignacion_id)) || asignaciones[0];
        const espaciosValidos = espacios.filter((e) =>
          asigSel ? (asigSel.requiere_laboratorio ? e.tipo === "LABORATORIO" : e.tipo === "AULA") : true
        );
        const franjasValidas = franjas.filter((f) =>
          asigSel
            ? f.jornada === (asigSel.paralelo_texto.includes("VESPERTINA") ? "VESPERTINA" : "MATUTINA")
            : true
        );
        const hrsProgSel = asigSel ? horasProgramadasAsignacion(asigSel.id) : 0;

        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-4 no-print">
            <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white shadow-2xl overflow-hidden">
              <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50 px-6 py-4">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Asignar bloque manualmente</h3>
                  <p className="text-xs text-slate-500">
                    Franjas y espacios se filtran según jornada y requerimiento de laboratorio.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setModalManual(false)}
                  className="rounded-lg p-1 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <form onSubmit={guardarManual} noValidate className="p-6 space-y-4 text-xs">
                {errorModal && (
                  <div className="flex items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-amber-950">
                    <AlertCircle className="h-4 w-4 shrink-0 text-amber-600 mt-0.5" />
                    <div>
                      <p className="font-bold">Conflicto detectado</p>
                      <p className="mt-0.5 leading-relaxed">{errorModal}</p>
                    </div>
                  </div>
                )}

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="block font-semibold uppercase tracking-wide text-slate-600">
                      Materia, paralelo y docente
                    </label>
                    {asigSel && (
                      <span
                        className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${
                          hrsProgSel >= asigSel.horas_semanales
                            ? "bg-amber-100 text-amber-800"
                            : "bg-blue-100 text-blue-800"
                        }`}
                      >
                        Programado: {hrsProgSel}h / {asigSel.horas_semanales}h
                      </span>
                    )}
                  </div>
                  <select
                    value={formManual.asignacion_id}
                    onChange={(e) => {
                      const id = Number(e.target.value);
                      const nuevaAsig = asignaciones.find((a) => a.id === id);
                      const espOk = espacios.find((sp) =>
                        nuevaAsig ? (nuevaAsig.requiere_laboratorio ? sp.tipo === "LABORATORIO" : sp.tipo === "AULA") : true
                      );
                      const frOk = franjas.find((fr) =>
                        nuevaAsig
                          ? fr.jornada === (nuevaAsig.paralelo_texto.includes("VESPERTINA") ? "VESPERTINA" : "MATUTINA")
                          : true
                      );
                      setErrorModal(null);
                      setFormManual({
                        asignacion_id: id,
                        espacio_id: espOk?.id || formManual.espacio_id,
                        franja_id: frOk?.id || formManual.franja_id,
                      });
                    }}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 font-medium text-slate-800"
                  >
                    {asignaciones.map((a) => {
                      const hp = horasProgramadasAsignacion(a.id);
                      return (
                        <option key={a.id} value={a.id}>
                          [{hp}/{a.horas_semanales}h] {a.paralelo_texto} — {a.asignatura_nombre} ({a.docente_nombre})
                        </option>
                      );
                    })}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="block font-semibold uppercase tracking-wide text-slate-600">
                    Día y horario
                  </label>
                  <select
                    value={formManual.franja_id}
                    onChange={(e) => {
                      setErrorModal(null);
                      setFormManual((p) => ({ ...p, franja_id: Number(e.target.value) }));
                    }}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 font-medium text-slate-800"
                  >
                    {franjasValidas.map((f) => (
                      <option key={f.id} value={f.id}>
                        {DIAS.find((d) => d.id === f.dia_semana)?.nombre} · {f.hora_inicio} a {f.hora_fin}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="block font-semibold uppercase tracking-wide text-slate-600">
                    {asigSel?.requiere_laboratorio ? "Laboratorio compatible" : "Aula compatible"}
                  </label>
                  <select
                    value={formManual.espacio_id}
                    onChange={(e) => {
                      setErrorModal(null);
                      setFormManual((p) => ({ ...p, espacio_id: Number(e.target.value) }));
                    }}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 font-medium text-slate-800"
                  >
                    {espaciosValidos.map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.codigo} (Aforo: {e.capacidad} est.)
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex justify-end gap-2.5 pt-3 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setModalManual(false)}
                    className="rounded-xl border border-slate-300 px-4 py-2 font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={guardandoManual}
                    style={{ backgroundColor: color }}
                    className="rounded-xl px-4 py-2 font-semibold text-white shadow-xs hover:opacity-95 disabled:opacity-60 cursor-pointer"
                  >
                    {guardandoManual ? "Validando..." : "Guardar y fijar bloque"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        );
      })()}

      {/* Modal Editar / Reubicar bloque (Horario y Aula/Lab) */}
      {bloqueEditar && (() => {
        const espaciosComp = espacios.filter((e) =>
          bloqueEditar.requiere_laboratorio ? e.tipo === "LABORATORIO" : e.tipo === "AULA"
        );
        const franjasComp = franjas.filter((f) => f.jornada === bloqueEditar.jornada);

        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-4 no-print">
            <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white shadow-2xl overflow-hidden">
              <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50 px-6 py-4">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Reubicar clase / cambiar espacio</h3>
                  <p className="text-xs text-slate-500">
                    {bloqueEditar.asignatura_codigo} · {bloqueEditar.asignatura_nombre}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setBloqueEditar(null)}
                  className="rounded-lg p-1 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <form onSubmit={guardarEdicionBloque} noValidate className="p-6 space-y-4 text-xs">
                {errorEditar && (
                  <div className="flex items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-amber-950">
                    <AlertCircle className="h-4 w-4 shrink-0 text-amber-600 mt-0.5" />
                    <span>{errorEditar}</span>
                  </div>
                )}

                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-slate-600">
                  <p>
                    <strong>Docente:</strong> {bloqueEditar.docente_nombre}
                  </p>
                  <p className="mt-0.5">
                    <strong>Paralelo:</strong> [{bloqueEditar.carrera_codigo}] Nivel {bloqueEditar.nivel}-
                    {bloqueEditar.paralelo_codigo} ({bloqueEditar.jornada})
                  </p>
                </div>

                <div className="space-y-1.5">
                  <label className="block font-semibold uppercase tracking-wide text-slate-600">
                    Nueva franja horaria
                  </label>
                  <select
                    value={formEditar.franja_id}
                    onChange={(e) => {
                      setErrorEditar(null);
                      setFormEditar((p) => ({ ...p, franja_id: Number(e.target.value) }));
                    }}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 font-medium text-slate-800"
                  >
                    {franjasComp.map((f) => (
                      <option key={f.id} value={f.id}>
                        {DIAS.find((d) => d.id === f.dia_semana)?.nombre} · {f.hora_inicio} a {f.hora_fin}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="block font-semibold uppercase tracking-wide text-slate-600">
                    {bloqueEditar.requiere_laboratorio ? "Laboratorio asignado" : "Aula asignada"}
                  </label>
                  <select
                    value={formEditar.espacio_id}
                    onChange={(e) => {
                      setErrorEditar(null);
                      setFormEditar((p) => ({ ...p, espacio_id: Number(e.target.value) }));
                    }}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 font-medium text-slate-800"
                  >
                    {espaciosComp.map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.codigo} (Aforo: {e.capacidad} est.)
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex justify-end gap-2.5 pt-3 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setBloqueEditar(null)}
                    className="rounded-xl border border-slate-300 px-4 py-2 font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={guardandoEditar}
                    style={{ backgroundColor: color }}
                    className="rounded-xl px-4 py-2 font-semibold text-white shadow-xs hover:opacity-95 disabled:opacity-60 cursor-pointer"
                  >
                    {guardandoEditar ? "Validando..." : "Guardar cambios"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        );
      })()}

      <ConfirmModal
        open={Boolean(bloqueEliminar)}
        title="Quitar bloque del horario"
        description={
          bloqueEliminar
            ? `Se retirará ${bloqueEliminar.asignatura_nombre} (${bloqueEliminar.espacio_codigo}) de la franja ${bloqueEliminar.hora_inicio}–${bloqueEliminar.hora_fin}. Podrás volver a generarlo después.`
            : ""
        }
        confirmLabel="Quitar bloque"
        loading={procesandoAccion}
        onConfirm={confirmarEliminarBloque}
        onCancel={() => setBloqueEliminar(null)}
      />

      <ConfirmModal
        open={confirmLimpiar}
        title="Limpiar bloques sin candado"
        description={`Se eliminarán los bloques no fijados${
          nivelGenerar !== "TODOS" ? ` del Nivel ${nivelGenerar}` : " del periodo actual"
        }. Los ${totalFijados} bloque(s) fijados con candado se mantendrán intactos.`}
        confirmLabel="Limpiar borrador"
        loading={procesandoAccion}
        onConfirm={limpiarNoFijados}
        onCancel={() => setConfirmLimpiar(false)}
      />
    </div>
  );
}
