export interface Institucion {
  id: number;
  siglas: string;
  nombre: string;
  subtitulo: string;
  color_primario: string;
  logo_url: string | null;
}

export interface CarreraResumen {
  id: number;
  codigo: string;
  nombre: string;
}

export interface UsuarioSesion {
  id: number;
  cedula?: string;
  nombres: string;
  correo: string;
  rol: "ADMIN" | "COORDINADOR" | "DOCENTE";
  titulo?: string | null;
  institucion_id: number;
  carrera_id: number | null;
  carreras: CarreraResumen[];
  debe_cambiar_clave: boolean;
  institucion: Institucion;
}

export interface AuthResponse extends UsuarioSesion {
  access_token: string;
  token_type: string;
  usuario: UsuarioSesion;
}

export interface Periodo {
  id: number;
  codigo: string;
  estado: "PLANIFICACION" | "ACTIVO" | "CERRADO";
}

export interface Carrera {
  id: number;
  codigo: string;
  nombre: string;
}

export interface Coordinador {
  id: number;
  cedula: string;
  nombres: string;
  correo: string;
  debe_cambiar_clave?: boolean;
  carreras: string[];
  carreras_ids?: number[];
}

export interface Paralelo {
  id: number;
  carrera_id: number;
  carrera_codigo: string;
  nivel: number;
  codigo: string;
  jornada: string;
  num_estudiantes: number;
}

export interface Asignatura {
  id: number;
  carrera_id: number;
  carrera_codigo?: string;
  nivel: number;
  codigo: string;
  nombre: string;
  horas_semanales: number;
  requiere_laboratorio: boolean;
}

export interface Docente {
  id: number;
  cedula: string;
  nombres: string;
  correo: string;
  titulo: string;
  horas_contrato: number;
  max_horas_docencia: number;
  debe_cambiar_clave?: boolean;
}

export interface Espacio {
  id: number;
  codigo: string;
  tipo: "AULA" | "LABORATORIO";
  capacidad: number;
  recursos?: string;
}

export interface Franja {
  id: number;
  jornada: string;
  dia_semana: number;
  hora_inicio: string;
  hora_fin: string;
}

export interface Asignacion {
  id: number;
  paralelo_id: number;
  paralelo_texto: string;
  asignatura_id?: number;
  asignatura_nombre: string;
  horas_semanales: number;
  requiere_laboratorio: boolean;
  docente_id: number;
  docente_nombre: string;
}

export interface Indisponibilidad {
  id?: number;
  docente_id: number;
  franja_id: number;
  motivo: string;
}

export interface BloqueHorario {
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
