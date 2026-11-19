"use client";

import React, { useEffect, useState } from "react";
import {
  Calendar,
  Sparkles,
  PlusCircle,
  Trash2,
  Printer,
  LogOut,
  AlertTriangle,
  CheckCircle2,
  Building2,
  Users,
  BookOpen,
  Clock,
  Lock,
  FileSpreadsheet,
  Upload,
  Download,
  Sliders,
} from "lucide-react";

const API_URL = "http://127.0.0.1:8000/api/v1";

const DIAS = [
  { id: 1, nombre: "Lunes" },
  { id: 2, nombre: "Martes" },
  { id: 3, nombre: "Miércoles" },
  { id: 4, nombre: "Jueves" },
  { id: 5, nombre: "Viernes" },
];

interface Usuario {
  id: number;
  nombres: string;
  correo: string;
  rol: "ADMIN" | "COORDINADOR" | "DOCENTE";
  carrera_id: number | null;
}

export default function SighaApp() {
  const [usuario, setUsuario] = useState<Usuario | null>(null);
  const [correo, setCorreo] = useState("coord.ti@uleam.edu.ec");
  const [password, setPassword] = useState("coord123");
  const [errorLogin, setErrorLogin] = useState("");

  const [tabPrincipal, setTabPrincipal] = useState<"HORARIOS" | "PARAMETRIZACION">("HORARIOS");
  const [periodoId, setPeriodoId] = useState<number>(1);
  const [catalogo, setCatalogo] = useState<any>(null);
  const [horarios, setHorarios] = useState<any[]>([]);
  const [cargando, setCargando] = useState(false);
  const [alerta, setAlerta] = useState<{ tipo: "ok" | "error"; texto: string } | null>(null);

  const [vistaFiltro, setVistaFiltro] = useState<"PARALELO" | "DOCENTE" | "ESPACIO">("PARALELO");
  const [idSeleccionado, setIdSeleccionado] = useState<number>(1);
  const [nivelGenerar, setNivelGenerar] = useState<string>("TODOS");

  const [modalManual, setModalManual] = useState(false);
  const [formManual, setFormManual] = useState({
    asignacion_id: 1,
    franja_id: 1,
    espacio_id: 1,
  });

  // Formularios de Parametrización
  const [nuevoDocente, setNuevoDocente] = useState({
    cedula: "",
    nombres: "",
    correo: "",
    titulo: "Ing.",
    max_horas_docencia: 20,
  });
  const [nuevoEspacio, setNuevoEspacio] = useState({
    codigo: "",
    tipo: "LABORATORIO",
    capacidad: 35,
  });
  const [nuevoParalelo, setNuevoParalelo] = useState({
    nivel: 2,
    codigo: "A",
    jornada: "MATUTINA",
    num_estudiantes: 30,
  });
  const [nuevaAsignatura, setNuevaAsignatura] = useState({
    nivel: 2,
    codigo: "",
    nombre: "",
    horas_semanales: 4,
    requiere_laboratorio: true,
  });
  const [nuevaCarga, setNuevaCarga] = useState({
    paralelo_id: 1,
    asignatura_id: 1,
    docente_id: 3,
  });

  const iniciarSesion = async (emailParam?: string, passParam?: string) => {
    setErrorLogin("");
    try {
      const res = await fetch(`${API_URL}/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          correo: emailParam || correo,
          password: passParam || password,
        }),
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.detail || "Error al iniciar sesión");
      }
      const data: Usuario = await res.json();
      setUsuario(data);
      setTabPrincipal("HORARIOS");
      if (data.rol === "DOCENTE") {
        setVistaFiltro("DOCENTE");
        setIdSeleccionado(data.id);
      } else {
        setVistaFiltro("PARALELO");
        setIdSeleccionado(1);
      }
    } catch (e: any) {
      setErrorLogin(e.message);
    }
  };

  const cargarDatos = async (pId: number) => {
    try {
      const [resCat, resHor] = await Promise.all([
        fetch(`${API_URL}/catalogo/${pId}`),
        fetch(`${API_URL}/horarios/${pId}`),
      ]);
      const catData = await resCat.json();
      const horData = await resHor.json();
      setCatalogo(catData);
      setHorarios(horData);
      if (catData.asignaciones?.length > 0) {
        setFormManual((prev) => ({
          ...prev,
          asignacion_id: catData.asignaciones[0].id,
        }));
      }
      if (catData.paralelos?.length > 0 && catData.asignaturas?.length > 0 && catData.docentes?.length > 0) {
        setNuevaCarga({
          paralelo_id: catData.paralelos[0].id,
          asignatura_id: catData.asignaturas[0].id,
          docente_id: catData.docentes[0].id,
        });
      }
    } catch (err) {
      console.error("Error cargando datos:", err);
    }
  };

  useEffect(() => {
    if (usuario) {
      cargarDatos(periodoId);
    }
  }, [usuario, periodoId]);

  const enviarRegistro = async (endpoint: string, payload: any, resetFn?: () => void) => {
    setAlerta(null);
    try {
      const res = await fetch(`${API_URL}/${endpoint}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Error al guardar.");
      setAlerta({ tipo: "ok", texto: data.mensaje });
      if (resetFn) resetFn();
      await cargarDatos(periodoId);
    } catch (e: any) {
      setAlerta({ tipo: "error", texto: e.message });
    }
  };

  const handleSubirExcel = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setAlerta(null);
    const formData = new FormData();
    formData.append("archivo", file);
    try {
      const res = await fetch(`${API_URL}/excel/importar/${periodoId}`, {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Error importando Excel.");
      setAlerta({ tipo: "ok", texto: data.mensaje });
      await cargarDatos(periodoId);
    } catch (err: any) {
      setAlerta({ tipo: "error", texto: err.message });
    } finally {
      e.target.value = "";
    }
  };

  const handleGenerarAutomatico = async () => {
    setCargando(true);
    setAlerta(null);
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
      if (!res.ok) throw new Error(data.detail || "No se pudo generar el horario.");
      setAlerta({ tipo: "ok", texto: data.mensaje });
      await cargarDatos(periodoId);
    } catch (e: any) {
      setAlerta({ tipo: "error", texto: e.message });
    } finally {
      setCargando(false);
    }
  };

  const handleAsignarManual = async (e: React.FormEvent) => {
    e.preventDefault();
    setAlerta(null);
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
      if (!res.ok) throw new Error(data.detail || "Conflicto detectado.");
      setAlerta({ tipo: "ok", texto: data.mensaje });
      setModalManual(false);
      await cargarDatos(periodoId);
    } catch (e: any) {
      setAlerta({ tipo: "error", texto: e.message });
    }
  };

  const handleEliminarBloque = async (bloqueId: number) => {
    try {
      await fetch(`${API_URL}/horarios/${bloqueId}`, { method: "DELETE" });
      await cargarDatos(periodoId);
    } catch (e) {
      console.error(e);
    }
  };

  if (!usuario) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-slate-900 border border-slate-800 rounded-2xl p-8 shadow-2xl">
          <div className="flex items-center gap-3 mb-6">
            <div className="bg-blue-600 p-3 rounded-xl">
              <Calendar className="w-7 h-7 text-white" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-white tracking-tight">SIGHA</h1>
              <p className="text-xs text-slate-400">
                Sistema Inteligente de Gestión de Horarios Académicos
              </p>
            </div>
          </div>

          {errorLogin && (
            <div className="mb-4 p-3 rounded-lg bg-red-950/60 border border-red-800 text-red-300 text-sm">
              {errorLogin}
            </div>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              iniciarSesion();
            }}
            className="space-y-4"
          >
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                Correo Institucional
              </label>
              <input
                type="email"
                value={correo}
                onChange={(e) => setCorreo(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg bg-slate-800 border border-slate-700 text-white text-sm focus:outline-none focus:border-blue-500"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Contraseña</label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg bg-slate-800 border border-slate-700 text-white text-sm focus:outline-none focus:border-blue-500"
              />
            </div>
            <button
              type="submit"
              className="w-full py-2.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-semibold text-sm transition cursor-pointer"
            >
              Ingresar a la Plataforma
            </button>
          </form>

          <div className="mt-6 pt-5 border-t border-slate-800">
            <p className="text-xs text-slate-400 mb-3 text-center">
              Acceso rápido por rol (Demo Universitaria):
            </p>
            <div className="grid grid-cols-3 gap-2">
              <button
                onClick={() => iniciarSesion("coord.ti@uleam.edu.ec", "coord123")}
                className="py-2 px-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-blue-400 font-medium border border-slate-700 cursor-pointer"
              >
                Coordinador
              </button>
              <button
                onClick={() => iniciarSesion("cmendoza@uleam.edu.ec", "doc123")}
                className="py-2 px-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-emerald-400 font-medium border border-slate-700 cursor-pointer"
              >
                Docente
              </button>
              <button
                onClick={() => iniciarSesion("admin@uleam.edu.ec", "admin123")}
                className="py-2 px-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-purple-400 font-medium border border-slate-700 cursor-pointer"
              >
                Admin
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const periodoActual = catalogo?.periodos?.find((p: any) => p.id === periodoId);
  const nivelesDisponibles: number[] = Array.from(
    new Set<number>((catalogo?.paralelos || []).map((p: any) => Number(p.nivel)))
  ).sort((a, b) => a - b);

  const bloquesFiltrados = horarios.filter((b) => {
    if (vistaFiltro === "PARALELO") return b.paralelo_id === idSeleccionado;
    if (vistaFiltro === "DOCENTE") return b.docente_id === idSeleccionado;
    if (vistaFiltro === "ESPACIO") return b.espacio_id === idSeleccionado;
    return true;
  });

  const docenteSeleccionadoObj = catalogo?.docentes?.find((d: any) => d.id === idSeleccionado);
  const horasDocenteVista = vistaFiltro === "DOCENTE" ? bloquesFiltrados.length * 2 : 0;

  const paraleloObj = catalogo?.paralelos?.find((p: any) => p.id === idSeleccionado);
  const jornadaMostrar =
    vistaFiltro === "PARALELO" && paraleloObj ? paraleloObj.jornada : "TODAS";

  const franjasFiltradas = (catalogo?.franjas || []).filter(
    (f: any) => jornadaMostrar === "TODAS" || f.jornada === jornadaMostrar
  );

  const horasUnicas: string[] = Array.from(
    new Set(franjasFiltradas.map((f: any) => `${f.hora_inicio} - ${f.hora_fin}`))
  );

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="bg-slate-900 text-white px-6 py-4 flex flex-wrap items-center justify-between gap-4 shadow print:hidden">
        <div className="flex items-center gap-3">
          <div className="bg-blue-600 p-2 rounded-lg">
            <Calendar className="w-6 h-6 text-white" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="font-bold text-lg">SIGHA</h1>
              <span className="text-xs px-2 py-0.5 rounded-full bg-blue-500/20 text-blue-300 border border-blue-500/30">
                Carrera TI
              </span>
            </div>
            <p className="text-xs text-slate-400">
              {usuario.nombres} • <span className="text-amber-400 font-semibold">{usuario.rol}</span>
            </p>
          </div>
        </div>

        {/* Navegación Principal */}
        {usuario.rol !== "DOCENTE" && (
          <div className="flex items-center gap-2 bg-slate-800 p-1 rounded-xl border border-slate-700">
            <button
              onClick={() => setTabPrincipal("HORARIOS")}
              className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                tabPrincipal === "HORARIOS"
                  ? "bg-blue-600 text-white"
                  : "text-slate-300 hover:text-white"
              }`}
            >
              <Calendar className="w-4 h-4" />
              Matriz de Horarios
            </button>
            <button
              onClick={() => setTabPrincipal("PARAMETRIZACION")}
              className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                tabPrincipal === "PARAMETRIZACION"
                  ? "bg-blue-600 text-white"
                  : "text-slate-300 hover:text-white"
              }`}
            >
              <Sliders className="w-4 h-4" />
              Parametrización y Excel
            </button>
          </div>
        )}

        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 bg-slate-800 px-3 py-1.5 rounded-lg border border-slate-700">
            <span className="text-xs text-slate-400">Periodo:</span>
            <select
              value={periodoId}
              onChange={(e) => setPeriodoId(Number(e.target.value))}
              className="bg-transparent text-sm font-semibold text-white focus:outline-none"
            >
              {(catalogo?.periodos || []).map((p: any) => (
                <option key={p.id} value={p.id} className="bg-slate-900">
                  {p.codigo} ({p.estado})
                </option>
              ))}
            </select>
          </div>

          <button
            onClick={() => window.print()}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium border border-slate-700 cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            Exportar PDF
          </button>

          <button
            onClick={() => setUsuario(null)}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-red-600/20 hover:bg-red-600/30 text-red-300 text-xs font-medium border border-red-500/30 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            Salir
          </button>
        </div>
      </header>

      <main className="max-w-7xl mx-auto p-6 space-y-6">
        {alerta && (
          <div
            className={`p-4 rounded-xl border flex items-center justify-between ${
              alerta.tipo === "ok"
                ? "bg-emerald-50 border-emerald-300 text-emerald-900"
                : "bg-red-50 border-red-300 text-red-900"
            }`}
          >
            <div className="flex items-center gap-3">
              {alerta.tipo === "ok" ? (
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
              ) : (
                <AlertTriangle className="w-5 h-5 text-red-600 shrink-0" />
              )}
              <span className="text-sm font-medium">{alerta.texto}</span>
            </div>
            <button onClick={() => setAlerta(null)} className="text-xs underline cursor-pointer">
              Cerrar
            </button>
          </div>
        )}

        {/* ==================== VISTA 1: TABLERO DE HORARIOS ==================== */}
        {tabPrincipal === "HORARIOS" && (
          <>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 print:hidden">
              <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex items-center gap-3">
                <div className="p-2.5 bg-blue-50 text-blue-600 rounded-lg">
                  <Users className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-xs text-slate-500">Paralelos Activos</p>
                  <p className="text-xl font-bold">{catalogo?.paralelos?.length || 0}</p>
                </div>
              </div>
              <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex items-center gap-3">
                <div className="p-2.5 bg-emerald-50 text-emerald-600 rounded-lg">
                  <BookOpen className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-xs text-slate-500">Bloques Agendados</p>
                  <p className="text-xl font-bold">{horarios.length}</p>
                </div>
              </div>
              <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex items-center gap-3">
                <div className="p-2.5 bg-amber-50 text-amber-600 rounded-lg">
                  <Building2 className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-xs text-slate-500">Aulas y Laboratorios</p>
                  <p className="text-xl font-bold">{catalogo?.espacios?.length || 0}</p>
                </div>
              </div>
              <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex items-center gap-3">
                <div className="p-2.5 bg-purple-50 text-purple-600 rounded-lg">
                  <Clock className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-xs text-slate-500">Estado Periodo</p>
                  <p className="text-sm font-bold text-slate-800">{periodoActual?.estado}</p>
                </div>
              </div>
            </div>

            {usuario.rol !== "DOCENTE" && (
              <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs flex flex-wrap items-center justify-between gap-4 print:hidden">
                <div>
                  <h2 className="font-bold text-slate-800 flex items-center gap-2">
                    <Sparkles className="w-5 h-5 text-blue-600" />
                    Motor de Generación Automática (OR-Tools CP-SAT)
                  </h2>
                  <p className="text-xs text-slate-500">
                    Construye horarios sin cruces respetando laboratorios, jornadas y tope de 20h docentes.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <select
                    value={nivelGenerar}
                    onChange={(e) => setNivelGenerar(e.target.value)}
                    className="px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
                  >
                    <option value="TODOS">Toda la Carrera (Todos los niveles)</option>
                    {nivelesDisponibles.map((niv) => (
                      <option key={niv} value={String(niv)}>
                        Solo Nivel {niv} (Respeta otros niveles)
                      </option>
                    ))}
                  </select>

                  <button
                    onClick={handleGenerarAutomatico}
                    disabled={cargando}
                    className="flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold shadow-xs transition cursor-pointer disabled:opacity-50"
                  >
                    <Sparkles className="w-4 h-4" />
                    {cargando ? "Optimizando..." : "Generar Horarios"}
                  </button>

                  <button
                    onClick={() => setModalManual(true)}
                    className="flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold cursor-pointer"
                  >
                    <PlusCircle className="w-4 h-4" />
                    Asignación Manual
                  </button>
                </div>
              </div>
            )}

            <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4 print:hidden">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold uppercase text-slate-400">Ver horario por:</span>
                  {(["PARALELO", "DOCENTE", "ESPACIO"] as const).map((modo) => (
                    <button
                      key={modo}
                      onClick={() => {
                        setVistaFiltro(modo);
                        if (modo === "PARALELO" && catalogo?.paralelos?.[0])
                          setIdSeleccionado(catalogo.paralelos[0].id);
                        if (modo === "DOCENTE" && catalogo?.docentes?.[0])
                          setIdSeleccionado(catalogo.docentes[0].id);
                        if (modo === "ESPACIO" && catalogo?.espacios?.[0])
                          setIdSeleccionado(catalogo.espacios[0].id);
                      }}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                        vistaFiltro === modo
                          ? "bg-blue-600 text-white"
                          : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                      }`}
                    >
                      {modo === "PARALELO"
                        ? "Paralelo / Nivel"
                        : modo === "DOCENTE"
                        ? "Perfil Docente"
                        : "Aula / Laboratorio"}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-3">
                  {vistaFiltro === "PARALELO" && (
                    <select
                      value={idSeleccionado}
                      onChange={(e) => setIdSeleccionado(Number(e.target.value))}
                      className="px-3 py-1.5 rounded-lg border border-slate-300 text-sm font-medium"
                    >
                      {(catalogo?.paralelos || []).map((p: any) => (
                        <option key={p.id} value={p.id}>
                          Nivel {p.nivel} - Paralelo {p.codigo} ({p.jornada})
                        </option>
                      ))}
                    </select>
                  )}

                  {vistaFiltro === "DOCENTE" && (
                    <div className="flex items-center gap-3">
                      <select
                        value={idSeleccionado}
                        onChange={(e) => setIdSeleccionado(Number(e.target.value))}
                        className="px-3 py-1.5 rounded-lg border border-slate-300 text-sm font-medium"
                      >
                        {(catalogo?.docentes || []).map((d: any) => (
                          <option key={d.id} value={d.id}>
                            {d.nombres} (Tope: {d.max_horas_docencia}h)
                          </option>
                        ))}
                      </select>
                      <span className="text-xs px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 font-semibold">
                        Carga asignada: {horasDocenteVista}h / {docenteSeleccionadoObj?.max_horas_docencia || 20}h
                      </span>
                    </div>
                  )}

                  {vistaFiltro === "ESPACIO" && (
                    <select
                      value={idSeleccionado}
                      onChange={(e) => setIdSeleccionado(Number(e.target.value))}
                      className="px-3 py-1.5 rounded-lg border border-slate-300 text-sm font-medium"
                    >
                      {(catalogo?.espacios || []).map((e: any) => (
                        <option key={e.id} value={e.id}>
                          {e.codigo} ({e.tipo} • Cap: {e.capacidad})
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-sm">
                  <thead>
                    <tr className="bg-slate-900 text-white">
                      <th className="p-3 text-left text-xs font-semibold w-32 border border-slate-700">
                        Franja Horaria
                      </th>
                      {DIAS.map((d) => (
                        <th
                          key={d.id}
                          className="p-3 text-center text-xs font-semibold border border-slate-700"
                        >
                          {d.nombre}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {horasUnicas.map((rangoHora) => (
                      <tr key={rangoHora} className="border-b border-slate-200">
                        <td className="p-3 font-semibold text-xs text-slate-600 bg-slate-50 border border-slate-200">
                          {rangoHora}
                        </td>
                        {DIAS.map((dia) => {
                          const bloque = bloquesFiltrados.find(
                            (b) =>
                              b.dia_semana === dia.id &&
                              `${b.hora_inicio} - ${b.hora_fin}` === rangoHora
                          );
                          return (
                            <td
                              key={dia.id}
                              className="p-2 border border-slate-200 align-top h-28 w-44 bg-white"
                            >
                              {bloque ? (
                                <div
                                  className={`h-full p-2.5 rounded-lg border flex flex-col justify-between ${
                                    bloque.requiere_laboratorio
                                      ? "bg-blue-50/90 border-blue-300"
                                      : "bg-emerald-50/90 border-emerald-300"
                                  }`}
                                >
                                  <div>
                                    <div className="flex items-start justify-between gap-1">
                                      <span className="text-[11px] font-bold uppercase text-slate-500">
                                        {bloque.asignatura_codigo} • N{bloque.nivel}-{bloque.paralelo_codigo}
                                      </span>
                                      {bloque.fijado_manualmente && (
                                        <span title="Fijado manualmente">
                                          <Lock className="w-3.5 h-3.5 text-amber-600" />
                                        </span>
                                      )}
                                    </div>
                                    <p className="font-bold text-xs text-slate-900 mt-0.5 leading-snug">
                                      {bloque.asignatura_nombre}
                                    </p>
                                    <p className="text-[11px] text-slate-600 mt-1">
                                      {bloque.docente_nombre}
                                    </p>
                                  </div>

                                  <div className="flex items-center justify-between mt-2 pt-1.5 border-t border-slate-200/70">
                                    <span className="text-[11px] font-semibold px-1.5 py-0.5 rounded bg-white text-slate-700 border border-slate-200">
                                      {bloque.espacio_codigo}
                                    </span>
                                    {usuario.rol !== "DOCENTE" && (
                                      <button
                                        onClick={() => handleEliminarBloque(bloque.id)}
                                        className="text-slate-400 hover:text-red-600 print:hidden cursor-pointer"
                                        title="Eliminar bloque"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    )}
                                  </div>
                                </div>
                              ) : (
                                <div className="h-full flex items-center justify-center text-[11px] text-slate-300">
                                  Libre
                                </div>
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
          </>
        )}

        {/* ==================== VISTA 2: PARAMETRIZACIÓN Y EXCEL ==================== */}
        {tabPrincipal === "PARAMETRIZACION" && usuario.rol !== "DOCENTE" && (
          <div className="space-y-6">
            {/* Banner Importación Masiva Excel (Patrón Adapter) */}
            <div className="bg-slate-900 text-white p-6 rounded-2xl flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <div className="p-3 bg-emerald-500/20 text-emerald-400 rounded-xl border border-emerald-500/30">
                  <FileSpreadsheet className="w-6 h-6" />
                </div>
                <div>
                  <h2 className="font-bold text-base">
                    Migración Rápida desde Excel Institucional (Patrón Adapter)
                  </h2>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Descarga la plantilla oficial, llena tus docentes, aulas, paralelos y materias, y súbela en un clic.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <a
                  href={`${API_URL}/excel/plantilla`}
                  className="flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold border border-slate-700"
                >
                  <Download className="w-4 h-4 text-emerald-400" />
                  Descargar Plantilla .XLSX
                </a>

                <label className="flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold cursor-pointer">
                  <Upload className="w-4 h-4" />
                  Subir Excel y Cargar Todo
                  <input type="file" accept=".xlsx" onChange={handleSubirExcel} className="hidden" />
                </label>
              </div>
            </div>

            {/* Grid de Formularios de Registro */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {/* 1. Registrar Docente */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  enviarRegistro("docentes", nuevoDocente, () =>
                    setNuevoDocente({ cedula: "", nombres: "", correo: "", titulo: "Ing.", max_horas_docencia: 20 })
                  );
                }}
                className="bg-white p-5 rounded-xl border border-slate-200 space-y-3"
              >
                <h3 className="font-bold text-sm text-slate-800">1. Registrar Docente</h3>
                <input
                  required
                  placeholder="Cédula (ej. 1312345678)"
                  value={nuevoDocente.cedula}
                  onChange={(e) => setNuevoDocente({ ...nuevoDocente, cedula: e.target.value })}
                  className="w-full p-2 rounded-lg border border-slate-300 text-xs"
                />
                <input
                  required
                  placeholder="Nombres completos"
                  value={nuevoDocente.nombres}
                  onChange={(e) => setNuevoDocente({ ...nuevoDocente, nombres: e.target.value })}
                  className="w-full p-2 rounded-lg border border-slate-300 text-xs"
                />
                <input
                  required
                  type="email"
                  placeholder="Correo institucional"
                  value={nuevoDocente.correo}
                  onChange={(e) => setNuevoDocente({ ...nuevoDocente, correo: e.target.value })}
                  className="w-full p-2 rounded-lg border border-slate-300 text-xs"
                />
                <div className="flex items-center gap-2">
                  <label className="text-xs text-slate-500 shrink-0">Tope horas clase/sem:</label>
                  <input
                    type="number"
                    min={1}
                    max={40}
                    value={nuevoDocente.max_horas_docencia}
                    onChange={(e) =>
                      setNuevoDocente({ ...nuevoDocente, max_horas_docencia: Number(e.target.value) })
                    }
                    className="w-full p-2 rounded-lg border border-slate-300 text-xs"
                  />
                </div>
                <button className="w-full py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer">
                  Guardar Docente
                </button>
              </form>

              {/* 2. Registrar Aula o Laboratorio */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  enviarRegistro("espacios", nuevoEspacio, () =>
                    setNuevoEspacio({ codigo: "", tipo: "LABORATORIO", capacidad: 35 })
                  );
                }}
                className="bg-white p-5 rounded-xl border border-slate-200 space-y-3"
              >
                <h3 className="font-bold text-sm text-slate-800">2. Registrar Aula / Laboratorio</h3>
                <input
                  required
                  placeholder="Código (ej. Lab-205 o Aula-104)"
                  value={nuevoEspacio.codigo}
                  onChange={(e) => setNuevoEspacio({ ...nuevoEspacio, codigo: e.target.value })}
                  className="w-full p-2 rounded-lg border border-slate-300 text-xs"
                />
                <select
                  value={nuevoEspacio.tipo}
                  onChange={(e) => setNuevoEspacio({ ...nuevoEspacio, tipo: e.target.value })}
                  className="w-full p-2 rounded-lg border border-slate-300 text-xs"
                >
                  <option value="LABORATORIO">LABORATORIO DE CÓMPUTO</option>
                  <option value="AULA">AULA TEÓRICA</option>
                </select>
                <div className="flex items-center gap-2">
                  <label className="text-xs text-slate-500 shrink-0">Capacidad (aforo):</label>
                  <input
                    type="number"
                    min={5}
                    max={120}
                    value={nuevoEspacio.capacidad}
                    onChange={(e) =>
                      setNuevoEspacio({ ...nuevoEspacio, capacidad: Number(e.target.value) })
                    }
                    className="w-full p-2 rounded-lg border border-slate-300 text-xs"
                  />
                </div>
                <button className="w-full py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer">
                  Guardar Espacio Físico
                </button>
              </form>

              {/* 3. Registrar Paralelo */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  enviarRegistro("paralelos", { ...nuevoParalelo, periodo_id: periodoId });
                }}
                className="bg-white p-5 rounded-xl border border-slate-200 space-y-3"
              >
                <h3 className="font-bold text-sm text-slate-800">3. Crear Paralelo por Nivel</h3>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="number"
                    min={1}
                    max={10}
                    placeholder="Nivel (1-9)"
                    value={nuevoParalelo.nivel}
                    onChange={(e) => setNuevoParalelo({ ...nuevoParalelo, nivel: Number(e.target.value) })}
                    className="w-full p-2 rounded-lg border border-slate-300 text-xs"
                  />
                  <input
                    required
                    placeholder="Paralelo (A, B, C)"
                    value={nuevoParalelo.codigo}
                    onChange={(e) => setNuevoParalelo({ ...nuevoParalelo, codigo: e.target.value })}
                    className="w-full p-2 rounded-lg border border-slate-300 text-xs"
                  />
                </div>
                <select
                  value={nuevoParalelo.jornada}
                  onChange={(e) => setNuevoParalelo({ ...nuevoParalelo, jornada: e.target.value })}
                  className="w-full p-2 rounded-lg border border-slate-300 text-xs"
                >
                  <option value="MATUTINA">JORNADA MATUTINA</option>
                  <option value="VESPERTINA">JORNADA VESPERTINA</option>
                </select>
                <input
                  type="number"
                  placeholder="Estudiantes inscritos"
                  value={nuevoParalelo.num_estudiantes}
                  onChange={(e) =>
                    setNuevoParalelo({ ...nuevoParalelo, num_estudiantes: Number(e.target.value) })
                  }
                  className="w-full p-2 rounded-lg border border-slate-300 text-xs"
                />
                <button className="w-full py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer">
                  Guardar Paralelo
                </button>
              </form>

              {/* 4. Registrar Asignatura */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  enviarRegistro("asignaturas", nuevaAsignatura, () =>
                    setNuevaAsignatura({ nivel: 2, codigo: "", nombre: "", horas_semanales: 4, requiere_laboratorio: true })
                  );
                }}
                className="bg-white p-5 rounded-xl border border-slate-200 space-y-3"
              >
                <h3 className="font-bold text-sm text-slate-800">4. Registrar Asignatura</h3>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="number"
                    min={1}
                    max={10}
                    placeholder="Nivel"
                    value={nuevaAsignatura.nivel}
                    onChange={(e) => setNuevaAsignatura({ ...nuevaAsignatura, nivel: Number(e.target.value) })}
                    className="w-full p-2 rounded-lg border border-slate-300 text-xs"
                  />
                  <input
                    required
                    placeholder="Código (TI-201)"
                    value={nuevaAsignatura.codigo}
                    onChange={(e) => setNuevaAsignatura({ ...nuevaAsignatura, codigo: e.target.value })}
                    className="w-full p-2 rounded-lg border border-slate-300 text-xs"
                  />
                </div>
                <input
                  required
                  placeholder="Nombre de la asignatura"
                  value={nuevaAsignatura.nombre}
                  onChange={(e) => setNuevaAsignatura({ ...nuevaAsignatura, nombre: e.target.value })}
                  className="w-full p-2 rounded-lg border border-slate-300 text-xs"
                />
                <div className="flex items-center justify-between gap-2">
                  <input
                    type="number"
                    min={2}
                    max={10}
                    step={2}
                    value={nuevaAsignatura.horas_semanales}
                    onChange={(e) =>
                      setNuevaAsignatura({ ...nuevaAsignatura, horas_semanales: Number(e.target.value) })
                    }
                    className="w-24 p-2 rounded-lg border border-slate-300 text-xs"
                  />
                  <label className="flex items-center gap-1.5 text-xs text-slate-700">
                    <input
                      type="checkbox"
                      checked={nuevaAsignatura.requiere_laboratorio}
                      onChange={(e) =>
                        setNuevaAsignatura({ ...nuevaAsignatura, requiere_laboratorio: e.target.checked })
                      }
                    />
                    Requiere Laboratorio
                  </label>
                </div>
                <button className="w-full py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer">
                  Guardar Asignatura
                </button>
              </form>

              {/* 5. Vincular Carga Académica */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  enviarRegistro("asignaciones", { ...nuevaCarga, periodo_id: periodoId });
                }}
                className="bg-white p-5 rounded-xl border border-slate-200 space-y-3 md:col-span-2"
              >
                <h3 className="font-bold text-sm text-slate-800">
                  5. Asignar Carga Docente (Paralelo + Materia + Docente)
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 mb-1">Paralelo</label>
                    <select
                      value={nuevaCarga.paralelo_id}
                      onChange={(e) => setNuevaCarga({ ...nuevaCarga, paralelo_id: Number(e.target.value) })}
                      className="w-full p-2 rounded-lg border border-slate-300 text-xs"
                    >
                      {(catalogo?.paralelos || []).map((p: any) => (
                        <option key={p.id} value={p.id}>
                          Nivel {p.nivel} - {p.codigo} ({p.jornada})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 mb-1">Asignatura</label>
                    <select
                      value={nuevaCarga.asignatura_id}
                      onChange={(e) => setNuevaCarga({ ...nuevaCarga, asignatura_id: Number(e.target.value) })}
                      className="w-full p-2 rounded-lg border border-slate-300 text-xs"
                    >
                      {(catalogo?.asignaturas || []).map((a: any) => (
                        <option key={a.id} value={a.id}>
                          N{a.nivel} • {a.nombre} ({a.horas_semanales}h)
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 mb-1">Docente</label>
                    <select
                      value={nuevaCarga.docente_id}
                      onChange={(e) => setNuevaCarga({ ...nuevaCarga, docente_id: Number(e.target.value) })}
                      className="w-full p-2 rounded-lg border border-slate-300 text-xs"
                    >
                      {(catalogo?.docentes || []).map((d: any) => (
                        <option key={d.id} value={d.id}>
                          {d.nombres}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <button className="px-5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer">
                  Vincular Carga Académica
                </button>
              </form>
            </div>
          </div>
        )}
      </main>

      {/* MODAL DE ASIGNACIÓN MANUAL */}
      {modalManual && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-xl">
            <h3 className="font-bold text-lg text-slate-900">
              Asignación Manual (Validador en Vivo)
            </h3>
            <p className="text-xs text-slate-500">
              Pasa por la cadena de validación: Periodo Activo, Jornada, Laboratorio/Aforo, Tope 20h y Cruces.
            </p>
            <form onSubmit={handleAsignarManual} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold mb-1">
                  Asignación (Paralelo • Materia • Docente)
                </label>
                <select
                  value={formManual.asignacion_id}
                  onChange={(e) =>
                    setFormManual({ ...formManual, asignacion_id: Number(e.target.value) })
                  }
                  className="w-full p-2 rounded-lg border border-slate-300 text-sm"
                >
                  {(catalogo?.asignaciones || []).map((a: any) => (
                    <option key={a.id} value={a.id}>
                      {a.paralelo_texto} — {a.asignatura_nombre} ({a.docente_nombre})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Franja Horaria</label>
                <select
                  value={formManual.franja_id}
                  onChange={(e) =>
                    setFormManual({ ...formManual, franja_id: Number(e.target.value) })
                  }
                  className="w-full p-2 rounded-lg border border-slate-300 text-sm"
                >
                  {(catalogo?.franjas || []).map((f: any) => (
                    <option key={f.id} value={f.id}>
                      Día {f.dia_semana} ({f.jornada}) • {f.hora_inicio} - {f.hora_fin}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Aula o Laboratorio</label>
                <select
                  value={formManual.espacio_id}
                  onChange={(e) =>
                    setFormManual({ ...formManual, espacio_id: Number(e.target.value) })
                  }
                  className="w-full p-2 rounded-lg border border-slate-300 text-sm"
                >
                  {(catalogo?.espacios || []).map((esp: any) => (
                    <option key={esp.id} value={esp.id}>
                      {esp.codigo} ({esp.tipo} • Cap: {esp.capacidad})
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setModalManual(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 text-sm cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold cursor-pointer"
                >
                  Validar y Fijar Bloque
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}