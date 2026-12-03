"use client";

import React, { useState } from "react";
import {
  AlertTriangle,
  BookOpen,
  Building2,
  CheckCircle2,
  Download,
  Edit3,
  FileSpreadsheet,
  KeyRound,
  Layers,
  Link2,
  Search,
  Trash2,
  Upload,
  UserCog,
  Users,
  X,
} from "lucide-react";
import { API_URL, apiFetch } from "@/lib/api";
import { soloDigitos, validarCedulaEC, validarCorreo } from "@/lib/validators";
import {
  Asignacion,
  Asignatura,
  Carrera,
  Docente,
  Espacio,
  Paralelo,
  UsuarioSesion,
} from "@/types/sigha";
import { FormField } from "@/components/ui/FormField";
import { ConfirmModal } from "@/components/ui/ConfirmModal";

type SubTab = "docentes" | "espacios" | "paralelos" | "asignaturas" | "cargas" | "excel";

interface ParametrizationViewProps {
  usuario: UsuarioSesion;
  periodoId: number;
  periodoCerrado?: boolean;
  carreras: Carrera[];
  docentes: Docente[];
  espacios: Espacio[];
  paralelos: Paralelo[];
  asignaturas: Asignatura[];
  asignaciones: Asignacion[];
  onRefresh: () => Promise<void>;
  onSuccess: (msg: string) => void;
  onError: (msg: string) => void;
  onShowTempPassword: (info: { titulo: string; nombre: string; correo: string; clave: string }) => void;
}

