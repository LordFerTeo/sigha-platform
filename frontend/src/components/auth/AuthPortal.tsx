"use client";

import React, { useEffect, useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Building2,
  CalendarRange,
  Check,
  CheckCircle2,
  Cpu,
  FileSpreadsheet,
  IdCard,
  Loader2,
  Lock,
  Mail,
  ShieldCheck,
  User,
} from "lucide-react";
import { apiFetch, setToken } from "@/lib/api";
import {
  evaluarFortalezaClave,
  soloDigitos,
  validarCedulaEC,
  validarClaveFuerte,
  validarCorreo,
} from "@/lib/validators";
import { AuthResponse, Institucion } from "@/types/sigha";
import { FormField } from "@/components/ui/FormField";

interface AuthPortalProps {
  onAuthenticated: (data: AuthResponse) => void;
}

type ModoAuth = "login" | "registro" | "recuperar";

const COLORES_CORPORATIVOS = [
  { hex: "#1e40af", nombre: "Azul Institucional" },
  { hex: "#0f766e", nombre: "Verde Esmeralda" },
  { hex: "#4338ca", nombre: "Índigo Académico" },
  { hex: "#9f1239", nombre: "Vino Universitario" },
  { hex: "#0f172a", nombre: "Pizarra Ejecutivo" },
  { hex: "#b45309", nombre: "Ámbar Técnico" },
];

