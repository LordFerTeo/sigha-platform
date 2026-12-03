from sqlalchemy import (
    Boolean,
    Column,
    ForeignKey,
    Integer,
    String,
    UniqueConstraint,
)
from sqlalchemy.orm import relationship
from app.infrastructure.database.conexion import Base


class InstitucionORM(Base):
    __tablename__ = "instituciones"
    id = Column(Integer, primary_key=True, index=True)
    siglas = Column(String(20), unique=True, nullable=False)
    nombre = Column(String(160), nullable=False)
    subtitulo = Column(
        String(200),
        nullable=False,
        default="Sistema Inteligente de Gestión de Horarios Académicos",
    )
    color_primario = Column(String(20), nullable=False, default="#1e40af")
    logo_url = Column(String(300), nullable=True)


class PeriodoORM(Base):
    __tablename__ = "periodos_academicos"
    id = Column(Integer, primary_key=True, index=True)
    institucion_id = Column(Integer, ForeignKey("instituciones.id"), nullable=False, default=1)
    codigo = Column(String(30), unique=True, nullable=False)
    estado = Column(String(20), nullable=False, default="ACTIVO")  # PLANIFICACION | ACTIVO | CERRADO


class CarreraORM(Base):
    __tablename__ = "carreras"
    id = Column(Integer, primary_key=True, index=True)
    institucion_id = Column(Integer, ForeignKey("instituciones.id"), nullable=False, default=1)
    codigo = Column(String(20), unique=True, nullable=False)
    nombre = Column(String(120), nullable=False)


class UsuarioORM(Base):
    __tablename__ = "usuarios"
    id = Column(Integer, primary_key=True, index=True)
    institucion_id = Column(Integer, ForeignKey("instituciones.id"), nullable=False, default=1)
    cedula = Column(String(20), unique=True, nullable=False)
    nombres = Column(String(120), nullable=False)
    correo = Column(String(120), unique=True, nullable=False)
    password_hash = Column(String(255), nullable=False)
    rol = Column(String(20), nullable=False)  # ADMIN | COORDINADOR | DOCENTE
    titulo = Column(String(100), nullable=True)
    horas_contrato = Column(Integer, default=40)
    max_horas_docencia = Column(Integer, default=20)
    carrera_id = Column(Integer, ForeignKey("carreras.id"), nullable=True)
    debe_cambiar_clave = Column(Boolean, nullable=False, default=False)
    activo = Column(Boolean, nullable=False, default=True)

    institucion = relationship("InstitucionORM")


class CoordinadorCarreraORM(Base):
    __tablename__ = "coordinador_carreras"
    id = Column(Integer, primary_key=True, index=True)
    usuario_id = Column(Integer, ForeignKey("usuarios.id"), nullable=False)
    carrera_id = Column(Integer, ForeignKey("carreras.id"), nullable=False)

    usuario = relationship("UsuarioORM")
    carrera = relationship("CarreraORM")

    __table_args__ = (
        UniqueConstraint("usuario_id", "carrera_id", name="uq_coordinador_carrera"),
    )


class EspacioFisicoORM(Base):
    __tablename__ = "espacios_fisicos"
    id = Column(Integer, primary_key=True, index=True)
    institucion_id = Column(Integer, ForeignKey("instituciones.id"), nullable=False, default=1)
    codigo = Column(String(30), unique=True, nullable=False)
    tipo = Column(String(20), nullable=False)  # AULA | LABORATORIO
    capacidad = Column(Integer, nullable=False)
    tiene_proyector = Column(Boolean, default=True)
    recursos = Column(String(200), default="Proyector, Pizarra")


class ParaleloORM(Base):
    __tablename__ = "paralelos"
    id = Column(Integer, primary_key=True, index=True)
    carrera_id = Column(Integer, ForeignKey("carreras.id"), nullable=False)
    periodo_id = Column(Integer, ForeignKey("periodos_academicos.id"), nullable=False)
    nivel = Column(Integer, nullable=False)
    codigo = Column(String(10), nullable=False)
    jornada = Column(String(20), nullable=False)  # MATUTINA | VESPERTINA | NOCTURNA
    num_estudiantes = Column(Integer, nullable=False)

    carrera = relationship("CarreraORM")


