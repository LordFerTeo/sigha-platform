"use client";

import React, { useCallback, useEffect, useState } from "react";
import { AlertCircle, CheckCircle2, Loader2, Menu, X } from "lucide-react";
import { apiFetch, getToken, setToken } from "@/lib/api";
import {
  Asignacion,
  Asignatura,
  AuthResponse,
  BloqueHorario,
  Carrera,
  Coordinador,
  Docente,
  Espacio,
  Franja,
  Indisponibilidad,
  Institucion,
  Paralelo,
  Periodo,
  UsuarioSesion,
} from "@/types/sigha";
import { AuthPortal } from "@/components/auth/AuthPortal";
import { ForcePasswordModal } from "@/components/auth/ForcePasswordModal";
import { AppSidebar, PestanaApp } from "@/components/layout/AppSidebar";
import { ScheduleBoard } from "@/components/dashboard/ScheduleBoard";
import { AvailabilityMatrix } from "@/components/dashboard/AvailabilityMatrix";
import { ParametrizationView } from "@/components/dashboard/ParametrizationView";
import { AdminPanel } from "@/components/dashboard/AdminPanel";
import { TempPasswordModal } from "@/components/ui/TempPasswordModal";

export default function SighaApp() {
  const [verificandoSesion, setVerificandoSesion] = useState(true);
  const [usuario, setUsuario] = useState<UsuarioSesion | null>(null);
  const [pestana, setPestana] = useState<PestanaApp>("tablero");
  const [periodoId, setPeriodoId] = useState<number>(1);
  const [mobileMenu, setMobileMenu] = useState(false);

  // Catálogos
  const [periodos, setPeriodos] = useState<Periodo[]>([]);
  const [carreras, setCarreras] = useState<Carrera[]>([]);
  const [coordinadores, setCoordinadores] = useState<Coordinador[]>([]);
  const [paralelos, setParalelos] = useState<Paralelo[]>([]);
  const [asignaturas, setAsignaturas] = useState<Asignatura[]>([]);
  const [docentes, setDocentes] = useState<Docente[]>([]);
  const [espacios, setEspacios] = useState<Espacio[]>([]);
  const [franjas, setFranjas] = useState<Franja[]>([]);
  const [asignaciones, setAsignaciones] = useState<Asignacion[]>([]);
  const [indisponibilidades, setIndisponibilidades] = useState<Indisponibilidad[]>([]);
  const [bloques, setBloques] = useState<BloqueHorario[]>([]);

  // Feedback y modales globales
  const [toast, setToast] = useState<{ tipo: "ok" | "error"; texto: string } | null>(null);
  const [modalClaveVoluntario, setModalClaveVoluntario] = useState(false);
  const [tempPassInfo, setTempPassInfo] = useState<{
    titulo: string;
    nombre: string;
    correo: string;
    clave: string;
  } | null>(null);

  const mostrarOk = useCallback((texto: string) => {
    setToast({ tipo: "ok", texto });
  }, []);

  const mostrarError = useCallback((texto: string) => {
    setToast({ tipo: "error", texto });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(t);
  }, [toast]);

  const aplicarSesion = useCallback((data: AuthResponse) => {
    const userObj = data.usuario || data;
    setUsuario(userObj);
    if (userObj.rol === "ADMIN") {
      setPestana("tablero");
    } else {
      setPestana("tablero");
    }
  }, []);

  // Restaurar sesión JWT al recargar página
  useEffect(() => {
    const token = getToken();
    if (!token) {
      setVerificandoSesion(false);
      return;
    }
    apiFetch<AuthResponse>("/auth/me")
      .then((data) => aplicarSesion(data))
      .catch(() => setToken(null))
      .finally(() => setVerificandoSesion(false));
  }, [aplicarSesion]);

  const cargarDatos = useCallback(
    async (pid: number) => {
      try {
        const cat = await apiFetch<any>(`/catalogo/${pid}`);
        const efectivo = cat.periodo_activo_id || pid;
        if (efectivo !== pid) {
          setPeriodoId(efectivo);
        }
        const hor = await apiFetch<BloqueHorario[]>(`/horarios/${efectivo}`);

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
      } catch (err: any) {
        mostrarError(err.message || "Error cargando datos del periodo.");
      }
    },
    [mostrarError]
  );

  useEffect(() => {
    if (usuario && !usuario.debe_cambiar_clave) {
      cargarDatos(periodoId);
    }
  }, [usuario, periodoId, cargarDatos]);

  const cerrarSesion = () => {
    setToken(null);
    setUsuario(null);
    setToast(null);
  };

  if (verificandoSesion) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-slate-950 text-white gap-3">
        <Loader2 className="h-7 w-7 animate-spin text-blue-500" />
        <p className="text-xs font-medium text-slate-400">Cargando SIGHA Enterprise...</p>
      </div>
    );
  }

  if (!usuario) {
    return <AuthPortal onAuthenticated={aplicarSesion} />;
  }

  const periodoActual = periodos.find((p) => p.id === periodoId);

  const titulosPestana: Record<PestanaApp, string> = {
    tablero: usuario.rol === "DOCENTE" ? "Mi Horario Académico" : "Tablero de Horarios",
    disponibilidad:
      usuario.rol === "DOCENTE" ? "Mi Disponibilidad Horaria" : "Disponibilidad Docente",
    parametrizacion: "Parametrización Académica e Importación",
    admin: "Administración e Identidad Institucional",
  };

  return (
    <div className="min-h-screen bg-slate-100 print:bg-white text-slate-900">
      <AppSidebar
        usuario={usuario}
        pestana={pestana}
        onChangePestana={setPestana}
        periodos={periodos}
        periodoId={periodoId}
        onChangePeriodo={setPeriodoId}
        onOpenChangePassword={() => setModalClaveVoluntario(true)}
        onLogout={cerrarSesion}
        mobileOpen={mobileMenu}
        onCloseMobile={() => setMobileMenu(false)}
      />

      <div className="lg:pl-68 print:pl-0 flex flex-col min-h-screen">
        {/* Topbar minimalista */}
        <header className="sticky top-0 z-20 flex items-center justify-between border-b border-slate-200 bg-white/90 backdrop-blur-md px-5 py-3.5 no-print">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenu(true)}
              className="lg:hidden rounded-lg p-1.5 text-slate-600 hover:bg-slate-100"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div>
              <h1 className="text-base font-bold text-slate-900">{titulosPestana[pestana]}</h1>
              <p className="text-xs text-slate-500">
                {usuario.institucion?.nombre} · Periodo{" "}
                <strong className="text-slate-700">{periodoActual?.codigo || "—"}</strong>
              </p>
            </div>
          </div>

          <span
            className={`hidden sm:inline-flex items-center rounded-full px-3 py-1 text-[11px] font-bold ${
              periodoActual?.estado === "ACTIVO"
                ? "bg-emerald-100 text-emerald-800"
                : periodoActual?.estado === "CERRADO"
                ? "bg-slate-200 text-slate-700"
                : "bg-amber-100 text-amber-800"
            }`}
          >
            Periodo {periodoActual?.estado || "ACTIVO"}
          </span>
        </header>

        {/* Contenido principal */}
        <main className="flex-1 p-5 sm:p-6 print:p-0 max-w-[1440px] print:max-w-none w-full mx-auto">
          {periodoActual?.estado === "CERRADO" && pestana !== "admin" && (
            <div className="mb-5 flex items-center gap-3 rounded-2xl border border-slate-300 bg-slate-200/70 px-4 py-3 text-xs text-slate-800 no-print">
              <AlertCircle className="h-4 w-4 shrink-0 text-slate-600" />
              <span>
                <strong>Periodo {periodoActual.codigo} cerrado (modo auditoría):</strong> puedes consultar horarios y exportar Excel/PDF oficiales, pero las ediciones están bloqueadas.
              </span>
            </div>
          )}
          {pestana === "tablero" && (
            <ScheduleBoard
              usuario={usuario}
              periodoId={periodoId}
              periodoActual={periodoActual}
              paralelos={paralelos}
              docentes={docentes}
              espacios={espacios}
              franjas={franjas}
              asignaciones={asignaciones}
              indisponibilidades={indisponibilidades}
              bloques={bloques}
              onRefresh={() => cargarDatos(periodoId)}
              onSuccess={mostrarOk}
              onError={mostrarError}
            />
          )}

          {pestana === "disponibilidad" && (
            <AvailabilityMatrix
              usuario={usuario}
              periodoId={periodoId}
              periodoCerrado={periodoActual?.estado === "CERRADO"}
              docentes={docentes}
              franjas={franjas}
              asignaciones={asignaciones}
              bloques={bloques}
              indisponibilidades={indisponibilidades}
              onIrAlTablero={() => setPestana("tablero")}
              onRefresh={() => cargarDatos(periodoId)}
              onSuccess={mostrarOk}
              onError={mostrarError}
            />
          )}

          {pestana === "parametrizacion" && usuario.rol !== "DOCENTE" && (
            <ParametrizationView
              usuario={usuario}
              periodoId={periodoId}
              periodoCerrado={periodoActual?.estado === "CERRADO"}
              carreras={carreras}
              docentes={docentes}
              espacios={espacios}
              paralelos={paralelos}
              asignaturas={asignaturas}
              asignaciones={asignaciones}
              onRefresh={() => cargarDatos(periodoId)}
              onSuccess={mostrarOk}
              onError={mostrarError}
              onShowTempPassword={setTempPassInfo}
            />
          )}

          {pestana === "admin" && usuario.rol === "ADMIN" && (
            <AdminPanel
              usuario={usuario}
              periodos={periodos}
              carreras={carreras}
              coordinadores={coordinadores}
              totalDocentes={docentes.length}
              totalEspacios={espacios.length}
              onRefresh={() => cargarDatos(periodoId)}
              onUpdateInstitucion={(inst: Institucion) =>
                setUsuario((prev) => (prev ? { ...prev, institucion: inst } : prev))
              }
              onSuccess={mostrarOk}
              onError={mostrarError}
              onShowTempPassword={setTempPassInfo}
            />
          )}
        </main>
      </div>

      {/* Toast flotante */}
      {toast && (
        <div
          className={`fixed bottom-5 right-5 z-50 flex max-w-md items-center gap-3 rounded-2xl border px-4 py-3.5 text-xs font-semibold shadow-xl no-print ${
            toast.tipo === "ok"
              ? "border-emerald-300 bg-emerald-50 text-emerald-950"
              : "border-red-300 bg-red-50 text-red-950"
          }`}
        >
          {toast.tipo === "ok" ? (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
          ) : (
            <AlertCircle className="h-4 w-4 shrink-0 text-red-600" />
          )}
          <span className="leading-relaxed">{toast.texto}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="ml-auto rounded p-0.5 opacity-60 hover:opacity-100 cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Cambio obligatorio o voluntario de contraseña */}
      {(usuario.debe_cambiar_clave || modalClaveVoluntario) && (
        <ForcePasswordModal
          obligatorio={usuario.debe_cambiar_clave}
          nombreUsuario={usuario.nombres}
          onSuccess={() => {
            setUsuario((prev) => (prev ? { ...prev, debe_cambiar_clave: false } : prev));
            setModalClaveVoluntario(false);
            mostrarOk("Contraseña actualizada correctamente.");
          }}
          onCancel={() => setModalClaveVoluntario(false)}
        />
      )}

      {/* Modal de credencial temporal generada */}
      <TempPasswordModal info={tempPassInfo} onClose={() => setTempPassInfo(null)} />
    </div>
  );
}
