"use client";

import React, { useEffect, useState } from "react";
import {
  AlertCircle,
  BookOpen,
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  Download,
  FileSpreadsheet,
  GripVertical,
  Layers,
  Lock,
  LogOut,
  Plus,
  Printer,
  ShieldCheck,
  Sparkles,
  Trash2,
  Unlock,
  Upload,
  UserCheck,
  Users,
} from "lucide-react";

const API_URL = "http://127.0.0.1:8000/api/v1";

interface UsuarioSesion {
  id: number;
  nombres: string;
  correo: string;
  rol: "ADMIN" | "COORDINADOR" | "DOCENTE";
  carrera_id: number | null;
  carreras: { id: number; codigo: string; nombre: string }[];
}

interface Periodo {
  id: number;
  codigo: string;
  estado: "PLANIFICACION" | "ACTIVO" | "CERRADO";
}

interface Carrera {
  id: number;
  codigo: string;
  nombre: string;
}

interface Paralelo {
  id: number;
  carrera_id: number;
  carrera_codigo: string;
  nivel: number;
  codigo: string;
  jornada: string;
  num_estudiantes: number;
}

interface Asignatura {
  id: number;
  carrera_id: number;
  nivel: number;
  codigo: string;
  nombre: string;
  horas_semanales: number;
  requiere_laboratorio: boolean;
}

interface Docente {
  id: number;
  cedula: string;
  nombres: string;
  titulo: string;
  horas_contrato: number;
  max_horas_docencia: number;
}

interface Espacio {
  id: number;
  codigo: string;
  tipo: "AULA" | "LABORATORIO";
  capacidad: number;
}

interface Franja {
  id: number;
  jornada: string;
  dia_semana: number;
  hora_inicio: string;
  hora_fin: string;
}

interface BloqueHorario {
  id: number;
  periodo_id: number;
  asignacion_id: number;
  carrera_codigo: string;
  nivel: number;
  paralelo_id: number;
  paralelo_codigo: string;
  jornada: string;
  asignatura_codigo: string;
  asignatura_nombre: string;
  requiere_laboratorio: boolean;
  docente_id: number;
  docente_nombre: string;
  espacio_id: number | null;
  espacio_codigo: string;
  espacio_tipo: string;
  franja_id: number;
  dia_semana: number;
  hora_inicio: string;
  hora_fin: string;
  fijado_manualmente: boolean;
}

const DIAS = [
  { id: 1, nombre: "Lunes" },
  { id: 2, nombre: "Martes" },
  { id: 3, nombre: "Miércoles" },
  { id: 4, nombre: "Jueves" },
  { id: 5, nombre: "Viernes" },
];

const HORAS_LISTA = [
  { ini: "07:00", fin: "09:00", jornada: "MATUTINA" },
  { ini: "09:00", fin: "11:00", jornada: "MATUTINA" },
  { ini: "11:00", fin: "13:00", jornada: "MATUTINA" },
  { ini: "13:00", fin: "15:00", jornada: "VESPERTINA" },
  { ini: "15:00", fin: "17:00", jornada: "VESPERTINA" },
  { ini: "17:00", fin: "19:00", jornada: "VESPERTINA" },
];