class AsignaturaORM(Base):
    __tablename__ = "asignaturas"
    id = Column(Integer, primary_key=True, index=True)
    carrera_id = Column(Integer, ForeignKey("carreras.id"), nullable=False)
    nivel = Column(Integer, nullable=False)
    codigo = Column(String(20), nullable=False)
    nombre = Column(String(120), nullable=False)
    horas_semanales = Column(Integer, nullable=False)
    requiere_laboratorio = Column(Boolean, default=False)
    modalidad = Column(String(20), default="PRESENCIAL")
    duracion_bloque = Column(Integer, default=2)


class FranjaHorariaORM(Base):
    __tablename__ = "franjas_horarias"
    id = Column(Integer, primary_key=True, index=True)
    periodo_id = Column(Integer, ForeignKey("periodos_academicos.id"), nullable=False)
    jornada = Column(String(20), nullable=False)
    dia_semana = Column(Integer, nullable=False)  # 1=Lunes .. 5=Viernes
    hora_inicio = Column(String(10), nullable=False)
    hora_fin = Column(String(10), nullable=False)
    duracion_horas = Column(Integer, default=2)


class DocenteDisponibilidadORM(Base):
    __tablename__ = "docente_disponibilidad"
    id = Column(Integer, primary_key=True, index=True)
    periodo_id = Column(Integer, ForeignKey("periodos_academicos.id"), nullable=False)
    docente_id = Column(Integer, ForeignKey("usuarios.id"), nullable=False)
    franja_id = Column(Integer, ForeignKey("franjas_horarias.id"), nullable=False)
    disponible = Column(Boolean, default=False)  # False = Bloqueado / No disponible
    motivo = Column(String(120), default="Gestión / Reunión académica")

    __table_args__ = (
        UniqueConstraint("periodo_id", "docente_id", "franja_id", name="uq_docente_disp_franja"),
    )


class AsignacionAcademicaORM(Base):
    __tablename__ = "asignaciones_academicas"
    id = Column(Integer, primary_key=True, index=True)
    periodo_id = Column(Integer, ForeignKey("periodos_academicos.id"), nullable=False)
    paralelo_id = Column(Integer, ForeignKey("paralelos.id"), nullable=False)
    asignatura_id = Column(Integer, ForeignKey("asignaturas.id"), nullable=False)
    docente_id = Column(Integer, ForeignKey("usuarios.id"), nullable=False)

    paralelo = relationship("ParaleloORM")
    asignatura = relationship("AsignaturaORM")
    docente = relationship("UsuarioORM")


class BloqueHorarioORM(Base):
    __tablename__ = "horarios"
    id = Column(Integer, primary_key=True, index=True)
    periodo_id = Column(Integer, ForeignKey("periodos_academicos.id"), nullable=False)
    asignacion_id = Column(Integer, ForeignKey("asignaciones_academicas.id"), nullable=False)
    docente_id = Column(Integer, ForeignKey("usuarios.id"), nullable=False)
    paralelo_id = Column(Integer, ForeignKey("paralelos.id"), nullable=False)
    espacio_id = Column(Integer, ForeignKey("espacios_fisicos.id"), nullable=True)
    franja_id = Column(Integer, ForeignKey("franjas_horarias.id"), nullable=False)
    fijado_manualmente = Column(Boolean, default=False)

    asignacion = relationship("AsignacionAcademicaORM")
    espacio = relationship("EspacioFisicoORM")
    franja = relationship("FranjaHorariaORM")

    __table_args__ = (
        UniqueConstraint("periodo_id", "docente_id", "franja_id", name="uq_periodo_docente_franja"),
        UniqueConstraint("periodo_id", "paralelo_id", "franja_id", name="uq_periodo_paralelo_franja"),
        UniqueConstraint("periodo_id", "espacio_id", "franja_id", name="uq_periodo_espacio_franja"),
    )
