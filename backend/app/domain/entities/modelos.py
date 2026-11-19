from dataclasses import dataclass, field
from typing import List, Optional
from .enums import (
    RolUsuario,
    EstadoPeriodo,
    Jornada,
    TipoEspacio,
    ModalidadAsignatura,
)


@dataclass
class PeriodoAcademico:
    id: Optional[int]
    codigo: str  # Ej: "2026-2"
    estado: EstadoPeriodo = EstadoPeriodo.PLANIFICACION

    def permite_edicion(self) -> bool:
        return self.estado in (EstadoPeriodo.PLANIFICACION, EstadoPeriodo.ACTIVO)


@dataclass
class Carrera:
    id: Optional[int]
    codigo: str  # Ej: "TI"
    nombre: str  # Ej: "Tecnologías de la Información"


@dataclass
class Usuario:
    id: Optional[int]
    cedula: str
    nombres: str
    correo: str
    rol: RolUsuario
    carreras_asignadas: List[int] = field(default_factory=list)


class Docente(Usuario):
    """Separa horas de contrato (40h) de horas reales máximas en aula (20h por defecto)."""

    def __init__(
        self,
        id: Optional[int],
        cedula: str,
        nombres: str,
        correo: str,
        titulo: str,
        horas_contrato: int = 40,
        max_horas_docencia: int = 20,
        carreras_asignadas: Optional[List[int]] = None,
    ):
        super().__init__(
            id=id,
            cedula=cedula,
            nombres=nombres,
            correo=correo,
            rol=RolUsuario.DOCENTE,
            carreras_asignadas=carreras_asignadas or [],
        )
        self.titulo = titulo
        self.horas_contrato = horas_contrato
        self._max_horas_docencia = max_horas_docencia
        self.horas_asignadas_actuales = 0

    @property
    def max_horas_docencia(self) -> int:
        return self._max_horas_docencia

    @max_horas_docencia.setter
    def max_horas_docencia(self, valor: int):
        if not (1 <= valor <= self.horas_contrato):
            raise ValueError("Las horas de docencia deben estar entre 1 y las horas de contrato.")
        self._max_horas_docencia = valor

    def puede_asumir_horas(self, horas_nuevas: int) -> bool:
        return (self.horas_asignadas_actuales + horas_nuevas) <= self._max_horas_docencia


@dataclass
class EspacioFisico:
    id: Optional[int]
    codigo: str  # Ej: "Lab-204" o "Aula-101"
    tipo: TipoEspacio
    capacidad: int
    tiene_proyector: bool = True

    def soporta_grupo(self, num_estudiantes: int, requiere_lab: bool) -> bool:
        if num_estudiantes > self.capacidad:
            return False
        if requiere_lab and self.tipo != TipoEspacio.LABORATORIO:
            return False
        return True


@dataclass
class Paralelo:
    id: Optional[int]
    carrera_id: int
    periodo_id: int
    nivel: int  # 1 al 9
    codigo: str  # Ej: "A", "B"
    jornada: Jornada
    num_estudiantes: int


@dataclass
class Asignatura:
    id: Optional[int]
    carrera_id: int
    nivel: int
    codigo: str  # Ej: "TI-301"
    nombre: str
    horas_semanales: int
    requiere_laboratorio: bool = False
    modalidad: ModalidadAsignatura = ModalidadAsignatura.PRESENCIAL
    duracion_bloque: int = 2


@dataclass
class FranjaHoraria:
    id: Optional[int]
    periodo_id: int
    jornada: Jornada
    dia_semana: int  # 1=Lunes ... 5=Viernes
    hora_inicio: str  # "08:00"
    hora_fin: str  # "10:00"
    duracion_horas: int = 2


@dataclass
class AsignacionAcademica:
    """Define qué docente dicta qué asignatura en qué paralelo."""
    id: Optional[int]
    periodo_id: int
    paralelo: Paralelo
    asignatura: Asignatura
    docente: Docente


@dataclass
class BloqueHorario:
    """Unidad final generada en la matriz semanal."""
    id: Optional[int]
    periodo_id: int
    asignacion: AsignacionAcademica
    franja: FranjaHoraria
    espacio: Optional[EspacioFisico]
    fijado_manualmente: bool = False