export function ParametrizationView({
  usuario,
  periodoId,
  periodoCerrado = false,
  carreras,
  docentes,
  espacios,
  paralelos,
  asignaturas,
  asignaciones,
  onRefresh,
  onSuccess,
  onError,
  onShowTempPassword,
}: ParametrizationViewProps) {
  const color = usuario.institucion?.color_primario || "#1e40af";
  const [subTab, setSubTab] = useState<SubTab>("docentes");
  const [busqueda, setBusqueda] = useState("");
  const [guardando, setGuardando] = useState(false);

  // Confirmación de borrado
  const [confirmDel, setConfirmDel] = useState<{
    titulo: string;
    desc: string;
    url: string;
  } | null>(null);

  // --- Docentes ---
  const [editDocId, setEditDocId] = useState<number | null>(null);
  const [formDoc, setFormDoc] = useState({
    cedula: "",
    nombres: "",
    correo: "",
    titulo: "Mgtr.",
    max_horas_docencia: "20",
  });
  const [errDoc, setErrDoc] = useState<Record<string, string | null>>({});

  // --- Espacios ---
  const [editEspId, setEditEspId] = useState<number | null>(null);
  const [formEsp, setFormEsp] = useState({
    codigo: "",
    tipo: "LABORATORIO",
    capacidad: "35",
    recursos: "Proyector, Pizarra Acrílica",
  });
  const [errEsp, setErrEsp] = useState<Record<string, string | null>>({});

  // --- Paralelos ---
  const [editParId, setEditParId] = useState<number | null>(null);
  const [formPar, setFormPar] = useState({
    carrera_id: carreras[0]?.id || 1,
    nivel: "1",
    codigo: "A",
    jornada: "MATUTINA",
    num_estudiantes: "30",
  });
  const [errPar, setErrPar] = useState<Record<string, string | null>>({});

  // --- Asignaturas ---
  const [editAsigId, setEditAsigId] = useState<number | null>(null);
  const [formAsig, setFormAsig] = useState({
    carrera_id: carreras[0]?.id || 1,
    nivel: "1",
    codigo: "",
    nombre: "",
    horas_semanales: "4",
    requiere_laboratorio: true,
  });
  const [errAsig, setErrAsig] = useState<Record<string, string | null>>({});

  // --- Cargas ---
  const [soloNivelParalelo, setSoloNivelParalelo] = useState(true);
  const [formCarga, setFormCarga] = useState({
    paralelo_id: paralelos[0]?.id || 0,
    asignatura_id: asignaturas[0]?.id || 0,
    docente_id: docentes[0]?.id || 0,
  });
  const [cargaReasignar, setCargaReasignar] = useState<Asignacion | null>(null);
  const [nuevoDocenteId, setNuevoDocenteId] = useState<number>(0);

  // --- Excel ---
  const [carreraExcelId, setCarreraExcelId] = useState<number>(carreras[0]?.id || 0);
  const [arrastrandoArchivo, setArrastrandoArchivo] = useState(false);
  const [resultadoExcel, setResultadoExcel] = useState<{
    mensaje: string;
    advertencias: string[];
  } | null>(null);

  const q = busqueda.trim().toLowerCase();
  const carreraParEfectiva = carreras.some((c) => c.id === formPar.carrera_id)
    ? formPar.carrera_id
    : carreras[0]?.id || 0;
  const carreraAsigEfectiva = carreras.some((c) => c.id === formAsig.carrera_id)
    ? formAsig.carrera_id
    : carreras[0]?.id || 0;
  const carreraExcelEfectiva = carreras.some((c) => c.id === carreraExcelId)
    ? carreraExcelId
    : carreras[0]?.id || 0;
  const docenteCargaEfectivo = docentes.some((d) => d.id === formCarga.docente_id)
    ? formCarga.docente_id
    : docentes[0]?.id || 0;

  const horasAsignadasDocente = (docId: number) =>
    asignaciones.filter((a) => a.docente_id === docId).reduce((acc, a) => acc + a.horas_semanales, 0);

  // Paralelo activo en Cargas y materias filtradas
  const paraleloCargaObj =
    paralelos.find((p) => p.id === (formCarga.paralelo_id || paralelos[0]?.id)) || paralelos[0];
  const asignaturasParaCarga = paralelos.length
    ? asignaturas.filter((a) => {
        if (!paraleloCargaObj) return true;
        if (a.carrera_id !== paraleloCargaObj.carrera_id) return false;
        return soloNivelParalelo ? a.nivel === paraleloCargaObj.nivel : true;
      })
    : asignaturas;
  const asignaturaCargaEfectiva = asignaturasParaCarga.some((a) => a.id === formCarga.asignatura_id)
    ? formCarga.asignatura_id
    : asignaturasParaCarga[0]?.id || 0;

  // --- Handlers ---
  const guardarDocente = async (e: React.FormEvent) => {
    e.preventDefault();
    const topeNum = parseInt(formDoc.max_horas_docencia, 10);
    const errs: Record<string, string | null> = {
      cedula: validarCedulaEC(formDoc.cedula),
      nombres:
        formDoc.nombres.trim().length < 5 || !/[a-zA-ZáéíóúÁÉÍÓÚñÑ]{3,}/.test(formDoc.nombres)
          ? "Ingresa nombres y apellidos válidos (mín. 5 letras)."
          : null,
      correo: validarCorreo(formDoc.correo),
      max_horas_docencia:
        isNaN(topeNum) || topeNum < 1 || topeNum > 40 ? "Ingresa un valor entre 1 y 40 horas." : null,
    };
    setErrDoc(errs);
    if (Object.values(errs).some(Boolean)) return;

    setGuardando(true);
    try {
      const payload = {
        cedula: formDoc.cedula.trim(),
        nombres: formDoc.nombres.trim(),
        correo: formDoc.correo.trim().toLowerCase(),
        titulo: formDoc.titulo.trim() || "Ing.",
        max_horas_docencia: topeNum,
        carrera_id: carreras[0]?.id || null,
      };
      if (editDocId) {
        const res = await apiFetch<{ mensaje: string }>(`/docentes/${editDocId}`, {
          method: "PUT",
          body: JSON.stringify(payload),
        });
        onSuccess(res.mensaje);
        setEditDocId(null);
      } else {
        const res = await apiFetch<{ mensaje: string; clave_temporal?: string }>("/docentes", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        onSuccess(res.mensaje);
        if (res.clave_temporal) {
          onShowTempPassword({
            titulo: "Docente registrado",
            nombre: payload.nombres,
            correo: payload.correo,
            clave: res.clave_temporal,
          });
        }
      }
      setFormDoc({ cedula: "", nombres: "", correo: "", titulo: "Mgtr.", max_horas_docencia: "20" });
      await onRefresh();
    } catch (err: any) {
      onError(err.message);
    } finally {
      setGuardando(false);
    }
  };

  const resetearClaveDocente = async (doc: Docente) => {
    try {
      const res = await apiFetch<{ mensaje: string; clave_temporal: string }>(
        `/admin/usuarios/${doc.id}/reset-clave`,
        { method: "POST" }
      );
      onSuccess(res.mensaje);
      onShowTempPassword({
        titulo: "Clave restablecida",
        nombre: doc.nombres,
        correo: doc.correo,
        clave: res.clave_temporal,
      });
    } catch (err: any) {
      onError(err.message);
    }
  };

  const guardarEspacio = async (e: React.FormEvent) => {
    e.preventDefault();
    const cap = parseInt(formEsp.capacidad, 10);
    const errs: Record<string, string | null> = {
      codigo: !/^[A-Za-z0-9-]{2,15}$/.test(formEsp.codigo.trim())
        ? "Usa 2–15 caracteres alfanuméricos o guion (ej. Lab-204)."
        : null,
      capacidad: isNaN(cap) || cap < 5 || cap > 200 ? "El aforo debe estar entre 5 y 200." : null,
    };
    setErrEsp(errs);
    if (Object.values(errs).some(Boolean)) return;

    setGuardando(true);
    try {
      const payload = {
        codigo: formEsp.codigo.trim(),
        tipo: formEsp.tipo,
        capacidad: cap,
        recursos: formEsp.recursos.trim() || "Proyector, Pizarra",
      };
      const res = await apiFetch<{ mensaje: string }>(
        editEspId ? `/espacios/${editEspId}` : "/espacios",
        { method: editEspId ? "PUT" : "POST", body: JSON.stringify(payload) }
      );
      onSuccess(res.mensaje);
      setEditEspId(null);
      setFormEsp({
        codigo: "",
        tipo: "LABORATORIO",
        capacidad: "35",
        recursos: "Proyector, Pizarra Acrílica",
      });
      await onRefresh();
    } catch (err: any) {
      onError(err.message);
    } finally {
      setGuardando(false);
    }
  };

  const guardarParalelo = async (e: React.FormEvent) => {
    e.preventDefault();
    const niv = parseInt(formPar.nivel, 10);
    const est = parseInt(formPar.num_estudiantes, 10);
    const errs: Record<string, string | null> = {
      nivel: isNaN(niv) || niv < 1 || niv > 10 ? "Nivel entre 1 y 10." : null,
      codigo: !/^[A-Z0-9]{1,3}$/.test(formPar.codigo.trim().toUpperCase())
        ? "Usa 1 a 3 letras o números sin espacios (ej. A, B)."
        : null,
      num_estudiantes: isNaN(est) || est < 5 || est > 80 ? "Estudiantes entre 5 y 80." : null,
    };
    setErrPar(errs);
    if (Object.values(errs).some(Boolean)) return;

    setGuardando(true);
    try {
      const url = editParId ? `/paralelos/${editParId}` : "/paralelos";
      const method = editParId ? "PUT" : "POST";
      const res = await apiFetch<{ mensaje: string }>(url, {
        method,
        body: JSON.stringify({
          periodo_id: periodoId,
          carrera_id: Number(carreraParEfectiva),
          nivel: niv,
          codigo: formPar.codigo.trim().toUpperCase(),
          jornada: formPar.jornada,
          num_estudiantes: est,
        }),
      });
      onSuccess(res.mensaje);
      setEditParId(null);
      setFormPar({
        carrera_id: carreras[0]?.id || 1,
        nivel: "1",
        codigo: "A",
        jornada: "MATUTINA",
        num_estudiantes: "30",
      });
      await onRefresh();
    } catch (err: any) {
      onError(err.message);
    } finally {
      setGuardando(false);
    }
  };

  const guardarAsignatura = async (e: React.FormEvent) => {
    e.preventDefault();
    const niv = parseInt(formAsig.nivel, 10);
    const hrs = parseInt(formAsig.horas_semanales, 10);
    const errs: Record<string, string | null> = {
      nivel: isNaN(niv) || niv < 1 || niv > 10 ? "Nivel entre 1 y 10." : null,
      codigo: !/^[A-Z0-9-]{2,15}$/.test(formAsig.codigo.trim().toUpperCase())
        ? "Usa 2–15 caracteres sin espacios (ej. TI-305)."
        : null,
      nombre: formAsig.nombre.trim().length < 3 ? "Nombre de materia (mín. 3 caracteres)." : null,
      horas_semanales:
        isNaN(hrs) || hrs < 2 || hrs > 20 || hrs % 2 !== 0
          ? "Debe ser un número par entre 2 y 20 (bloques de 2h)."
          : null,
    };
    setErrAsig(errs);
    if (Object.values(errs).some(Boolean)) return;

    setGuardando(true);
    try {
      const payload = {
        carrera_id: Number(carreraAsigEfectiva),
        nivel: niv,
        codigo: formAsig.codigo.trim().toUpperCase(),
        nombre: formAsig.nombre.trim(),
        horas_semanales: hrs,
        requiere_laboratorio: formAsig.requiere_laboratorio,
      };
      const res = await apiFetch<{ mensaje: string }>(
        editAsigId ? `/asignaturas/${editAsigId}` : "/asignaturas",
        { method: editAsigId ? "PUT" : "POST", body: JSON.stringify(payload) }
      );
      onSuccess(res.mensaje);
      setEditAsigId(null);
      setFormAsig({
        carrera_id: carreras[0]?.id || 1,
        nivel: "1",
        codigo: "",
        nombre: "",
        horas_semanales: "4",
        requiere_laboratorio: true,
      });
      await onRefresh();
    } catch (err: any) {
      onError(err.message);
    } finally {
      setGuardando(false);
    }
  };

  const guardarCarga = async (e: React.FormEvent) => {
    e.preventDefault();
    const pid = paraleloCargaObj?.id;
    const aid = asignaturaCargaEfectiva;
    const did = docenteCargaEfectivo;
    if (!pid || !aid || !did) {
      onError("Selecciona un paralelo, una asignatura compatible y un docente.");
      return;
    }
    setGuardando(true);
    try {
      const res = await apiFetch<{ mensaje: string }>("/asignaciones", {
        method: "POST",
        body: JSON.stringify({
          periodo_id: periodoId,
          paralelo_id: pid,
          asignatura_id: aid,
          docente_id: did,
        }),
      });
      onSuccess(res.mensaje);
      await onRefresh();
    } catch (err: any) {
      onError(err.message);
    } finally {
      setGuardando(false);
    }
  };

  const confirmarReasignarDocente = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cargaReasignar || !nuevoDocenteId) return;
    setGuardando(true);
    try {
      const res = await apiFetch<{ mensaje: string }>(`/asignaciones/${cargaReasignar.id}`, {
        method: "PATCH",
        body: JSON.stringify({ docente_id: nuevoDocenteId }),
      });
      setCargaReasignar(null);
      onSuccess(res.mensaje);
      await onRefresh();
    } catch (err: any) {
      onError(err.message);
    } finally {
      setGuardando(false);
    }
  };

  const procesarArchivoExcel = async (file: File) => {
    if (periodoCerrado) {
      onError("El periodo actual está CERRADO. Cambia a un periodo ACTIVO o en PLANIFICACION para importar.");
      return;
    }
    if (!file.name.toLowerCase().endsWith(".xlsx")) {
      onError("Solo se admiten archivos Excel en formato .xlsx");
      return;
    }
    const fd = new FormData();
    fd.append("archivo", file);
    setGuardando(true);
    setResultadoExcel(null);
    try {
      const res = await apiFetch<{ mensaje: string; advertencias?: string[] }>(
        `/excel/importar/${periodoId}${carreraExcelEfectiva ? `?carrera_id=${carreraExcelEfectiva}` : ""}`,
        { method: "POST", body: fd }
      );
      setResultadoExcel({
        mensaje: res.mensaje,
        advertencias: res.advertencias || [],
      });
      onSuccess(res.mensaje);
      await onRefresh();
    } catch (err: any) {
      onError(err.message);
    } finally {
      setGuardando(false);
    }
  };

  const subirExcel = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) await procesarArchivoExcel(file);
    e.target.value = "";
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

  const tabs: { id: SubTab; label: string; count?: number; icon: React.ReactNode }[] = [
    { id: "docentes", label: "Docentes", count: docentes.length, icon: <Users className="h-3.5 w-3.5" /> },
    { id: "espacios", label: "Aulas y Labs", count: espacios.length, icon: <Building2 className="h-3.5 w-3.5" /> },
    { id: "paralelos", label: "Paralelos", count: paralelos.length, icon: <Layers className="h-3.5 w-3.5" /> },
    { id: "asignaturas", label: "Asignaturas", count: asignaturas.length, icon: <BookOpen className="h-3.5 w-3.5" /> },
    { id: "cargas", label: "Cargas", count: asignaciones.length, icon: <Link2 className="h-3.5 w-3.5" /> },
    { id: "excel", label: "Importar Excel", icon: <FileSpreadsheet className="h-3.5 w-3.5" /> },
  ];

  return (
    <div className="space-y-5">
      {/* Navegación interna */}
      <div className="rounded-2xl border border-slate-200 bg-white p-2.5 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {tabs.map((t) => {
            const active = subTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setSubTab(t.id);
                  setBusqueda("");
                }}
                style={active ? { backgroundColor: color } : undefined}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition cursor-pointer ${
                  active ? "text-white shadow-xs" : "text-slate-600 hover:bg-slate-100"
                }`}
              >
                {t.icon}
                <span>{t.label}</span>
                {typeof t.count === "number" && (
                  <span
                    className={`rounded-md px-1.5 py-0.5 text-[10px] ${
                      active ? "bg-white/20 text-white" : "bg-slate-200/80 text-slate-700"
                    }`}
                  >
                    {t.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {subTab !== "excel" && (
          <div className="relative min-w-[220px] flex-1 sm:flex-initial">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              placeholder="Buscar en esta sección..."
              className="w-full rounded-xl border border-slate-300 bg-slate-50 pl-9 pr-3 py-1.5 text-xs text-slate-800 focus:bg-white focus:border-blue-500 focus:outline-none"
            />
          </div>
        )}
      </div>

      {/* 1. DOCENTES */}
      {subTab === "docentes" && (
        <div className="grid lg:grid-cols-12 gap-5">
          <form
            onSubmit={guardarDocente}
            noValidate
            className="lg:col-span-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3.5 h-fit"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                {editDocId ? "Editar docente" : "Registrar docente"}
              </h3>
              {editDocId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditDocId(null);
                    setFormDoc({ cedula: "", nombres: "", correo: "", titulo: "Mgtr.", max_horas_docencia: "20" });
                    setErrDoc({});
                  }}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-slate-800 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" /> Cancelar
                </button>
              )}
            </div>

            <FormField
              label="Cédula ecuatoriana"
              value={formDoc.cedula}
              inputMode="numeric"
              maxLength={10}
              onChange={(v) => {
                setFormDoc((p) => ({ ...p, cedula: soloDigitos(v, 10) }));
                setErrDoc((p) => ({ ...p, cedula: null }));
              }}
              placeholder="10 dígitos (Módulo 10)"
              error={errDoc.cedula}
            />
            <FormField
              label="Nombres y apellidos"
              value={formDoc.nombres}
              onChange={(v) => {
                setFormDoc((p) => ({ ...p, nombres: v }));
                setErrDoc((p) => ({ ...p, nombres: null }));
              }}
              placeholder="Ej. Ing. Luis Fernando Paredes"
              error={errDoc.nombres}
            />
            <FormField
              label="Correo institucional"
              type="email"
              value={formDoc.correo}
              onChange={(v) => {
                setFormDoc((p) => ({ ...p, correo: v.trim() }));
                setErrDoc((p) => ({ ...p, correo: null }));
              }}
              placeholder="lparedes@institucion.edu.ec"
              error={errDoc.correo}
            />
            <div className="grid grid-cols-2 gap-3">
              <FormField
                label="Título"
                value={formDoc.titulo}
                onChange={(v) => setFormDoc((p) => ({ ...p, titulo: v }))}
                placeholder="Mgtr. / PhD."
              />
              <FormField
                label="Tope h/sem"
                value={formDoc.max_horas_docencia}
                inputMode="numeric"
                maxLength={2}
                onChange={(v) => {
                  setFormDoc((p) => ({ ...p, max_horas_docencia: soloDigitos(v, 2) }));
                  setErrDoc((p) => ({ ...p, max_horas_docencia: null }));
                }}
                placeholder="20"
                error={errDoc.max_horas_docencia}
              />
            </div>

            <button
              type="submit"
              disabled={guardando}
              style={{ backgroundColor: color }}
              className="w-full rounded-xl py-2.5 text-xs font-bold text-white shadow-xs hover:opacity-95 disabled:opacity-60 transition cursor-pointer"
            >
              {editDocId ? "Guardar cambios" : "Registrar y generar clave temporal"}
            </button>
          </form>

          <div className="lg:col-span-8 rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-[11px] uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Docente</th>
                    <th className="px-4 py-3">Cédula</th>
                    <th className="px-4 py-3">Carga / Tope</th>
                    <th className="px-4 py-3 text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {docentes
                    .filter(
                      (d) =>
                        !q ||
                        d.nombres.toLowerCase().includes(q) ||
                        d.cedula.includes(q) ||
                        (d.correo || "").toLowerCase().includes(q)
                    )
                    .map((d) => {
                      const hrs = horasAsignadasDocente(d.id);
                      return (
                        <tr key={d.id} className="hover:bg-slate-50/80">
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-2">
                              <p className="font-bold text-slate-900">{d.nombres}</p>
                              {d.debe_cambiar_clave && (
                                <span className="rounded-md bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                                  Clave temporal
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-slate-500">
                              {d.correo} · {d.titulo || "Docente"}
                            </p>
                          </td>
                          <td className="px-4 py-3 font-mono text-slate-700">{d.cedula}</td>
                          <td className="px-4 py-3">
                            <span
                              className={`rounded-full px-2.5 py-0.5 font-bold ${
                                hrs >= d.max_horas_docencia
                                  ? "bg-amber-100 text-amber-800"
                                  : "bg-emerald-100 text-emerald-800"
                              }`}
                            >
                              {hrs}h / {d.max_horas_docencia}h
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex items-center justify-end gap-1">
                              <button
                                type="button"
                                title="Editar docente"
                                onClick={() => {
                                  setEditDocId(d.id);
                                  setFormDoc({
                                    cedula: d.cedula,
                                    nombres: d.nombres,
                                    correo: d.correo || "",
                                    titulo: d.titulo || "Ing.",
                                    max_horas_docencia: String(d.max_horas_docencia),
                                  });
                                  setErrDoc({});
                                }}
                                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-200/70 hover:text-slate-900 cursor-pointer"
                              >
                                <Edit3 className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                title="Restablecer clave temporal"
                                onClick={() => resetearClaveDocente(d)}
                                className="rounded-lg p-1.5 text-amber-600 hover:bg-amber-50 cursor-pointer"
                              >
                                <KeyRound className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                title="Eliminar docente"
                                onClick={() =>
                                  setConfirmDel({
                                    titulo: "Eliminar docente",
                                    desc: `¿Seguro que deseas eliminar a ${d.nombres}? Esta acción no se puede deshacer.`,
                                    url: `/docentes/${d.id}`,
                                  })
                                }
                                className="rounded-lg p-1.5 text-red-500 hover:bg-red-50 cursor-pointer"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* 2. ESPACIOS */}
      {subTab === "espacios" && (
        <div className="grid lg:grid-cols-12 gap-5">
          <form
            onSubmit={guardarEspacio}
            noValidate
            className="lg:col-span-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3.5 h-fit"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                {editEspId ? "Editar espacio físico" : "Registrar aula o laboratorio"}
              </h3>
              {editEspId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditEspId(null);
                    setFormEsp({
                      codigo: "",
                      tipo: "LABORATORIO",
                      capacidad: "35",
                      recursos: "Proyector, Pizarra Acrílica",
                    });
                  }}
                  className="text-xs font-semibold text-slate-500 hover:text-slate-800 cursor-pointer"
                >
                  Cancelar
                </button>
              )}
            </div>
            <FormField
              label="Código de espacio"
              value={formEsp.codigo}
              maxLength={15}
              onChange={(v) => {
                setFormEsp((p) => ({ ...p, codigo: v }));
                setErrEsp((p) => ({ ...p, codigo: null }));
              }}
              placeholder="Ej. Lab-204 / Aula-105"
              error={errEsp.codigo}
            />
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600">
                  Tipo de espacio
                </label>
                <select
                  value={formEsp.tipo}
                  onChange={(e) => setFormEsp((p) => ({ ...p, tipo: e.target.value }))}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-800 focus:border-blue-600 focus:outline-none"
                >
                  <option value="LABORATORIO">LABORATORIO</option>
                  <option value="AULA">AULA</option>
                </select>
              </div>
              <FormField
                label="Capacidad"
                value={formEsp.capacidad}
                inputMode="numeric"
                maxLength={3}
                onChange={(v) => {
                  setFormEsp((p) => ({ ...p, capacidad: soloDigitos(v, 3) }));
                  setErrEsp((p) => ({ ...p, capacidad: null }));
                }}
                placeholder="35"
                error={errEsp.capacidad}
              />
            </div>
            <FormField
              label="Equipamiento / Recursos"
              value={formEsp.recursos}
              maxLength={180}
              onChange={(v) => setFormEsp((p) => ({ ...p, recursos: v }))}
              placeholder="Ej. 35 PCs Core i7, Switch Cisco, Proyector"
            />
            <button
              type="submit"
              disabled={guardando}
              style={{ backgroundColor: color }}
              className="w-full rounded-xl py-2.5 text-xs font-bold text-white shadow-xs hover:opacity-95 cursor-pointer"
            >
              {editEspId ? "Actualizar espacio" : "Guardar espacio físico"}
            </button>
          </form>

          <div className="lg:col-span-8 rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-[11px] uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Espacio y equipamiento</th>
                  <th className="px-4 py-3">Tipo</th>
                  <th className="px-4 py-3">Capacidad</th>
                  <th className="px-4 py-3 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {espacios
                  .filter(
                    (e) =>
                      !q ||
                      e.codigo.toLowerCase().includes(q) ||
                      e.tipo.toLowerCase().includes(q) ||
                      (e.recursos || "").toLowerCase().includes(q)
                  )
                  .map((e) => (
                    <tr key={e.id} className="hover:bg-slate-50/80">
                      <td className="px-4 py-3">
                        <p className="font-bold text-slate-900">{e.codigo}</p>
                        <p className="text-[11px] text-slate-500">
                          {e.recursos || "Proyector, Pizarra"}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                            e.tipo === "LABORATORIO"
                              ? "bg-blue-100 text-blue-800"
                              : "bg-emerald-100 text-emerald-800"
                          }`}
                        >
                          {e.tipo}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-slate-700">{e.capacidad} estudiantes</td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          title="Editar espacio"
                          onClick={() => {
                            setEditEspId(e.id);
                            setFormEsp({
                              codigo: e.codigo,
                              tipo: e.tipo,
                              capacidad: String(e.capacidad),
                              recursos: e.recursos || "Proyector, Pizarra",
                            });
                          }}
                          className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-200/70 hover:text-slate-900 cursor-pointer"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          title="Eliminar espacio"
                          onClick={() =>
                            setConfirmDel({
                              titulo: "Eliminar espacio físico",
                              desc: `¿Eliminar ${e.codigo}? Solo es posible si no tiene clases asignadas.`,
                              url: `/espacios/${e.id}`,
                            })
                          }
                          className="rounded-lg p-1.5 text-red-500 hover:bg-red-50 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 3. PARALELOS */}
      {subTab === "paralelos" && (
        <div className="grid lg:grid-cols-12 gap-5">
          <form
            onSubmit={guardarParalelo}
            noValidate
            className="lg:col-span-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3.5 h-fit"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                {editParId ? "Editar paralelo" : "Crear paralelo con jornada fija"}
              </h3>
              {editParId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditParId(null);
                    setFormPar({
                      carrera_id: carreras[0]?.id || 1,
                      nivel: "1",
                      codigo: "A",
                      jornada: "MATUTINA",
                      num_estudiantes: "30",
                    });
                    setErrPar({});
                  }}
                  className="text-xs font-semibold text-slate-500 hover:text-slate-800 cursor-pointer"
                >
                  Cancelar
                </button>
              )}
            </div>

            {!editParId && (
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600">
                  Carrera
                </label>
                <select
                  value={carreraParEfectiva}
                  onChange={(e) => setFormPar((p) => ({ ...p, carrera_id: Number(e.target.value) }))}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-800 focus:border-blue-600 focus:outline-none"
                >
                  {carreras.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.codigo} — {c.nombre}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <FormField
                label="Nivel (1–10)"
                value={formPar.nivel}
                inputMode="numeric"
                maxLength={2}
                onChange={(v) => {
                  setFormPar((p) => ({ ...p, nivel: soloDigitos(v, 2) }));
                  setErrPar((p) => ({ ...p, nivel: null }));
                }}
                error={errPar.nivel}
              />
              <FormField
                label="Paralelo"
                value={formPar.codigo}
                maxLength={3}
                onChange={(v) => {
                  setFormPar((p) => ({ ...p, codigo: v.toUpperCase().replace(/[^A-Z0-9]/g, "") }));
                  setErrPar((p) => ({ ...p, codigo: null }));
                }}
                placeholder="A, B, C"
                error={errPar.codigo}
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600">
                  Jornada
                </label>
                <select
                  value={formPar.jornada}
                  onChange={(e) => setFormPar((p) => ({ ...p, jornada: e.target.value }))}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-800 focus:border-blue-600 focus:outline-none"
                >
                  <option value="MATUTINA">MATUTINA</option>
                  <option value="VESPERTINA">VESPERTINA</option>
                </select>
              </div>
              <FormField
                label="Estudiantes"
                value={formPar.num_estudiantes}
                inputMode="numeric"
                maxLength={2}
                onChange={(v) => {
                  setFormPar((p) => ({ ...p, num_estudiantes: soloDigitos(v, 2) }));
                  setErrPar((p) => ({ ...p, num_estudiantes: null }));
                }}
                error={errPar.num_estudiantes}
              />
            </div>

            <button
              type="submit"
              disabled={guardando || periodoCerrado || carreras.length === 0}
              style={{ backgroundColor: color }}
              className="w-full rounded-xl py-2.5 text-xs font-bold text-white shadow-xs hover:opacity-95 disabled:opacity-50 cursor-pointer"
            >
              {editParId ? "Guardar cambios del paralelo" : "Crear paralelo"}
            </button>
          </form>

          <div className="lg:col-span-8 rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-[11px] uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Paralelo</th>
                  <th className="px-4 py-3">Jornada</th>
                  <th className="px-4 py-3">Estudiantes</th>
                  <th className="px-4 py-3 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {paralelos
                  .filter(
                    (p) =>
                      !q ||
                      `${p.carrera_codigo} ${p.nivel} ${p.codigo} ${p.jornada}`.toLowerCase().includes(q)
                  )
                  .map((p) => (
                    <tr key={p.id} className="hover:bg-slate-50/80">
                      <td className="px-4 py-3 font-bold text-slate-900">
                        <span className="mr-1.5 rounded bg-slate-200/80 px-1.5 py-0.5 text-[10px] font-bold text-slate-700">
                          {p.carrera_codigo}
                        </span>
                        Nivel {p.nivel} — Paralelo {p.codigo}
                      </td>
                      <td className="px-4 py-3">
                        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-semibold text-slate-700">
                          {p.jornada}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-slate-600">{p.num_estudiantes} est.</td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          disabled={periodoCerrado}
                          title="Editar paralelo"
                          onClick={() => {
                            setEditParId(p.id);
                            setFormPar({
                              carrera_id: p.carrera_id,
                              nivel: String(p.nivel),
                              codigo: p.codigo,
                              jornada: p.jornada,
                              num_estudiantes: String(p.num_estudiantes),
                            });
                            setErrPar({});
                          }}
                          className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-200/70 hover:text-slate-900 cursor-pointer"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={periodoCerrado}
                          title="Eliminar paralelo"
                          onClick={() =>
                            setConfirmDel({
                              titulo: "Eliminar paralelo",
                              desc: `¿Eliminar [${p.carrera_codigo}] Nivel ${p.nivel}-${p.codigo}?`,
                              url: `/paralelos/${p.id}`,
                            })
                          }
                          className="rounded-lg p-1.5 text-red-500 hover:bg-red-50 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 4. ASIGNATURAS */}
      {subTab === "asignaturas" && (
        <div className="grid lg:grid-cols-12 gap-5">
          <form
            onSubmit={guardarAsignatura}
            noValidate
            className="lg:col-span-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3.5 h-fit"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                {editAsigId ? "Editar asignatura" : "Registrar asignatura"}
              </h3>
              {editAsigId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditAsigId(null);
                    setFormAsig({
                      carrera_id: carreras[0]?.id || 1,
                      nivel: "1",
                      codigo: "",
                      nombre: "",
                      horas_semanales: "4",
                      requiere_laboratorio: true,
                    });
                  }}
                  className="text-xs font-semibold text-slate-500 hover:text-slate-800 cursor-pointer"
                >
                  Cancelar
                </button>
              )}
            </div>
            {!editAsigId && (
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600">
                  Carrera
                </label>
                <select
                  value={carreraAsigEfectiva}
                  onChange={(e) => setFormAsig((p) => ({ ...p, carrera_id: Number(e.target.value) }))}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-800 focus:border-blue-600 focus:outline-none"
                >
                  {carreras.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.codigo} — {c.nombre}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div className="grid grid-cols-2 gap-3">
              <FormField
                label="Código"
                value={formAsig.codigo}
                maxLength={15}
                onChange={(v) => {
                  setFormAsig((p) => ({ ...p, codigo: v.toUpperCase().replace(/[^A-Z0-9-]/g, "") }));
                  setErrAsig((p) => ({ ...p, codigo: null }));
                }}
                placeholder="TI-305"
                error={errAsig.codigo}
              />
              <FormField
                label="Nivel"
                value={formAsig.nivel}
                inputMode="numeric"
                maxLength={2}
                onChange={(v) => {
                  setFormAsig((p) => ({ ...p, nivel: soloDigitos(v, 2) }));
                  setErrAsig((p) => ({ ...p, nivel: null }));
                }}
                error={errAsig.nivel}
              />
            </div>
            <FormField
              label="Nombre de la asignatura"
              value={formAsig.nombre}
              onChange={(v) => {
                setFormAsig((p) => ({ ...p, nombre: v }));
                setErrAsig((p) => ({ ...p, nombre: null }));
              }}
              placeholder="Ingeniería de Software"
              error={errAsig.nombre}
            />
            <div className="grid grid-cols-2 gap-3 items-start">
              <FormField
                label="Horas/sem (par)"
                value={formAsig.horas_semanales}
                inputMode="numeric"
                maxLength={2}
                onChange={(v) => {
                  setFormAsig((p) => ({ ...p, horas_semanales: soloDigitos(v, 2) }));
                  setErrAsig((p) => ({ ...p, horas_semanales: null }));
                }}
                placeholder="2, 4, 6"
                hint="Bloques de 2h"
                error={errAsig.horas_semanales}
              />
              <div className="pt-6">
                <label className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formAsig.requiere_laboratorio}
                    onChange={(e) =>
                      setFormAsig((p) => ({ ...p, requiere_laboratorio: e.target.checked }))
                    }
                  />
                  Requiere Lab
                </label>
              </div>
            </div>
            <button
              type="submit"
              disabled={guardando}
              style={{ backgroundColor: color }}
              className="w-full rounded-xl py-2.5 text-xs font-bold text-white shadow-xs hover:opacity-95 cursor-pointer"
            >
              {editAsigId ? "Actualizar asignatura" : "Guardar asignatura"}
            </button>
          </form>

          <div className="lg:col-span-8 rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-[11px] uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Asignatura</th>
                  <th className="px-4 py-3">Carrera / Nivel</th>
                  <th className="px-4 py-3">Horas</th>
                  <th className="px-4 py-3">Tipo</th>
                  <th className="px-4 py-3 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {asignaturas
                  .filter(
                    (a) =>
                      !q ||
                      a.nombre.toLowerCase().includes(q) ||
                      a.codigo.toLowerCase().includes(q) ||
                      (a.carrera_codigo || "").toLowerCase().includes(q)
                  )
                  .map((a) => (
                    <tr key={a.id} className="hover:bg-slate-50/80">
                      <td className="px-4 py-3">
                        <p className="font-bold text-slate-900">{a.nombre}</p>
                        <p className="text-[11px] font-mono text-slate-500">{a.codigo}</p>
                      </td>
                      <td className="px-4 py-3 font-semibold text-slate-700">
                        <span className="mr-1.5 rounded bg-slate-200/80 px-1.5 py-0.5 text-[10px] font-bold text-slate-700">
                          {a.carrera_codigo || "TI"}
                        </span>
                        Nivel {a.nivel}
                      </td>
                      <td className="px-4 py-3 text-slate-700">{a.horas_semanales}h/sem</td>
                      <td className="px-4 py-3">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                            a.requiere_laboratorio
                              ? "bg-blue-100 text-blue-800"
                              : "bg-emerald-100 text-emerald-800"
                          }`}
                        >
                          {a.requiere_laboratorio ? "LABORATORIO" : "AULA"}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          title="Editar asignatura"
                          onClick={() => {
                            setEditAsigId(a.id);
                            setFormAsig({
                              carrera_id: a.carrera_id,
                              nivel: String(a.nivel),
                              codigo: a.codigo,
                              nombre: a.nombre,
                              horas_semanales: String(a.horas_semanales),
                              requiere_laboratorio: a.requiere_laboratorio,
                            });
                          }}
                          className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-200/70 hover:text-slate-900 cursor-pointer"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          title="Eliminar asignatura"
                          onClick={() =>
                            setConfirmDel({
                              titulo: "Eliminar asignatura",
                              desc: `¿Seguro que deseas eliminar ${a.nombre} (${a.codigo})?`,
                              url: `/asignaturas/${a.id}`,
                            })
                          }
                          className="rounded-lg p-1.5 text-red-500 hover:bg-red-50 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 5. CARGAS ACADÉMICAS */}
      {subTab === "cargas" && (
        <div className="space-y-5">
          <form
            onSubmit={guardarCarga}
            noValidate
            className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-900">
                Vincular Carga Académica (Paralelo + Asignatura + Docente)
              </h3>
              <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={soloNivelParalelo}
                  onChange={(e) => setSoloNivelParalelo(e.target.checked)}
                  className="rounded border-slate-300"
                />
                <span>Filtrar asignaturas del nivel del paralelo</span>
              </label>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs items-end">
              <div className="space-y-1.5">
                <label className="block font-semibold uppercase tracking-wide text-slate-500 text-[11px]">
                  Paralelo
                </label>
                <select
                  value={paraleloCargaObj?.id || 0}
                  onChange={(e) =>
                    setFormCarga((p) => ({ ...p, paralelo_id: Number(e.target.value) }))
                  }
                  className="w-full rounded-xl border border-slate-300 bg-white p-2.5 font-medium focus:border-blue-600 focus:outline-none"
                >
                  {paralelos.map((p) => (
                    <option key={p.id} value={p.id}>
                      [{p.carrera_codigo}] N{p.nivel}-{p.codigo} ({p.jornada})
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="block font-semibold uppercase tracking-wide text-slate-500 text-[11px]">
                  Asignatura ({asignaturasParaCarga.length} disp.)
                </label>
                <select
                  value={asignaturaCargaEfectiva}
                  onChange={(e) =>
                    setFormCarga((p) => ({ ...p, asignatura_id: Number(e.target.value) }))
                  }
                  className="w-full rounded-xl border border-slate-300 bg-white p-2.5 font-medium focus:border-blue-600 focus:outline-none"
                >
                  {asignaturasParaCarga.length === 0 && (
                    <option value={0}>Sin materias en este nivel</option>
                  )}
                  {asignaturasParaCarga.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.codigo} — {a.nombre} ({a.horas_semanales}h)
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="block font-semibold uppercase tracking-wide text-slate-500 text-[11px]">
                  Docente
                </label>
                <select
                  value={docenteCargaEfectivo}
                  onChange={(e) =>
                    setFormCarga((p) => ({ ...p, docente_id: Number(e.target.value) }))
                  }
                  className="w-full rounded-xl border border-slate-300 bg-white p-2.5 font-medium focus:border-blue-600 focus:outline-none"
                >
                  {docentes.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.nombres} ({horasAsignadasDocente(d.id)}h / {d.max_horas_docencia}h)
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="submit"
                disabled={guardando || periodoCerrado || asignaturasParaCarga.length === 0}
                style={{ backgroundColor: color }}
                className="rounded-xl px-4 py-2.5 font-bold text-white shadow-xs hover:opacity-95 disabled:opacity-50 cursor-pointer"
              >
                Vincular carga
              </button>
            </div>
            {(() => {
              const docPreview = docentes.find((d) => d.id === docenteCargaEfectivo);
              const asigPreview = asignaturasParaCarga.find((a) => a.id === asignaturaCargaEfectiva);
              if (!docPreview || !asigPreview) return null;
              const actual = horasAsignadasDocente(docPreview.id);
              const resultante = actual + asigPreview.horas_semanales;
              const excede = resultante > docPreview.max_horas_docencia;
              return (
                <div
                  className={`flex items-center justify-between rounded-xl border px-3.5 py-2 text-xs ${
                    excede
                      ? "border-red-200 bg-red-50 text-red-800"
                      : "border-slate-200 bg-slate-50 text-slate-600"
                  }`}
                >
                  <span>
                    Previsualización de carga para <strong>{docPreview.nombres}</strong>: {actual}h actuales +{" "}
                    {asigPreview.horas_semanales}h = <strong>{resultante}h / {docPreview.max_horas_docencia}h</strong>
                  </span>
                  <span
                    className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${
                      excede ? "bg-red-200 text-red-900" : "bg-emerald-100 text-emerald-800"
                    }`}
                  >
                    {excede ? "EXCEDE TOPE DOCENTE" : "DENTRO DEL TOPE"}
                  </span>
                </div>
              );
            })()}
          </form>

          <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-[11px] uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Paralelo</th>
                  <th className="px-4 py-3">Asignatura</th>
                  <th className="px-4 py-3">Docente</th>
                  <th className="px-4 py-3">Horas</th>
                  <th className="px-4 py-3 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {asignaciones
                  .filter(
                    (a) =>
                      !q ||
                      a.asignatura_nombre.toLowerCase().includes(q) ||
                      a.docente_nombre.toLowerCase().includes(q) ||
                      a.paralelo_texto.toLowerCase().includes(q)
                  )
                  .map((a) => (
                    <tr key={a.id} className="hover:bg-slate-50/80">
                      <td className="px-4 py-3 font-semibold text-slate-800">{a.paralelo_texto}</td>
                      <td className="px-4 py-3 font-bold text-slate-900">{a.asignatura_nombre}</td>
                      <td className="px-4 py-3 text-slate-700">{a.docente_nombre}</td>
                      <td className="px-4 py-3 font-semibold text-slate-700">{a.horas_semanales}h</td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          disabled={periodoCerrado}
                          title="Reasignar a otro docente"
                          onClick={() => {
                            setCargaReasignar(a);
                            setNuevoDocenteId(a.docente_id);
                          }}
                          className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-200/70 hover:text-blue-700 cursor-pointer"
                        >
                          <UserCog className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={periodoCerrado}
                          title="Retirar carga académica"
                          onClick={() =>
                            setConfirmDel({
                              titulo: "Retirar carga académica",
                              desc: `Se eliminará la asignación de ${a.asignatura_nombre} para ${a.docente_nombre} y sus bloques en el horario.`,
                              url: `/asignaciones/${a.id}`,
                            })
                          }
                          className="rounded-lg p-1.5 text-red-500 hover:bg-red-50 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 6. EXCEL */}
      {subTab === "excel" && (
        <div className="grid lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-5">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
                <FileSpreadsheet className="h-6 w-6" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Importación Masiva desde Excel (.XLSX)
                </h3>
                <p className="text-xs text-slate-500">
                  Valida cédulas ecuatorianas, genera credenciales temporales seguras y respeta los topes horarios docentes.
                </p>
              </div>
            </div>

            {carreras.length > 0 && (
              <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs">
                <label className="font-semibold text-slate-700 shrink-0">Carrera destino:</label>
                <select
                  value={carreraExcelEfectiva}
                  disabled={periodoCerrado}
                  onChange={(e) => setCarreraExcelId(Number(e.target.value))}
                  className="flex-1 min-w-[200px] rounded-xl border border-slate-300 bg-white px-3 py-1.5 font-semibold text-slate-800 focus:border-blue-500 focus:outline-none disabled:bg-slate-100"
                >
                  {carreras.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.codigo} — {c.nombre}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div
              onDragOver={(e) => {
                e.preventDefault();
                setArrastrandoArchivo(true);
              }}
              onDragLeave={() => setArrastrandoArchivo(false)}
              onDrop={(e) => {
                e.preventDefault();
                setArrastrandoArchivo(false);
                const file = e.dataTransfer.files?.[0];
                if (file) procesarArchivoExcel(file);
              }}
              className={`rounded-2xl border-2 border-dashed p-8 text-center transition ${
                arrastrandoArchivo
                  ? "border-emerald-500 bg-emerald-50"
                  : "border-slate-300 bg-slate-50/70"
              }`}
            >
              <Upload className="mx-auto h-8 w-8 text-slate-400" />
              <p className="mt-2 text-sm font-bold text-slate-800">
                Arrastra tu archivo .xlsx aquí o selecciónalo desde tu equipo
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Se importarán registros nuevos sin duplicar los existentes en el periodo actual.
              </p>

              <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
                <a
                  href={`${API_URL}/excel/plantilla`}
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-bold text-slate-800 hover:bg-slate-100 transition"
                >
                  <Download className="h-4 w-4" />
                  <span>1. Descargar Plantilla .XLSX</span>
                </a>

                <label className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-bold text-white shadow-xs hover:bg-emerald-700 transition cursor-pointer">
                  <Upload className="h-4 w-4" />
                  <span>{guardando ? "Procesando archivo..." : "2. Seleccionar Archivo"}</span>
                  <input type="file" accept=".xlsx" onChange={subirExcel} className="hidden" />
                </label>
              </div>
            </div>

            {resultadoExcel && (
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 space-y-2.5 text-xs">
                <div className="flex items-center gap-2 font-bold text-emerald-800">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                  <span>{resultadoExcel.mensaje}</span>
                </div>
                {resultadoExcel.advertencias.length > 0 && (
                  <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 space-y-1 text-amber-900">
                    <p className="font-bold flex items-center gap-1.5">
                      <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
                      Detalle de filas omitidas / ajustadas ({resultadoExcel.advertencias.length}):
                    </p>
                    <ul className="list-disc pl-5 space-y-0.5 text-[11px]">
                      {resultadoExcel.advertencias.map((adv, idx) => (
                        <li key={idx}>{adv}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="lg:col-span-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-4 h-fit">
            <h4 className="text-sm font-bold text-slate-900">Estructura de la plantilla oficial</h4>
            <div className="space-y-2.5 text-xs">
              {[
                {
                  hoja: "1. Docentes",
                  cols: "cedula (Módulo 10), nombres, correo, titulo, max_horas_docencia",
                },
                {
                  hoja: "2. Espacios",
                  cols: "codigo, tipo (AULA | LABORATORIO), capacidad",
                },
                {
                  hoja: "3. Paralelos",
                  cols: "nivel, codigo, jornada (MATUTINA | VESPERTINA), num_estudiantes",
                },
                {
                  hoja: "4. Asignaturas_y_Carga",
                  cols: "nivel, paralelo_codigo, codigo_materia, nombre_materia, horas_semanales, requiere_laboratorio, cedula_docente",
                },
              ].map((item) => (
                <div
                  key={item.hoja}
                  className="rounded-xl border border-slate-200 bg-slate-50 p-3"
                >
                  <p className="font-bold text-slate-800">{item.hoja}</p>
                  <p className="mt-0.5 text-[11px] font-mono text-slate-500">{item.cols}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Modal Reasignar Docente en Carga */}
      {cargaReasignar && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-4 no-print">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50 px-6 py-4">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Reasignar docente</h3>
                <p className="text-xs text-slate-500">
                  {cargaReasignar.paralelo_texto} — {cargaReasignar.asignatura_nombre}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCargaReasignar(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-200/70 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={confirmarReasignarDocente} noValidate className="p-6 space-y-4 text-xs">
              <div className="space-y-1.5">
                <label className="block font-semibold uppercase tracking-wide text-slate-600">
                  Nuevo docente titular ({cargaReasignar.horas_semanales}h/sem)
                </label>
                <select
                  value={nuevoDocenteId}
                  onChange={(e) => setNuevoDocenteId(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 font-medium text-slate-800"
                >
                  {docentes.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.nombres} ({horasAsignadasDocente(d.id)}h / {d.max_horas_docencia}h)
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCargaReasignar(null)}
                  className="rounded-xl border border-slate-300 px-4 py-2 font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={guardando}
                  style={{ backgroundColor: color }}
                  className="rounded-xl px-4 py-2 font-bold text-white shadow-xs hover:opacity-95 cursor-pointer"
                >
                  {guardando ? "Guardando..." : "Confirmar reasignación"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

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