export function AuthPortal({ onAuthenticated }: AuthPortalProps) {
  const [modo, setModo] = useState<ModoAuth>("login");
  const [pasoRegistro, setPasoRegistro] = useState<1 | 2>(1);
  const [instPublica, setInstPublica] = useState<Institucion>({
    id: 1,
    siglas: "SIGHA",
    nombre: "SIGHA Cloud",
    subtitulo: "Sistema Inteligente de Gestión de Horarios Académicos",
    color_primario: "#1e40af",
    logo_url: null,
  });

  // Estado Login
  const [correo, setCorreo] = useState("");
  const [password, setPassword] = useState("");
  const [mantenerSesion, setMantenerSesion] = useState(true);
  const [servidorOnline, setServidorOnline] = useState<"checking" | "online" | "offline">("checking");
  const [errLogin, setErrLogin] = useState<Record<string, string | null>>({});

  // Estado Recuperación
  const [correoRec, setCorreoRec] = useState("");
  const [errRec, setErrRec] = useState<string | null>(null);
  const [okRec, setOkRec] = useState<string | null>(null);

  // Estado Registro Institución
  const [regInst, setRegInst] = useState({
    institucion_nombre: "",
    institucion_siglas: "",
    institucion_subtitulo: "Planificación y Optimización de Horarios Académicos",
    color_primario: "#1e40af",
    admin_cedula: "",
    admin_nombres: "",
    admin_correo: "",
    admin_password: "",
    admin_password_confirm: "",
  });
  const [errReg, setErrReg] = useState<Record<string, string | null>>({});

  const [cargando, setCargando] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<{ institucion: Institucion }>("/public/institucion")
      .then((res) => {
        if (res?.institucion) setInstPublica(res.institucion);
        setServidorOnline("online");
      })
      .catch(() => {
        setServidorOnline("offline");
      });
  }, []);

  const colorActivo = modo === "registro" ? regInst.color_primario : instPublica.color_primario;
  const fortalezaReg = evaluarFortalezaClave(regInst.admin_password);

  const cambiarModo = (nuevo: ModoAuth) => {
    setModo(nuevo);
    setPasoRegistro(1);
    setErrorBanner(null);
    setErrLogin({});
    setErrReg({});
    setErrRec(null);
    setOkRec(null);
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorBanner(null);

    const errs: Record<string, string | null> = {
      correo: validarCorreo(correo),
      password: password.trim() ? null : "Ingresa tu contraseña.",
    };
    setErrLogin(errs);
    if (Object.values(errs).some(Boolean)) return;

    setCargando(true);
    try {
      const data = await apiFetch<AuthResponse>("/auth/login", {
        method: "POST",
        body: JSON.stringify({
          correo: correo.trim().toLowerCase(),
          password,
        }),
      });
      setToken(data.access_token, mantenerSesion);
      onAuthenticated(data);
    } catch (err: any) {
      setErrorBanner(err.message || "No se pudo iniciar sesión.");
    } finally {
      setCargando(false);
    }
  };

  const avanzarPasoRegistro = () => {
    setErrorBanner(null);
    const errs: Record<string, string | null> = {
      institucion_nombre:
        regInst.institucion_nombre.trim().length < 4
          ? "Ingresa el nombre oficial de la institución (mínimo 4 caracteres)."
          : null,
      institucion_siglas:
        regInst.institucion_siglas.trim().length < 2
          ? "Ingresa siglas cortas válidas (ej. IST-MANTA, ULEAM)."
          : null,
    };
    setErrReg(errs);
    if (Object.values(errs).some(Boolean)) return;
    setPasoRegistro(2);
  };

  const handleRegistroInstitucion = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorBanner(null);

    const errs: Record<string, string | null> = {
      admin_cedula: validarCedulaEC(regInst.admin_cedula),
      admin_nombres:
        regInst.admin_nombres.trim().length < 5
          ? "Ingresa nombres y apellidos completos (mínimo 5 caracteres)."
          : null,
      admin_correo: validarCorreo(regInst.admin_correo),
      admin_password: validarClaveFuerte(regInst.admin_password),
      admin_password_confirm:
        regInst.admin_password_confirm !== regInst.admin_password
          ? "Las contraseñas no coinciden."
          : regInst.admin_password_confirm
          ? null
          : "Confirma la contraseña maestra.",
    };
    setErrReg(errs);
    if (Object.values(errs).some(Boolean)) return;

    setCargando(true);
    try {
      const data = await apiFetch<AuthResponse>("/auth/registrar-institucion", {
        method: "POST",
        body: JSON.stringify({
          institucion_nombre: regInst.institucion_nombre.trim(),
          institucion_siglas: regInst.institucion_siglas.trim().toUpperCase(),
          institucion_subtitulo: regInst.institucion_subtitulo.trim(),
          color_primario: regInst.color_primario,
          admin_cedula: regInst.admin_cedula.trim(),
          admin_nombres: regInst.admin_nombres.trim(),
          admin_correo: regInst.admin_correo.trim().toLowerCase(),
          admin_password: regInst.admin_password,
        }),
      });
      setToken(data.access_token);
      onAuthenticated(data);
    } catch (err: any) {
      setErrorBanner(err.message || "No se pudo completar el registro institucional.");
    } finally {
      setCargando(false);
    }
  };

  const handleRecuperar = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorBanner(null);
    setOkRec(null);
    const err = validarCorreo(correoRec);
    setErrRec(err);
    if (err) return;

    setCargando(true);
    try {
      const res = await apiFetch<{ mensaje: string }>("/auth/solicitar-recuperacion", {
        method: "POST",
        body: JSON.stringify({ correo: correoRec.trim().toLowerCase() }),
      });
      setOkRec(res.mensaje);
    } catch (err: any) {
      setErrorBanner(err.message || "Error al procesar la solicitud.");
    } finally {
      setCargando(false);
    }
  };

  return (
    <div className="min-h-screen grid lg:grid-cols-12 bg-slate-50">
      {/* Panel Izquierdo: Identidad y Propuesta Técnica */}
      <aside className="relative hidden lg:flex lg:col-span-6 xl:col-span-7 flex-col justify-between overflow-hidden bg-slate-950 p-12 text-white">
        <div
          className="pointer-events-none absolute -top-32 -left-32 h-96 w-96 rounded-full opacity-25 blur-3xl transition-colors duration-500"
          style={{ backgroundColor: colorActivo }}
        />
        <div
          className="pointer-events-none absolute -bottom-32 -right-24 h-96 w-96 rounded-full opacity-20 blur-3xl transition-colors duration-500"
          style={{ backgroundColor: colorActivo }}
        />

        <div className="relative z-10 flex items-center gap-3.5">
          <div
            className="flex h-11 w-11 items-center justify-center rounded-xl text-white shadow-lg transition-colors duration-300"
            style={{ backgroundColor: colorActivo }}
          >
            <CalendarRange className="h-6 w-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-lg font-bold tracking-tight">SIGHA</span>
              <span className="rounded-md bg-white/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-slate-200 border border-white/10">
                Enterprise
              </span>
            </div>
            <p className="text-xs text-slate-400">
              {modo === "registro" && regInst.institucion_siglas
                ? regInst.institucion_siglas.toUpperCase()
                : instPublica.siglas}
            </p>
          </div>
        </div>

        <div className="relative z-10 max-w-xl space-y-8">
          <div className="space-y-4">
            <p className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3.5 py-1 text-xs font-medium text-slate-300">
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: colorActivo }}
              />
              {modo === "registro" && regInst.institucion_nombre
                ? regInst.institucion_nombre
                : instPublica.nombre}
            </p>
            <h1 className="text-4xl font-bold tracking-tight leading-tight text-white">
              Planificación horaria sin cruces, en segundos y auditable.
            </h1>
            <p className="text-base leading-relaxed text-slate-300">
              {modo === "registro" && regInst.institucion_subtitulo
                ? regInst.institucion_subtitulo
                : instPublica.subtitulo}
            </p>
          </div>

          <div className="grid gap-4 pt-2">
            <div className="flex items-start gap-3.5 rounded-2xl border border-white/10 bg-white/[0.03] p-4">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white/10 text-blue-300">
                <Cpu className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-white">
                  Optimización Matemática CP-SAT
                </h3>
                <p className="text-xs leading-relaxed text-slate-400 mt-0.5">
                  Asigna docentes, aulas, laboratorios y jornadas garantizando cero conflictos por restricciones duras.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3.5 rounded-2xl border border-white/10 bg-white/[0.03] p-4">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white/10 text-emerald-300">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-white">
                  Control Multi-Carrera y Topes Docentes
                </h3>
                <p className="text-xs leading-relaxed text-slate-400 mt-0.5">
                  Aislamiento institucional, control de acceso por roles y validación estricta de carga horaria semanal.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3.5 rounded-2xl border border-white/10 bg-white/[0.03] p-4">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white/10 text-amber-300">
                <FileSpreadsheet className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-white">
                  Interoperabilidad SICSE (Excel y PDF Oficial)
                </h3>
                <p className="text-xs leading-relaxed text-slate-400 mt-0.5">
                  Carga masiva de mallas y exportación lista para auditoría académica con resumen de docentes y espacios.
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="relative z-10 flex items-center justify-between text-xs text-slate-400 border-t border-white/10 pt-5">
          <span>© 2026 SIGHA · Gestión Académica</span>
          <span className="inline-flex items-center gap-2">
            <span
              className={`h-2 w-2 rounded-full ${
                servidorOnline === "online"
                  ? "bg-emerald-400"
                  : servidorOnline === "offline"
                  ? "bg-amber-400"
                  : "bg-slate-500 animate-pulse"
              }`}
            />
            {servidorOnline === "online"
              ? "Servicios operativos"
              : servidorOnline === "offline"
              ? "Reconectando servidor..."
              : "Verificando servicio..."}
          </span>
        </div>
      </aside>

      {/* Panel Derecho: Formularios Corporativos */}
      <main className="lg:col-span-6 xl:col-span-5 flex flex-col justify-center px-6 py-10 sm:px-12 lg:px-14 bg-white">
        <div className="mx-auto w-full max-w-md space-y-6">
          {/* Header móvil */}
          <div className="flex lg:hidden items-center gap-3 pb-2">
            <div
              className="flex h-10 w-10 items-center justify-center rounded-xl text-white"
              style={{ backgroundColor: colorActivo }}
            >
              <CalendarRange className="h-5 w-5" />
            </div>
            <div>
              <p className="text-base font-bold text-slate-900">SIGHA Enterprise</p>
              <p className="text-xs text-slate-500">{instPublica.nombre}</p>
            </div>
          </div>

          {errorBanner && (
            <div className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{errorBanner}</span>
            </div>
          )}

          {/* VISTA 1: INICIAR SESIÓN */}
          {modo === "login" && (
            <div className="space-y-6">
              <div className="space-y-1.5">
                <h2 className="text-2xl font-bold tracking-tight text-slate-900">
                  Iniciar sesión
                </h2>
                <p className="text-sm text-slate-500">
                  Accede con tus credenciales institucionales para gestionar o consultar horarios.
                </p>
              </div>

              <form onSubmit={handleLogin} noValidate className="space-y-4">
                <FormField
                  label="Correo institucional"
                  name="correo"
                  type="email"
                  value={correo}
                  onChange={(v) => {
                    setCorreo(v);
                    setErrLogin((p) => ({ ...p, correo: null }));
                  }}
                  placeholder="nombre.apellido@institucion.edu.ec"
                  icon={<Mail className="h-4 w-4" />}
                  error={errLogin.correo}
                  autoComplete="email"
                />

                <div className="space-y-1.5">
                  <FormField
                    label="Contraseña"
                    name="password"
                    type="password"
                    value={password}
                    onChange={(v) => {
                      setPassword(v);
                      setErrLogin((p) => ({ ...p, password: null }));
                    }}
                    placeholder="Ingresa tu contraseña"
                    icon={<Lock className="h-4 w-4" />}
                    error={errLogin.password}
                    autoComplete="current-password"
                  />
                  <div className="flex items-center justify-between pt-1">
                    <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-600 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={mantenerSesion}
                        onChange={(e) => setMantenerSesion(e.target.checked)}
                        className="h-3.5 w-3.5 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                      />
                      <span>Mantener sesión iniciada</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => cambiarModo("recuperar")}
                      className="text-xs font-semibold text-blue-600 hover:text-blue-700 transition cursor-pointer"
                    >
                      ¿Olvidaste tu contraseña?
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={cargando}
                  style={{ backgroundColor: colorActivo }}
                  className="w-full flex items-center justify-center gap-2 rounded-xl py-3 text-sm font-semibold text-white shadow-sm hover:opacity-95 disabled:opacity-60 transition cursor-pointer"
                >
                  {cargando ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>Verificando credenciales...</span>
                    </>
                  ) : (
                    <>
                      <span>Ingresar a la plataforma</span>
                      <ArrowRight className="h-4 w-4" />
                    </>
                  )}
                </button>
              </form>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2">
                <p className="text-xs font-semibold text-slate-700">
                  ¿Eres docente o coordinador?
                </p>
                <p className="text-xs leading-relaxed text-slate-500">
                  Las cuentas de personal académico son aprovisionadas por tu coordinación o decanato. En tu primer ingreso el sistema te pedirá definir tu contraseña personal.
                </p>
              </div>

              <div className="border-t border-slate-200 pt-5 text-center">
                <p className="text-xs text-slate-500">
                  ¿Deseas implementar SIGHA en una nueva institución educativa?
                </p>
                <button
                  type="button"
                  onClick={() => cambiarModo("registro")}
                  className="mt-1.5 inline-flex items-center gap-1.5 text-sm font-semibold text-blue-600 hover:text-blue-700 transition cursor-pointer"
                >
                  <Building2 className="h-4 w-4" />
                  <span>Registrar nueva institución</span>
                </button>
              </div>
            </div>
          )}

          {/* VISTA 2: RECUPERAR ACCESO */}
          {modo === "recuperar" && (
            <div className="space-y-6">
              <button
                type="button"
                onClick={() => cambiarModo("login")}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-800 transition cursor-pointer"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Volver al inicio de sesión</span>
              </button>

              <div className="space-y-1.5">
                <h2 className="text-2xl font-bold tracking-tight text-slate-900">
                  Recuperar acceso
                </h2>
                <p className="text-sm text-slate-500">
                  Registra tu solicitud de restablecimiento con tu correo institucional.
                </p>
              </div>

              {okRec ? (
                <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-5 space-y-3">
                  <div className="flex items-center gap-2 text-emerald-800 font-semibold text-sm">
                    <CheckCircle2 className="h-5 w-5" />
                    <span>Solicitud registrada</span>
                  </div>
                  <p className="text-xs leading-relaxed text-emerald-700">{okRec}</p>
                  <button
                    type="button"
                    onClick={() => cambiarModo("login")}
                    className="mt-1 inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-800 underline"
                  >
                    Regresar al login
                  </button>
                </div>
              ) : (
                <form onSubmit={handleRecuperar} noValidate className="space-y-4">
                  <FormField
                    label="Correo institucional"
                    name="correo_recuperar"
                    type="email"
                    value={correoRec}
                    onChange={(v) => {
                      setCorreoRec(v);
                      setErrRec(null);
                    }}
                    placeholder="docente@institucion.edu.ec"
                    icon={<Mail className="h-4 w-4" />}
                    error={errRec}
                  />
                  <button
                    type="submit"
                    disabled={cargando}
                    style={{ backgroundColor: colorActivo }}
                    className="w-full flex items-center justify-center gap-2 rounded-xl py-3 text-sm font-semibold text-white shadow-sm hover:opacity-95 disabled:opacity-60 transition cursor-pointer"
                  >
                    {cargando ? "Procesando..." : "Solicitar restablecimiento"}
                  </button>
                </form>
              )}
            </div>
          )}

          {/* VISTA 3: REGISTRAR NUEVA INSTITUCIÓN (ONBOARDING SAAS) */}
          {modo === "registro" && (
            <div className="space-y-5">
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() =>
                    pasoRegistro === 2 ? setPasoRegistro(1) : cambiarModo("login")
                  }
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-800 transition cursor-pointer"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  <span>{pasoRegistro === 2 ? "Paso anterior" : "Volver al login"}</span>
                </button>
                <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-600">
                  Paso {pasoRegistro} de 2
                </span>
              </div>

              <div className="space-y-1">
                <h2 className="text-2xl font-bold tracking-tight text-slate-900">
                  {pasoRegistro === 1
                    ? "Configura tu institución"
                    : "Cuenta de Administrador"}
                </h2>
                <p className="text-sm text-slate-500">
                  {pasoRegistro === 1
                    ? "Crea un espacio aislado con tu marca y periodo académico inicial."
                    : "Define el titular responsable de administrar carreras y coordinadores."}
                </p>
              </div>

              {pasoRegistro === 1 ? (
                <div className="space-y-4">
                  <FormField
                    label="Nombre de la institución o facultad"
                    name="institucion_nombre"
                    value={regInst.institucion_nombre}
                    onChange={(v) => {
                      setRegInst((p) => ({ ...p, institucion_nombre: v }));
                      setErrReg((p) => ({ ...p, institucion_nombre: null }));
                    }}
                    placeholder="Ej. Instituto Superior Tecnológico del Pacífico"
                    icon={<Building2 className="h-4 w-4" />}
                    error={errReg.institucion_nombre}
                  />

                  <FormField
                    label="Siglas oficiales"
                    name="institucion_siglas"
                    value={regInst.institucion_siglas}
                    maxLength={20}
                    onChange={(v) => {
                      setRegInst((p) => ({
                        ...p,
                        institucion_siglas: v.toUpperCase().replace(/[^A-Z0-9-]/g, ""),
                      }));
                      setErrReg((p) => ({ ...p, institucion_siglas: null }));
                    }}
                    placeholder="Ej. ISTP-MANTA"
                    error={errReg.institucion_siglas}
                    hint="Se mostrará en encabezados, tablero y reportes oficiales."
                  />

                  <FormField
                    label="Subtítulo descriptivo"
                    name="institucion_subtitulo"
                    value={regInst.institucion_subtitulo}
                    onChange={(v) => setRegInst((p) => ({ ...p, institucion_subtitulo: v }))}
                    placeholder="Gestión y Optimización de Horarios Académicos"
                  />

                  <div className="space-y-2">
                    <span className="block text-xs font-semibold uppercase tracking-wide text-slate-600">
                      Color corporativo
                    </span>
                    <div className="flex flex-wrap gap-2.5">
                      {COLORES_CORPORATIVOS.map((c) => {
                        const seleccionado = regInst.color_primario === c.hex;
                        return (
                          <button
                            key={c.hex}
                            type="button"
                            onClick={() =>
                              setRegInst((p) => ({ ...p, color_primario: c.hex }))
                            }
                            title={c.nombre}
                            style={{ backgroundColor: c.hex }}
                            className={`flex h-9 w-9 items-center justify-center rounded-xl text-white transition cursor-pointer ${
                              seleccionado
                                ? "ring-2 ring-offset-2 ring-slate-900 scale-105"
                                : "opacity-80 hover:opacity-100"
                            }`}
                          >
                            {seleccionado && <Check className="h-4 w-4" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={avanzarPasoRegistro}
                    style={{ backgroundColor: colorActivo }}
                    className="w-full flex items-center justify-center gap-2 rounded-xl py-3 text-sm font-semibold text-white shadow-sm hover:opacity-95 transition cursor-pointer"
                  >
                    <span>Continuar al paso 2</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              ) : (
                <form onSubmit={handleRegistroInstitucion} noValidate className="space-y-3.5">
                  <FormField
                    label="Cédula ecuatoriana del administrador"
                    name="admin_cedula"
                    value={regInst.admin_cedula}
                    inputMode="numeric"
                    maxLength={10}
                    onChange={(v) => {
                      setRegInst((p) => ({ ...p, admin_cedula: soloDigitos(v, 10) }));
                      setErrReg((p) => ({ ...p, admin_cedula: null }));
                    }}
                    placeholder="10 dígitos (validación Módulo 10)"
                    icon={<IdCard className="h-4 w-4" />}
                    error={errReg.admin_cedula}
                  />

                  <FormField
                    label="Nombres y apellidos completos"
                    name="admin_nombres"
                    value={regInst.admin_nombres}
                    onChange={(v) => {
                      setRegInst((p) => ({ ...p, admin_nombres: v }));
                      setErrReg((p) => ({ ...p, admin_nombres: null }));
                    }}
                    placeholder="Ej. Ing. María Fernanda Torres"
                    icon={<User className="h-4 w-4" />}
                    error={errReg.admin_nombres}
                  />

                  <FormField
                    label="Correo institucional del administrador"
                    name="admin_correo"
                    type="email"
                    value={regInst.admin_correo}
                    onChange={(v) => {
                      setRegInst((p) => ({ ...p, admin_correo: v }));
                      setErrReg((p) => ({ ...p, admin_correo: null }));
                    }}
                    placeholder="admin@institucion.edu.ec"
                    icon={<Mail className="h-4 w-4" />}
                    error={errReg.admin_correo}
                  />

                  <FormField
                    label="Contraseña maestra"
                    name="admin_password"
                    type="password"
                    value={regInst.admin_password}
                    onChange={(v) => {
                      setRegInst((p) => ({ ...p, admin_password: v }));
                      setErrReg((p) => ({ ...p, admin_password: null }));
                    }}
                    placeholder="Mínimo 8 caracteres, mayúscula y número"
                    icon={<Lock className="h-4 w-4" />}
                    error={errReg.admin_password}
                  />

                  {regInst.admin_password.length > 0 && (
                    <div className="space-y-1.5">
                      <div className="grid grid-cols-4 gap-1">
                        {[1, 2, 3, 4].map((lvl) => (
                          <div
                            key={lvl}
                            className={`h-1.5 rounded-full ${
                              fortalezaReg.score >= lvl
                                ? fortalezaReg.colorBarra
                                : "bg-slate-200"
                            }`}
                          />
                        ))}
                      </div>
                      <p className="text-[11px] text-slate-500">
                        Fortaleza: <strong className="text-slate-700">{fortalezaReg.etiqueta}</strong>
                      </p>
                    </div>
                  )}

                  <FormField
                    label="Confirmar contraseña"
                    name="admin_password_confirm"
                    type="password"
                    value={regInst.admin_password_confirm}
                    onChange={(v) => {
                      setRegInst((p) => ({ ...p, admin_password_confirm: v }));
                      setErrReg((p) => ({ ...p, admin_password_confirm: null }));
                    }}
                    placeholder="Repite la contraseña"
                    icon={<Lock className="h-4 w-4" />}
                    error={errReg.admin_password_confirm}
                  />

                  <button
                    type="submit"
                    disabled={cargando}
                    style={{ backgroundColor: colorActivo }}
                    className="w-full flex items-center justify-center gap-2 rounded-xl py-3 text-sm font-semibold text-white shadow-sm hover:opacity-95 disabled:opacity-60 transition cursor-pointer"
                  >
                    {cargando ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        <span>Creando espacio institucional...</span>
                      </>
                    ) : (
                      <span>Crear institución y entrar</span>
                    )}
                  </button>
                </form>
              )}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