export default function SighaApp() {
  const [usuario, setUsuario] = useState<UsuarioSesion | null>(null);
  const [correoLogin, setCorreoLogin] = useState("coord.ti@uleam.edu.ec");
  const [passLogin, setPassLogin] = useState("coord123");

  const [pestana, setPestana] = useState<"tablero" | "disponibilidad" | "parametrizacion" | "admin">("tablero");
  const [periodoId, setPeriodoId] = useState<number>(1);
  const [nivelGenerar, setNivelGenerar] = useState<string>("TODOS");

  // Catálogos
  const [periodos, setPeriodos] = useState<Periodo[]>([]);
  const [carreras, setCarreras] = useState<Carrera[]>([]);
  const [coordinadores, setCoordinadores] = useState<any[]>([]);
  const [paralelos, setParalelos] = useState<Paralelo[]>([]);
  const [asignaturas, setAsignaturas] = useState<Asignatura[]>([]);
  const [docentes, setDocentes] = useState<Docente[]>([]);
  const [espacios, setEspacios] = useState<Espacio[]>([]);
  const [franjas, setFranjas] = useState<Franja[]>([]);
  const [asignaciones, setAsignaciones] = useState<any[]>([]);
  const [indisponibilidades, setIndisponibilidades] = useState<{ docente_id: number; franja_id: number; motivo: string }[]>([]);
  const [bloques, setBloques] = useState<BloqueHorario[]>([]);

  // Filtros de vista
  const [vistaFiltro, setVistaFiltro] = useState<"paralelo" | "docente" | "espacio">("paralelo");
  const [paraleloSeleccionado, setParaleloSeleccionado] = useState<number>(1);
  const [docenteSeleccionado, setDocenteSeleccionado] = useState<number>(3);
  const [espacioSeleccionado, setEspacioSeleccionado] = useState<number>(1);
  const [docenteDispId, setDocenteDispId] = useState<number>(3);

  // Estados UI
  const [cargando, setCargando] = useState(false);
  const [mensajeOk, setMensajeOk] = useState<string | null>(null);
  const [mensajeError, setMensajeError] = useState<string | null>(null);
  const [modalManual, setModalManual] = useState(false);
  const [errorModal, setErrorModal] = useState<string | null>(null);
  const [bloqueArrastrado, setBloqueArrastrado] = useState<BloqueHorario | null>(null);

  // Formularios
  const [formManual, setFormManual] = useState({ asignacion_id: 1, franja_id: 1, espacio_id: 1 });
  const [formDoc, setFormDoc] = useState({ cedula: "", nombres: "", correo: "", titulo: "Mgtr.", max_horas_docencia: 20 });
  const [formEsp, setFormEsp] = useState({ codigo: "", tipo: "LABORATORIO", capacidad: 35 });
  const [formPar, setFormPar] = useState({ nivel: 1, codigo: "C", jornada: "MATUTINA", num_estudiantes: 30, carrera_id: 1 });
  const [formAsig, setFormAsig] = useState({ nivel: 1, codigo: "", nombre: "", horas_semanales: 4, requiere_laboratorio: true, carrera_id: 1 });
  const [formCarga, setFormCarga] = useState({ paralelo_id: 1, asignatura_id: 1, docente_id: 3 });
  const [formCarrera, setFormCarrera] = useState({ codigo: "", nombre: "" });
  const [formCoord, setFormCoord] = useState({ cedula: "", nombres: "", correo: "", carreras_ids: [1] as number[] });

  const limpiarAlertas = () => {
    setMensajeOk(null);
    setMensajeError(null);
  };

  const cargarDatos = async (pid: number) => {
    try {
      const [resCat, resHor] = await Promise.all([
        fetch(`${API_URL}/catalogo/${pid}`),
        fetch(`${API_URL}/horarios/${pid}`),
      ]);
      const cat = await resCat.json();
      const hor = await resHor.json();

      setPeriodos(cat.periodos || []);
      setCarreras(cat.carreras || []);
      setCoordinadores(cat.coordinadores || []);
      setParalelos(cat.paralelos || []);
      setAsignaturas(cat.asignaturas || []);
      setDocentes(cat.docentes || []);
      setEspacios(cat.espacios || []);
      setFranjas(cat.franjas || []);
      setAsignaciones(cat.asignaciones || []);
      setIndisponibilidades(cat.indisponibilidades || []);
      setBloques(Array.isArray(hor) ? hor : []);

      if (cat.paralelos?.length && !cat.paralelos.some((p: Paralelo) => p.id === paraleloSeleccionado)) {
        setParaleloSeleccionado(cat.paralelos[0].id);
      }
      if (cat.docentes?.length && !cat.docentes.some((d: Docente) => d.id === docenteDispId)) {
        setDocenteDispId(cat.docentes[0].id);
      }
      if (cat.asignaciones?.length) {
        setFormManual((prev) => ({ ...prev, asignacion_id: cat.asignaciones[0].id }));
      }
      if (cat.franjas?.length) {
        setFormManual((prev) => ({ ...prev, franja_id: cat.franjas[0].id }));
      }
      if (cat.espacios?.length) {
        setFormManual((prev) => ({ ...prev, espacio_id: cat.espacios[0].id }));
      }
    } catch {
      setMensajeError("No se pudo conectar con el servidor Backend (verifica que uvicorn esté corriendo en el puerto 8000).");
    }
  };

  useEffect(() => {
    if (usuario) {
      cargarDatos(periodoId);
    }
  }, [usuario, periodoId]);

  const iniciarSesion = async (correoParam?: string, passParam?: string) => {
    limpiarAlertas();
    try {
      const res = await fetch(`${API_URL}/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          correo: correoParam || correoLogin,
          password: passParam || passLogin,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Error al iniciar sesión");
      setUsuario(data);
      if (data.rol === "DOCENTE") {
        setVistaFiltro("docente");
        setDocenteSeleccionado(data.id);
        setPestana("tablero");
      } else if (data.rol === "ADMIN") {
        setPestana("admin");
      } else {
        setPestana("tablero");
      }
    } catch (e: any) {
      setMensajeError(e.message);
    }
  };

  const ejecutarGeneracion = async () => {
    limpiarAlertas();
    setCargando(true);
    try {
      const res = await fetch(`${API_URL}/horarios/generar`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          periodo_id: periodoId,
          nivel: nivelGenerar === "TODOS" ? null : Number(nivelGenerar),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Error en generación automática");
      setMensajeOk(data.mensaje);
      await cargarDatos(periodoId);
    } catch (e: any) {
      setMensajeError(e.message);
    } finally {
      setCargando(false);
    }
  };

  const guardarBloqueManual = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorModal(null);
    limpiarAlertas();
    try {
      const res = await fetch(`${API_URL}/horarios/manual`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          periodo_id: periodoId,
          asignacion_id: Number(formManual.asignacion_id),
          franja_id: Number(formManual.franja_id),
          espacio_id: Number(formManual.espacio_id),
          fijado_manualmente: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Conflicto de horario detectado");
      setMensajeOk(data.mensaje);
      setModalManual(false);
      await cargarDatos(periodoId);
    } catch (e: any) {
      setErrorModal(e.message);
    }
  };

  const moverBloquePorDrop = async (diaDestino: number, horaIniDestino: string) => {
    if (!bloqueArrastrado || usuario?.rol === "DOCENTE") return;
    const franjaDestino = franjas.find(
      (f) => f.dia_semana === diaDestino && f.hora_inicio === horaIniDestino
    );
    if (!franjaDestino || franjaDestino.id === bloqueArrastrado.franja_id) {
      setBloqueArrastrado(null);
      return;
    }

    limpiarAlertas();
    try {
      const res = await fetch(`${API_URL}/horarios/${bloqueArrastrado.id}/mover`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nueva_franja_id: franjaDestino.id,
          nuevo_espacio_id: bloqueArrastrado.espacio_id,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Movimiento rechazado por reglas de negocio");
      setMensajeOk(data.mensaje);
      await cargarDatos(periodoId);
    } catch (e: any) {
      setMensajeError(e.message);
    } finally {
      setBloqueArrastrado(null);
    }
  };

  const alternarCandado = async (id: number) => {
    limpiarAlertas();
    try {
      const res = await fetch(`${API_URL}/horarios/${id}/candado`, { method: "PATCH" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail);
      setMensajeOk(data.mensaje);
      await cargarDatos(periodoId);
    } catch (e: any) {
      setMensajeError(e.message);
    }
  };

  const eliminarBloque = async (id: number) => {
    limpiarAlertas();
    try {
      const res = await fetch(`${API_URL}/horarios/${id}`, { method: "DELETE" });
      if (!res.ok) throw new Error("No se pudo eliminar el bloque");
      setMensajeOk("Bloque eliminado correctamente.");
      await cargarDatos(periodoId);
    } catch (e: any) {
      setMensajeError(e.message);
    }
  };

  const toggleDisponibilidadDocente = async (franjaId: number) => {
    limpiarAlertas();
    try {
      const res = await fetch(`${API_URL}/docentes/disponibilidad/toggle`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          periodo_id: periodoId,
          docente_id: docenteDispId,
          franja_id: franjaId,
          motivo: "Bloqueado por Coordinación / Gestión",
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail);
      setMensajeOk(data.mensaje);
      await cargarDatos(periodoId);
    } catch (e: any) {
      setMensajeError(e.message);
    }
  };

  const enviarFormulario = async (endpoint: string, payload: object, resetFn?: () => void) => {
    limpiarAlertas();
    try {
      const res = await fetch(`${API_URL}${endpoint}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Error al guardar registro");
      setMensajeOk(data.mensaje);
      if (resetFn) resetFn();
      await cargarDatos(periodoId);
    } catch (e: any) {
      setMensajeError(e.message);
    }
  };

  const cambiarEstadoPeriodo = async (pid: number, nuevoEstado: string) => {
    limpiarAlertas();
    try {
      const res = await fetch(`${API_URL}/admin/periodos/${pid}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ estado: nuevoEstado }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail);
      setMensajeOk(data.mensaje);
      await cargarDatos(periodoId);
    } catch (e: any) {
      setMensajeError(e.message);
    }
  };

  const subirExcel = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    limpiarAlertas();
    const formData = new FormData();
    formData.append("archivo", file);
    try {
      const res = await fetch(`${API_URL}/excel/importar/${periodoId}`, {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Error importando Excel");
      setMensajeOk(data.mensaje);
      await cargarDatos(periodoId);
    } catch (err: any) {
      setMensajeError(err.message);
    }
  };

  // --- PANTALLA DE LOGIN ---
  if (!usuario) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-slate-900 border border-slate-800 rounded-2xl p-8 shadow-2xl">
          <div className="flex items-center gap-3 mb-6">
            <div className="p-3 bg-indigo-600 rounded-xl text-white">
              <Calendar className="w-7 h-7" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-white tracking-tight">SIGHA Cloud</h1>
              <p className="text-xs text-slate-400">Gestión Inteligente de Horarios — ULEAM</p>
            </div>
          </div>

          {mensajeError && (
            <div className="mb-4 p-3 rounded-lg bg-red-950/70 border border-red-700 text-red-200 text-sm flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{mensajeError}</span>
            </div>
          )}

          <div className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-300 uppercase mb-1">Correo Institucional</label>
              <input
                type="email"
                value={correoLogin}
                onChange={(e) => setCorreoLogin(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg bg-slate-800 border border-slate-700 text-white text-sm focus:outline-none focus:border-indigo-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-300 uppercase mb-1">Contraseña</label>
              <input
                type="password"
                value={passLogin}
                onChange={(e) => setPassLogin(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg bg-slate-800 border border-slate-700 text-white text-sm focus:outline-none focus:border-indigo-500"
              />
            </div>
            <button
              onClick={() => iniciarSesion()}
              className="w-full py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-sm transition cursor-pointer"
            >
              Ingresar a la Plataforma
            </button>
          </div>

          <div className="mt-6 pt-5 border-t border-slate-800">
            <p className="text-xs text-slate-400 mb-2.5 font-medium">Acceso rápido de demostración por rol:</p>
            <div className="grid grid-cols-3 gap-2">
              <button
                onClick={() => iniciarSesion("coord.ti@uleam.edu.ec", "coord123")}
                className="py-2 px-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-indigo-300 font-medium border border-slate-700 cursor-pointer"
              >
                Coordinador
              </button>
              <button
                onClick={() => iniciarSesion("cmendoza@uleam.edu.ec", "doc123")}
                className="py-2 px-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-emerald-300 font-medium border border-slate-700 cursor-pointer"
              >
                Docente
              </button>
              <button
                onClick={() => iniciarSesion("admin@uleam.edu.ec", "admin123")}
                className="py-2 px-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-purple-300 font-medium border border-slate-700 cursor-pointer"
              >
                Admin
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const periodoActual = periodos.find((p) => p.id === periodoId);
  const nivelesDisponibles = Array.from(new Set(paralelos.map((p) => p.nivel))).sort((a, b) => a - b);

  const bloquesFiltrados = bloques.filter((b) => {
    if (vistaFiltro === "paralelo") return b.paralelo_id === paraleloSeleccionado;
    if (vistaFiltro === "docente") return b.docente_id === docenteSeleccionado;
    if (vistaFiltro === "espacio") return b.espacio_id === espacioSeleccionado;
    return true;
  });

  const docenteActivoObj = docentes.find((d) => d.id === docenteSeleccionado);
  const horasDocenteActivo = bloques
    .filter((b) => b.docente_id === docenteSeleccionado)
    .reduce((acc) => acc + 2, 0);

  const paraleloActivoObj = paralelos.find((p) => p.id === paraleloSeleccionado);
  const espacioActivoObj = espacios.find((e) => e.id === espacioSeleccionado);

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900">
      {/* BARRA SUPERIOR */}
      <header className="bg-slate-950 text-white border-b border-slate-800 sticky top-0 z-30 no-print">
        <div className="max-w-7xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-indigo-600 rounded-lg">
              <Calendar className="w-5 h-5" />
            </div>
            <div>
              <span className="font-bold text-lg tracking-tight">SIGHA</span>
              <span className="ml-2 text-xs px-2 py-0.5 rounded-full bg-slate-800 text-indigo-300 border border-slate-700">
                {usuario.rol}
              </span>
              <p className="text-xs text-slate-400">{usuario.nombres}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Selector de Periodo */}
            <div className="flex items-center gap-2 bg-slate-900 px-3 py-1.5 rounded-lg border border-slate-800">
              <span className="text-xs text-slate-400">Periodo:</span>
              <select
                value={periodoId}
                onChange={(e) => setPeriodoId(Number(e.target.value))}
                className="bg-transparent text-xs font-bold text-white focus:outline-none"
              >
                {periodos.map((p) => (
                  <option key={p.id} value={p.id} className="bg-slate-900">
                    {p.codigo} ({p.estado})
                  </option>
                ))}
              </select>
            </div>

            {usuario.rol !== "DOCENTE" && (
              <div className="flex bg-slate-900 p-1 rounded-lg border border-slate-800">
                <button
                  onClick={() => setPestana("tablero")}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold transition cursor-pointer ${
                    pestana === "tablero" ? "bg-indigo-600 text-white" : "text-slate-400 hover:text-white"
                  }`}
                >
                  Tablero Horarios
                </button>
                <button
                  onClick={() => setPestana("disponibilidad")}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold transition cursor-pointer ${
                    pestana === "disponibilidad" ? "bg-indigo-600 text-white" : "text-slate-400 hover:text-white"
                  }`}
                >
                  Disponibilidad Docente
                </button>
                <button
                  onClick={() => setPestana("parametrizacion")}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold transition cursor-pointer ${
                    pestana === "parametrizacion" ? "bg-indigo-600 text-white" : "text-slate-400 hover:text-white"
                  }`}
                >
                  Parametrización y Excel
                </button>
                {usuario.rol === "ADMIN" && (
                  <button
                    onClick={() => setPestana("admin")}
                    className={`px-3 py-1.5 rounded-md text-xs font-semibold transition cursor-pointer ${
                      pestana === "admin" ? "bg-purple-600 text-white" : "text-purple-300 hover:text-white"
                    }`}
                  >
                    Admin Multi-Carrera
                  </button>
                )}
              </div>
            )}

            <a
              href={`${API_URL}/excel/exportar/${periodoId}${usuario.rol === "DOCENTE" ? `?docente_id=${usuario.id}` : ""}`}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-600 text-xs font-semibold text-white transition"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              Excel (SICSE)
            </a>

            <button
              onClick={() => window.print()}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium border border-slate-700 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              PDF Oficial
            </button>

            <button
              onClick={() => setUsuario(null)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-950/60 hover:bg-red-900 text-red-200 text-xs font-medium border border-red-800/60 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Salir
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 py-6">
        {/* ENCABEZADO OFICIAL SOLO AL IMPRIMIR PDF */}
        <div className="hidden print-only mb-6 border-b-2 border-slate-900 pb-4">
          <div className="flex justify-between items-center">
            <div>
              <h1 className="text-lg font-bold uppercase">Universidad Laica Eloy Alfaro de Manabí (ULEAM)</h1>
              <p className="text-xs font-semibold">Facultad de Ciencias de la Vida y Tecnologías — Reporte Oficial de Horarios (SIGHA)</p>
            </div>
            <div className="text-right text-xs">
              <p><strong>Periodo Académico:</strong> {periodoActual?.codigo}</p>
              <p>
                <strong>Vista:</strong>{" "}
                {vistaFiltro === "paralelo" && paraleloActivoObj
                  ? `${paraleloActivoObj.carrera_codigo} - Nivel ${paraleloActivoObj.nivel} Paralelo ${paraleloActivoObj.codigo} (${paraleloActivoObj.jornada})`
                  : vistaFiltro === "docente" && docenteActivoObj
                  ? `${docenteActivoObj.nombres} (${horasDocenteActivo}h/${docenteActivoObj.max_horas_docencia}h)`
                  : espacioActivoObj
                  ? `${espacioActivoObj.codigo} (${espacioActivoObj.tipo})`
                  : ""}
              </p>
            </div>
          </div>
        </div>

        {/* ALERTAS */}
        {mensajeOk && (
          <div className="fixed top-5 right-5 z-50 max-w-md w-full p-4 rounded-xl bg-emerald-50 border border-emerald-400 text-emerald-950 text-sm flex items-center justify-between gap-3 shadow-lg no-print">
            <div className="flex items-center gap-2 font-medium">
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
              <span>{mensajeOk}</span>
            </div>
            <button onClick={() => setMensajeOk(null)} className="text-xs underline cursor-pointer">Cerrar</button>
          </div>
        )}
        {mensajeError && (
          <div className="fixed top-5 right-5 z-50 max-w-md w-full p-4 rounded-xl bg-red-50 border border-red-400 text-red-950 text-sm flex items-center justify-between gap-3 shadow-lg no-print">
            <div className="flex items-center gap-2 font-medium">
              <AlertCircle className="w-5 h-5 text-red-600 shrink-0" />
              <span>{mensajeError}</span>
            </div>
            <button onClick={() => setMensajeError(null)} className="text-xs underline cursor-pointer">Cerrar</button>
          </div>
        )}

        {/* ==================== PESTAÑA 1: TABLERO DE HORARIOS ==================== */}
        {pestana === "tablero" && (
          <div className="space-y-5">
            {usuario.rol !== "DOCENTE" && (
              <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm flex flex-wrap items-center justify-between gap-4 no-print">
                <div className="flex items-center gap-3">
                  <div className="p-2.5 bg-indigo-50 text-indigo-600 rounded-xl">
                    <Sparkles className="w-6 h-6" />
                  </div>
                  <div>
                    <h2 className="font-bold text-slate-900 text-sm">Motor Híbrido (OR-Tools CP-SAT + Drag & Drop + Candados)</h2>
                    <p className="text-xs text-slate-500">
                      Arrastra bloques entre celdas para reubicarlos o usa el candado para fijarlos antes de autogenerar.
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={nivelGenerar}
                    onChange={(e) => setNivelGenerar(e.target.value)}
                    className="px-3 py-2 rounded-lg border border-slate-300 text-xs font-semibold bg-slate-50"
                  >
                    <option value="TODOS">Toda la Carrera (Niveles 1..N)</option>
                    {nivelesDisponibles.map((n) => (
                      <option key={n} value={n}>
                        Solo Nivel {n} (Respeta otros niveles)
                      </option>
                    ))}
                  </select>

                  <button
                    onClick={ejecutarGeneracion}
                    disabled={cargando}
                    className="flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-bold shadow-sm transition cursor-pointer"
                  >
                    <Sparkles className="w-4 h-4" />
                    {cargando ? "Calculando..." : "Generar Horarios"}
                  </button>

                  <button
                    onClick={() => setModalManual(true)}
                    className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    Asignación Manual
                  </button>
                </div>
              </div>
            )}

            {/* FILTROS CRUZADOS */}
            <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm flex flex-wrap items-center justify-between gap-4 no-print">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-slate-500 uppercase">Ver horario por:</span>
                {usuario.rol !== "DOCENTE" && (
                  <>
                    <button
                      onClick={() => setVistaFiltro("paralelo")}
                      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                        vistaFiltro === "paralelo" ? "bg-indigo-100 text-indigo-800 border border-indigo-300" : "bg-slate-100 text-slate-600"
                      }`}
                    >
                      <Layers className="w-3.5 h-3.5" /> Paralelo
                    </button>
                    <button
                      onClick={() => setVistaFiltro("docente")}
                      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                        vistaFiltro === "docente" ? "bg-indigo-100 text-indigo-800 border border-indigo-300" : "bg-slate-100 text-slate-600"
                      }`}
                    >
                      <Users className="w-3.5 h-3.5" /> Perfil Docente
                    </button>
                    <button
                      onClick={() => setVistaFiltro("espacio")}
                      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                        vistaFiltro === "espacio" ? "bg-indigo-100 text-indigo-800 border border-indigo-300" : "bg-slate-100 text-slate-600"
                      }`}
                    >
                      <Building2 className="w-3.5 h-3.5" /> Aula / Laboratorio
                    </button>
                  </>
                )}
              </div>

              <div className="flex items-center gap-3">
                {vistaFiltro === "paralelo" && (
                  <select
                    value={paraleloSeleccionado}
                    onChange={(e) => setParaleloSeleccionado(Number(e.target.value))}
                    className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-bold bg-white"
                  >
                    {paralelos.map((p) => (
                      <option key={p.id} value={p.id}>
                        [{p.carrera_codigo}] Nivel {p.nivel} - Paralelo {p.codigo} ({p.jornada} · {p.num_estudiantes} est.)
                      </option>
                    ))}
                  </select>
                )}

                {vistaFiltro === "docente" && (
                  <div className="flex items-center gap-3">
                    <select
                      value={docenteSeleccionado}
                      disabled={usuario.rol === "DOCENTE"}
                      onChange={(e) => setDocenteSeleccionado(Number(e.target.value))}
                      className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-bold bg-white"
                    >
                      {docentes.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.nombres} (Tope docencia: {d.max_horas_docencia}h / Contrato: {d.horas_contrato}h)
                        </option>
                      ))}
                    </select>
                    {docenteActivoObj && (
                      <span
                        className={`text-xs px-2.5 py-1 rounded-full font-bold ${
                          horasDocenteActivo > docenteActivoObj.max_horas_docencia
                            ? "bg-red-100 text-red-700"
                            : "bg-emerald-100 text-emerald-800"
                        }`}
                      >
                        Carga: {horasDocenteActivo}h / {docenteActivoObj.max_horas_docencia}h
                      </span>
                    )}
                  </div>
                )}

                {vistaFiltro === "espacio" && (
                  <select
                    value={espacioSeleccionado}
                    onChange={(e) => setEspacioSeleccionado(Number(e.target.value))}
                    className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-bold bg-white"
                  >
                    {espacios.map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.codigo} — {e.tipo} (Aforo: {e.capacidad} est.)
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </div>

            {/* MATRIZ SEMANAL CON DRAG & DROP */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-x-auto">
              <table className="w-full border-collapse min-w-[880px]">
                <thead>
                  <tr className="bg-slate-900 text-white text-xs uppercase">
                    <th className="p-3 text-left w-32 border-r border-slate-800">Franja</th>
                    {DIAS.map((d) => (
                      <th key={d.id} className="p-3 text-center border-r border-slate-800 last:border-r-0">
                        {d.nombre}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-xs">
                  {HORAS_LISTA.map((h) => (
                    <tr key={h.ini} className="hover:bg-slate-50/60">
                      <td className="p-3 font-bold text-slate-700 bg-slate-50 border-r border-slate-200">
                        <div>{h.ini} - {h.fin}</div>
                        <span className="text-[10px] font-medium text-slate-400">{h.jornada}</span>
                      </td>
                      {DIAS.map((d) => {
                        const celdaBloques = bloquesFiltrados.filter(
                          (b) => b.dia_semana === d.id && b.hora_inicio === h.ini
                        );
                        return (
                          <td
                            key={d.id}
                            onDragOver={(e) => e.preventDefault()}
                            onDrop={() => moverBloquePorDrop(d.id, h.ini)}
                            className="p-2 align-top border-r border-slate-200 last:border-r-0 h-28 w-1/5 transition-colors hover:bg-indigo-50/40"
                          >
                            {celdaBloques.map((b) => (
                              <div
                                key={b.id}
                                draggable={usuario.rol !== "DOCENTE"}
                                onDragStart={() => setBloqueArrastrado(b)}
                                className={`p-2.5 rounded-xl border shadow-xs mb-1.5 transition ${
                                  b.requiere_laboratorio
                                    ? "bg-indigo-50/90 border-indigo-200 text-indigo-950"
                                    : "bg-emerald-50/90 border-emerald-200 text-emerald-950"
                                } ${usuario.rol !== "DOCENTE" ? "cursor-grab active:cursor-grabbing" : ""}`}
                              >
                                <div className="flex items-start justify-between gap-1">
                                  <div className="flex items-center gap-1">
                                    {usuario.rol !== "DOCENTE" && (
                                      <GripVertical className="w-3 h-3 text-slate-400 shrink-0 no-print" />
                                    )}
                                    <span className="font-extrabold text-[11px] leading-tight">
                                      {b.asignatura_codigo} · {b.asignatura_nombre}
                                    </span>
                                  </div>
                                  {usuario.rol !== "DOCENTE" && (
                                    <div className="flex items-center gap-1 shrink-0 no-print">
                                      <button
                                        onClick={() => alternarCandado(b.id)}
                                        title={b.fijado_manualmente ? "Bloque fijado (clic para soltar)" : "Clic para fijar con candado"}
                                        className="p-0.5 rounded hover:bg-white/70 cursor-pointer"
                                      >
                                        {b.fijado_manualmente ? (
                                          <Lock className="w-3.5 h-3.5 text-amber-600" />
                                        ) : (
                                          <Unlock className="w-3.5 h-3.5 text-slate-400" />
                                        )}
                                      </button>
                                      <button
                                        onClick={() => eliminarBloque(b.id)}
                                        title="Eliminar bloque"
                                        className="text-slate-400 hover:text-red-600 cursor-pointer"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    </div>
                                  )}
                                </div>
                                <p className="text-[11px] mt-1 font-medium opacity-85">{b.docente_nombre}</p>
                                <div className="mt-1.5 flex items-center justify-between text-[10px] font-bold">
                                  <span className="px-1.5 py-0.5 rounded bg-white/80 border border-black/10">
                                    {b.espacio_codigo}
                                  </span>
                                  <span>
                                    [{b.carrera_codigo}] N{b.nivel}-{b.paralelo_codigo}
                                  </span>
                                </div>
                              </div>
                            ))}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* FIRMAS OFICIALES SOLO AL IMPRIMIR PDF */}
            <div className="hidden print-only mt-14 pt-8 grid grid-cols-2 gap-16 text-center text-xs">
              <div>
                <div className="border-t border-slate-800 w-64 mx-auto pt-2 font-bold">Coordinación de Carrera</div>
                <p className="text-slate-600">Validación de Carga Horaria y Aulas</p>
              </div>
              <div>
                <div className="border-t border-slate-800 w-64 mx-auto pt-2 font-bold">Decanato de Facultad</div>
                <p className="text-slate-600">Aprobación Institucional — ULEAM</p>
              </div>
            </div>
          </div>
        )}

        {/* ==================== PESTAÑA 2: DISPONIBILIDAD DOCENTE ==================== */}
        {pestana === "disponibilidad" && usuario.rol !== "DOCENTE" && (
          <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="p-2.5 bg-amber-50 text-amber-600 rounded-xl">
                  <Clock className="w-6 h-6" />
                </div>
                <div>
                  <h2 className="font-bold text-slate-900">Matriz de Disponibilidad Horaria por Docente</h2>
                  <p className="text-xs text-slate-500">
                    Haz clic en una celda para bloquear o habilitar franjas (gestión académica, tutorías o clases en otra facultad).
                  </p>
                </div>
              </div>

              <select
                value={docenteDispId}
                onChange={(e) => setDocenteDispId(Number(e.target.value))}
                className="px-3.5 py-2 rounded-lg border border-slate-300 text-xs font-bold bg-slate-50"
              >
                {docentes.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.nombres} (Tope: {d.max_horas_docencia}h/sem)
                  </option>
                ))}
              </select>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full border-collapse min-w-[760px] text-xs">
                <thead>
                  <tr className="bg-slate-900 text-white uppercase">
                    <th className="p-3 text-left border-r border-slate-800">Franja</th>
                    {DIAS.map((d) => (
                      <th key={d.id} className="p-3 text-center border-r border-slate-800">{d.nombre}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {HORAS_LISTA.map((h) => (
                    <tr key={h.ini}>
                      <td className="p-3 font-bold bg-slate-50 border-r border-slate-200">
                        {h.ini} - {h.fin} ({h.jornada})
                      </td>
                      {DIAS.map((d) => {
                        const franjaObj = franjas.find(
                          (f) => f.dia_semana === d.id && f.hora_inicio === h.ini
                        );
                        const bloqueado = franjaObj
                          ? indisponibilidades.some(
                              (i) => i.docente_id === docenteDispId && i.franja_id === franjaObj.id
                            )
                          : false;

                        return (
                          <td key={d.id} className="p-2 border-r border-slate-200 text-center">
                            {franjaObj ? (
                              <button
                                onClick={() => toggleDisponibilidadDocente(franjaObj.id)}
                                className={`w-full py-2.5 px-2 rounded-lg font-bold transition cursor-pointer ${
                                  bloqueado
                                    ? "bg-red-100 text-red-800 border border-red-300 hover:bg-red-200"
                                    : "bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100"
                                }`}
                              >
                                {bloqueado ? "NO DISPONIBLE" : "DISPONIBLE"}
                              </button>
                            ) : (
                              <span className="text-slate-400">-</span>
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
        )}

        {/* ==================== PESTAÑA 3: PARAMETRIZACIÓN Y EXCEL ==================== */}
        {pestana === "parametrizacion" && usuario.rol !== "DOCENTE" && (
          <div className="space-y-6">
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex flex-wrap items-center justify-between gap-4">
              <div>
                <h3 className="font-bold text-slate-900 flex items-center gap-2">
                  <FileSpreadsheet className="w-5 h-5 text-emerald-600" />
                  Adaptador Excel Institucional (Migración Masiva)
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Descarga la plantilla oficial, llena tus docentes, aulas, paralelos y materias, y súbela en un clic.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <a
                  href={`${API_URL}/excel/plantilla`}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold border border-slate-300"
                >
                  <Download className="w-4 h-4" />
                  Descargar Plantilla .XLSX
                </a>
                <label className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer">
                  <Upload className="w-4 h-4" />
                  Subir Excel de Carga
                  <input type="file" accept=".xlsx" onChange={subirExcel} className="hidden" />
                </label>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Crear Docente */}
              <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
                <h4 className="font-bold text-sm mb-3 flex items-center gap-2">
                  <Users className="w-4 h-4 text-indigo-600" /> Registrar Docente (Tope Real de Docencia)
                </h4>
                <div className="grid grid-cols-2 gap-2.5 text-xs">
                  <input placeholder="Cédula (10 dígitos)" maxLength={10} inputMode="numeric" value={formDoc.cedula} onChange={(e) => setFormDoc({ ...formDoc, cedula: e.target.value.replace(/\D/g, "").slice(0, 10) })} className="p-2 border rounded-lg" />
                  <input placeholder="Nombres completos" value={formDoc.nombres} onChange={(e) => setFormDoc({ ...formDoc, nombres: e.target.value })} className="p-2 border rounded-lg" />
                  <input type="email" placeholder="Correo institucional" value={formDoc.correo} onChange={(e) => setFormDoc({ ...formDoc, correo: e.target.value.trim() })} className="p-2 border rounded-lg" />
                  <div className="flex items-center gap-1">
                    <span className="text-slate-500">Tope h/sem:</span>
                    <input type="number" min={1} max={40} value={formDoc.max_horas_docencia || ""} onChange={(e) => setFormDoc({ ...formDoc, max_horas_docencia: e.target.value === "" ? 0 : Number(e.target.value) })} className="p-2 border rounded-lg w-full" />
                  </div>
                </div>
                <button
                  onClick={() => enviarFormulario("/docentes", formDoc, () => setFormDoc({ cedula: "", nombres: "", correo: "", titulo: "Mgtr.", max_horas_docencia: 20 }))}
                  className="mt-3 w-full py-2 rounded-lg bg-indigo-600 text-white text-xs font-bold hover:bg-indigo-700 cursor-pointer"
                >
                  Guardar Docente
                </button>
              </div>

              {/* Crear Espacio Físico */}
              <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
                <h4 className="font-bold text-sm mb-3 flex items-center gap-2">
                  <Building2 className="w-4 h-4 text-indigo-600" /> Registrar Aula o Laboratorio
                </h4>
                <div className="grid grid-cols-3 gap-2.5 text-xs">
                  <input placeholder="Código (ej. Lab-204)" value={formEsp.codigo} onChange={(e) => setFormEsp({ ...formEsp, codigo: e.target.value })} className="p-2 border rounded-lg" />
                  <select value={formEsp.tipo} onChange={(e) => setFormEsp({ ...formEsp, tipo: e.target.value })} className="p-2 border rounded-lg">
                    <option value="LABORATORIO">LABORATORIO</option>
                    <option value="AULA">AULA</option>
                  </select>
                  <input type="number" placeholder="Aforo" value={formEsp.capacidad} onChange={(e) => setFormEsp({ ...formEsp, capacidad: Number(e.target.value) })} className="p-2 border rounded-lg" />
                </div>
                <button
                  onClick={() => enviarFormulario("/espacios", formEsp, () => setFormEsp({ codigo: "", tipo: "LABORATORIO", capacidad: 35 }))}
                  className="mt-3 w-full py-2 rounded-lg bg-indigo-600 text-white text-xs font-bold hover:bg-indigo-700 cursor-pointer"
                >
                  Guardar Espacio Físico
                </button>
              </div>

              {/* Crear Paralelo */}
              <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
                <h4 className="font-bold text-sm mb-3 flex items-center gap-2">
                  <Layers className="w-4 h-4 text-indigo-600" /> Crear Paralelo con Jornada Fija
                </h4>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <select value={formPar.carrera_id} onChange={(e) => setFormPar({ ...formPar, carrera_id: Number(e.target.value) })} className="p-2 border rounded-lg">
                    {carreras.map((c) => (
                      <option key={c.id} value={c.id}>{c.codigo} - {c.nombre}</option>
                    ))}
                  </select>
                  <input type="number" placeholder="Nivel (1..9)" value={formPar.nivel} onChange={(e) => setFormPar({ ...formPar, nivel: Number(e.target.value) })} className="p-2 border rounded-lg" />
                  <input placeholder="Paralelo (A, B, C)" value={formPar.codigo} onChange={(e) => setFormPar({ ...formPar, codigo: e.target.value })} className="p-2 border rounded-lg" />
                  <select value={formPar.jornada} onChange={(e) => setFormPar({ ...formPar, jornada: e.target.value })} className="p-2 border rounded-lg">
                    <option value="MATUTINA">MATUTINA</option>
                    <option value="VESPERTINA">VESPERTINA</option>
                  </select>
                </div>
                <button
                  onClick={() => enviarFormulario("/paralelos", { ...formPar, periodo_id: periodoId })}
                  className="mt-3 w-full py-2 rounded-lg bg-indigo-600 text-white text-xs font-bold hover:bg-indigo-700 cursor-pointer"
                >
                  Crear Paralelo
                </button>
              </div>

              {/* Crear Asignatura */}
              <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
                <h4 className="font-bold text-sm mb-3 flex items-center gap-2">
                  <BookOpen className="w-4 h-4 text-indigo-600" /> Registrar Asignatura
                </h4>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <select value={formAsig.carrera_id} onChange={(e) => setFormAsig({ ...formAsig, carrera_id: Number(e.target.value) })} className="p-2 border rounded-lg">
                    {carreras.map((c) => (
                      <option key={c.id} value={c.id}>{c.codigo} - {c.nombre}</option>
                    ))}
                  </select>
                  <input type="number" placeholder="Nivel" value={formAsig.nivel} onChange={(e) => setFormAsig({ ...formAsig, nivel: Number(e.target.value) })} className="p-2 border rounded-lg" />
                  <input placeholder="Código (ej. TI-305)" value={formAsig.codigo} onChange={(e) => setFormAsig({ ...formAsig, codigo: e.target.value })} className="p-2 border rounded-lg" />
                  <input placeholder="Nombre materia" value={formAsig.nombre} onChange={(e) => setFormAsig({ ...formAsig, nombre: e.target.value })} className="p-2 border rounded-lg" />
                  <input type="number" placeholder="Horas/sem (2, 4, 6)" value={formAsig.horas_semanales} onChange={(e) => setFormAsig({ ...formAsig, horas_semanales: Number(e.target.value) })} className="p-2 border rounded-lg" />
                  <label className="flex items-center gap-1.5 font-medium">
                    <input type="checkbox" checked={formAsig.requiere_laboratorio} onChange={(e) => setFormAsig({ ...formAsig, requiere_laboratorio: e.target.checked })} />
                    Requiere Lab
                  </label>
                </div>
                <button
                  onClick={() => enviarFormulario("/asignaturas", formAsig)}
                  className="mt-3 w-full py-2 rounded-lg bg-indigo-600 text-white text-xs font-bold hover:bg-indigo-700 cursor-pointer"
                >
                  Guardar Asignatura
                </button>
              </div>
            </div>

            {/* Vincular Docente - Materia - Paralelo */}
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
              <h4 className="font-bold text-sm mb-3">Asignar Carga Académica (Docente + Asignatura + Paralelo)</h4>
              <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
                <select value={formCarga.paralelo_id} onChange={(e) => setFormCarga({ ...formCarga, paralelo_id: Number(e.target.value) })} className="p-2.5 border rounded-lg">
                  {paralelos.map((p) => (
                    <option key={p.id} value={p.id}>[{p.carrera_codigo}] Nivel {p.nivel}-{p.codigo} ({p.jornada})</option>
                  ))}
                </select>
                <select value={formCarga.asignatura_id} onChange={(e) => setFormCarga({ ...formCarga, asignatura_id: Number(e.target.value) })} className="p-2.5 border rounded-lg">
                  {asignaturas.map((a) => (
                    <option key={a.id} value={a.id}>{a.codigo} - {a.nombre} ({a.horas_semanales}h)</option>
                  ))}
                </select>
                <select value={formCarga.docente_id} onChange={(e) => setFormCarga({ ...formCarga, docente_id: Number(e.target.value) })} className="p-2.5 border rounded-lg">
                  {docentes.map((d) => (
                    <option key={d.id} value={d.id}>{d.nombres} (Tope {d.max_horas_docencia}h)</option>
                  ))}
                </select>
                <button
                  onClick={() => enviarFormulario("/asignaciones", { ...formCarga, periodo_id: periodoId })}
                  className="py-2.5 px-4 rounded-lg bg-slate-900 text-white font-bold hover:bg-slate-800 cursor-pointer"
                >
                  Vincular Carga
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ==================== PESTAÑA 4: ADMIN MULTI-CARRERA ==================== */}
        {pestana === "admin" && usuario.rol === "ADMIN" && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Crear Carrera */}
              <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
                <h4 className="font-bold text-sm mb-3 flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-purple-600" /> Registrar Nueva Carrera en la Facultad
                </h4>
                <div className="grid grid-cols-3 gap-2.5 text-xs">
                  <input placeholder="Código (ej. IA)" value={formCarrera.codigo} onChange={(e) => setFormCarrera({ ...formCarrera, codigo: e.target.value })} className="p-2 border rounded-lg" />
                  <input placeholder="Nombre de Carrera" value={formCarrera.nombre} onChange={(e) => setFormCarrera({ ...formCarrera, nombre: e.target.value })} className="p-2 border rounded-lg col-span-2" />
                </div>
                <button
                  onClick={() => enviarFormulario("/admin/carreras", formCarrera, () => setFormCarrera({ codigo: "", nombre: "" }))}
                  className="mt-3 w-full py-2 rounded-lg bg-purple-600 text-white text-xs font-bold hover:bg-purple-700 cursor-pointer"
                >
                  Crear Carrera
                </button>
              </div>

              {/* Crear Coordinador Multi-Carrera */}
              <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
                <h4 className="font-bold text-sm mb-3 flex items-center gap-2">
                  <UserCheck className="w-4 h-4 text-purple-600" /> Crear Coordinador y Asignar Múltiples Carreras
                </h4>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <input placeholder="Cédula" value={formCoord.cedula} maxLength={10} inputMode="numeric" onChange={(e) => setFormCoord({ ...formCoord, cedula: e.target.value.replace(/\D/g, "").slice(0, 10) })} className="p-2 border rounded-lg" />
                  <input placeholder="Nombres completos" value={formCoord.nombres} onChange={(e) => setFormCoord({ ...formCoord, nombres: e.target.value })} className="p-2 border rounded-lg" />
                  <input placeholder="Correo institucional" value={formCoord.correo} onChange={(e) => setFormCoord({ ...formCoord, correo: e.target.value })} className="p-2 border rounded-lg col-span-2" />
                </div>
                <div className="mt-2.5 flex flex-wrap gap-2 text-xs">
                  {carreras.map((c) => {
                    const marcada = formCoord.carreras_ids.includes(c.id);
                    return (
                      <label key={c.id} className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 border border-slate-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={marcada}
                          onChange={(e) => {
                            const ids = e.target.checked
                              ? [...formCoord.carreras_ids, c.id]
                              : formCoord.carreras_ids.filter((id) => id !== c.id);
                            setFormCoord({ ...formCoord, carreras_ids: ids });
                          }}
                        />
                        {c.codigo}
                      </label>
                    );
                  })}
                </div>
                <button
                  onClick={() => enviarFormulario("/admin/coordinadores", formCoord, () => setFormCoord({ cedula: "", nombres: "", correo: "", carreras_ids: [1] }))}
                  className="mt-3 w-full py-2 rounded-lg bg-purple-600 text-white text-xs font-bold hover:bg-purple-700 cursor-pointer"
                >
                  Crear Coordinador Multi-Carrera
                </button>
              </div>
            </div>

            {/* Control de Periodos y Coordinadores Activos */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
                <h4 className="font-bold text-sm mb-3">Control de Estados de Periodos Académicos</h4>
                <div className="space-y-2 text-xs">
                  {periodos.map((p) => (
                    <div key={p.id} className="flex items-center justify-between p-2.5 rounded-lg bg-slate-50 border">
                      <span className="font-bold">{p.codigo}</span>
                      <select
                        value={p.estado}
                        onChange={(e) => cambiarEstadoPeriodo(p.id, e.target.value)}
                        className="px-2.5 py-1 rounded border font-bold bg-white"
                      >
                        <option value="PLANIFICACION">PLANIFICACION</option>
                        <option value="ACTIVO">ACTIVO</option>
                        <option value="CERRADO">CERRADO</option>
                      </select>
                    </div>
                  ))}
                </div>
              </div>

              <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
                <h4 className="font-bold text-sm mb-3">Coordinadores Registrados</h4>
                <div className="space-y-2 text-xs">
                  {coordinadores.map((c) => (
                    <div key={c.id} className="p-2.5 rounded-lg bg-slate-50 border flex items-center justify-between">
                      <div>
                        <p className="font-bold">{c.nombres}</p>
                        <p className="text-slate-500">{c.correo}</p>
                      </div>
                      <span className="px-2 py-1 rounded bg-purple-100 text-purple-800 font-bold">
                        {c.carreras.join(", ") || "Sin asignar"}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* MODAL DE ASIGNACIÓN MANUAL */}
      {modalManual && (() => {
        const asigSel = asignaciones.find((a) => a.id === Number(formManual.asignacion_id)) || asignaciones[0];
        const espaciosValidos = espacios.filter((e) =>
          asigSel ? (asigSel.requiere_laboratorio ? e.tipo === "LABORATORIO" : e.tipo === "AULA") : true
        );
        const franjasValidas = franjas.filter((f) =>
          asigSel && asigSel.paralelo_texto ? f.jornada === (asigSel.paralelo_texto.includes("VESPERTINA") ? "VESPERTINA" : "MATUTINA") : true
        );
        const espacioActual = espaciosValidos.some((e) => e.id === Number(formManual.espacio_id))
          ? formManual.espacio_id
          : (espaciosValidos[0]?.id || formManual.espacio_id);
        const franjaActual = franjasValidas.some((f) => f.id === Number(formManual.franja_id))
          ? formManual.franja_id
          : (franjasValidas[0]?.id || formManual.franja_id);

        return (
          <div className="fixed inset-0 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4 z-50 no-print">
            <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200">
              <div className="flex items-center justify-between mb-1">
                <h3 className="font-bold text-base text-slate-900">Asignar Clase Manualmente</h3>
                <button
                  type="button"
                  onClick={() => {
                    setModalManual(false);
                    setErrorModal(null);
                  }}
                  className="text-slate-400 hover:text-slate-700 text-sm font-bold cursor-pointer"
                >
                  ✕
                </button>
              </div>
              <p className="text-xs text-slate-500 mb-4">
                Los horarios y espacios se filtran automáticamente según la jornada y tipo de materia.
              </p>

              {errorModal && (
                <div className="mb-4 p-3.5 rounded-xl bg-amber-50 border border-amber-300 text-amber-950 text-xs flex items-start gap-2.5">
                  <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-bold text-amber-900">Horario no disponible</p>
                    <p className="mt-0.5 leading-relaxed">{errorModal}</p>
                  </div>
                </div>
              )}

              <form
                onSubmit={(e) => {
                  formManual.espacio_id = Number(espacioActual);
                  formManual.franja_id = Number(franjaActual);
                  guardarBloqueManual(e);
                }}
                className="space-y-3.5 text-xs"
              >
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Materia y Paralelo</label>
                  <select
                    value={formManual.asignacion_id}
                    onChange={(e) => {
                      const nuevaAsigId = Number(e.target.value);
                      const nuevaAsig = asignaciones.find((a) => a.id === nuevaAsigId);
                      const espOk = espacios.find((sp) =>
                        nuevaAsig ? (nuevaAsig.requiere_laboratorio ? sp.tipo === "LABORATORIO" : sp.tipo === "AULA") : true
                      );
                      const frOk = franjas.find((fr) =>
                        nuevaAsig ? fr.jornada === (nuevaAsig.paralelo_texto.includes("VESPERTINA") ? "VESPERTINA" : "MATUTINA") : true
                      );
                      setErrorModal(null);
                      setFormManual({
                        asignacion_id: nuevaAsigId,
                        espacio_id: espOk ? espOk.id : formManual.espacio_id,
                        franja_id: frOk ? frOk.id : formManual.franja_id,
                      });
                    }}
                    className="w-full p-2.5 border border-slate-300 rounded-lg bg-slate-50 font-medium"
                  >
                    {asignaciones.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.paralelo_texto} — {a.asignatura_nombre} ({a.docente_nombre})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Día y Hora Disponibles</label>
                  <select
                    value={franjaActual}
                    onChange={(e) => {
                      setErrorModal(null);
                      setFormManual({ ...formManual, franja_id: Number(e.target.value) });
                    }}
                    className="w-full p-2.5 border border-slate-300 rounded-lg bg-slate-50 font-medium"
                  >
                    {franjasValidas.map((f) => (
                      <option key={f.id} value={f.id}>
                        {DIAS.find((d) => d.id === f.dia_semana)?.nombre} · {f.hora_inicio} a {f.hora_fin}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    {asigSel?.requiere_laboratorio ? "Laboratorio Disponible" : "Aula Disponible"}
                  </label>
                  <select
                    value={espacioActual}
                    onChange={(e) => {
                      setErrorModal(null);
                      setFormManual({ ...formManual, espacio_id: Number(e.target.value) });
                    }}
                    className="w-full p-2.5 border border-slate-300 rounded-lg bg-slate-50 font-medium"
                  >
                    {espaciosValidos.map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.codigo} (Capacidad: {e.capacidad} estudiantes)
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => {
                      setModalManual(false);
                      setErrorModal(null);
                    }}
                    className="px-4 py-2 rounded-lg border border-slate-300 text-slate-700 font-semibold hover:bg-slate-50 cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-lg bg-indigo-600 text-white font-bold hover:bg-indigo-700 shadow-sm cursor-pointer"
                  >
                    Guardar y Fijar Clase
                  </button>
                </div>
              </form>
            </div>
          </div>
        );
      })()}
    </div>
  );
}

