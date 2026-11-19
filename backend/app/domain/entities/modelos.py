from typing import Optional
from app.domain.entities.enums import (
    EstadoPeriodo,
    Jornada,
    ModalidadAsignatura,
    RolUsuario,
    TipoEspacio,
)


class PeriodoAcademico:
    def __init__(self, id: int, codigo: str, estado: EstadoPeriodo):
        self.id = id
        self.codigo = codigo
        self.estado = estado

    def permite_edicion(self) -> bool:
        return self.estado in (EstadoPeriodo.ACTIVO, EstadoPeriodo.PLANIFICACION)


class Usuario:
    def __init__(
        self,
        id: int,
        cedula: str,
        nombres: str,
        correo: str,
        rol: RolUsuario,
    ):
        self.id = id
        self.cedula = cedula
        self.nombres = nombres
        self.correo = correo
        self.rol = rol


class Docente(Usuario):
    """Herencia y Encapsulamiento (POO): protege el tope real de horas de docencia en aula."""

    def __init__(
        self,
        id: int,
        cedula: str,
        nombres: str,
        correo: str,
        rol: RolUsuario,
        titulo: str = "Ing.",
        horas_contrato: int = 40,
        max_horas_docencia: int = 20,
    ):
        super().__init__(id, cedula, nombres, correo, rol)
        self.titulo = titulo
        self.horas_contrato = horas_contrato
        self._max_horas_docencia = 20
        self.max_horas_docencia = max_horas_docencia

    @property
    def max_horas_docencia(self) -> int:
        return self._max_horas_docencia

    @max_horas_docencia.setter
    def max_horas_docencia(self, valor: int) -> None:
        if valor <= 0 or valor > self.horas_contrato:
            raise ValueError(
                f"El tope de docencia ({valor}h) debe ser mayor a 0 y no superar el contrato ({self.horas_contrato}h)."
            )
        self._max_horas_docencia = valor


class EspacioFisico:
    def __init__(
        self,
        id: int,
        codigo: str,
        tipo: TipoEspacio,
        capacidad: int,
        tiene_proyector: bool = True,
    ):
        self.id = id
        self.codigo = codigo
        self.tipo = tipo
        self.capacidad = capacidad
        self.tiene_proyector = tiene_proyector


class Paralelo:
    def __init__(
        self,
        id: int,
        carrera_id: int,
        periodo_id: int,
        nivel: int,
        codigo: str,
        jornada: Jornada,
        num_estudiantes: int,
    ):
        self.id = id
        self.carrera_id = carrera_id
        self.periodo_id = periodo_id
        self.nivel = nivel
        self.codigo = codigo
        self.jornada = jornada
        self.num_estudiantes = num_estudiantes


class Asignatura:
    def __init__(
        self,
        id: int,
        carrera_id: int,
        nivel: int,
        codigo: str,
        nombre: str,
        horas_semanales: int,
        requiere_laboratorio: bool = False,
        modalidad: ModalidadAsignatura = ModalidadAsignatura.PRESENCIAL,
        duracion_bloque: int = 2,
    ):
        self.id = id
        self.carrera_id = carrera_id
        self.nivel = nivel
        self.codigo = codigo
        self.nombre = nombre
        self.horas_semanales = horas_semanales
        self.requiere_laboratorio = requiere_laboratorio
        self.modalidad = modalidad
        self.duracion_bloque = duracion_bloque


class FranjaHoraria:
    def __init__(
        self,
        id: int,
        periodo_id: int,
        jornada: Jornada,
        dia_semana: int,
        hora_inicio: str,
        hora_fin: str,
        duracion_horas: int = 2,
    ):
        self.id = id
        self.periodo_id = periodo_id
        self.jornada = jornada
        self.dia_semana = dia_semana
        self.hora_inicio = hora_inicio
        self.hora_fin = hora_fin
        self.duracion_horas = duracion_horas


class AsignacionAcademica:
    def __init__(
        self,
        id: int,
        periodo_id: int,
        paralelo: Paralelo,
        asignatura: Asignatura,
        docente: Docente,
    ):
        self.id = id
        self.periodo_id = periodo_id
        self.paralelo = paralelo
        self.asignatura = asignatura
        self.docente = docente


class BloqueHorario:
    def __init__(
        self,
        id: Optional[int],
        periodo_id: int,
        asignacion: AsignacionAcademica,
        franja: FranjaHoraria,
        espacio: Optional[EspacioFisico],
        fijado_manualmente: bool = False,
    ):
        self.id = id
        self.periodo_id = periodo_id
        self.asignacion = asignacion
        self.franja = franja
        self.espacio = espacio
        self.fijado_manualmente = fijado_manualmente