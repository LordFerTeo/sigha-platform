from abc import ABC, abstractmethod
from dataclasses import dataclass
from typing import List, Optional
from app.domain.entities.enums import ModalidadAsignatura
from app.domain.entities.modelos import (
    AsignacionAcademica,
    BloqueHorario,
    EspacioFisico,
    FranjaHoraria,
    PeriodoAcademico,
)


@dataclass
class SolicitudBloque:
    periodo: PeriodoAcademico
    asignacion: AsignacionAcademica
    franja: FranjaHoraria
    espacio: Optional[EspacioFisico]
    bloques_existentes: List[BloqueHorario]


class ValidadorHorario(ABC):
    def __init__(self):
        self._siguiente: Optional["ValidadorHorario"] = None

    def encadenar(self, siguiente: "ValidadorHorario") -> "ValidadorHorario":
        self._siguiente = siguiente
        return siguiente

    @abstractmethod
    def validar(self, solicitud: SolicitudBloque) -> None:
        if self._siguiente:
            self._siguiente.validar(solicitud)


class ValidadorPeriodoActivo(ValidadorHorario):
    def validar(self, solicitud: SolicitudBloque) -> None:
        if not solicitud.periodo.permite_edicion():
            raise ValueError(
                f"El periodo {solicitud.periodo.codigo} está {solicitud.periodo.estado.value} y no permite cambios."
            )
        super().validar(solicitud)


class ValidadorJornadaParalelo(ValidadorHorario):
    def validar(self, solicitud: SolicitudBloque) -> None:
        if solicitud.franja.jornada != solicitud.asignacion.paralelo.jornada:
            raise ValueError(
                f"El paralelo {solicitud.asignacion.paralelo.codigo} es de jornada "
                f"{solicitud.asignacion.paralelo.jornada.value}, no puede asignarse en {solicitud.franja.jornada.value}."
            )
        super().validar(solicitud)


class ValidadorEspacioYAforo(ValidadorHorario):
    def validar(self, solicitud: SolicitudBloque) -> None:
        asig = solicitud.asignacion.asignatura
        par = solicitud.asignacion.paralelo

        if asig.modalidad == ModalidadAsignatura.VIRTUAL:
            super().validar(solicitud)
            return

        if solicitud.espacio is None:
            raise ValueError(f"La asignatura {asig.nombre} es presencial y requiere un aula o laboratorio.")

        if not solicitud.espacio.soporta_grupo(par.num_estudiantes, asig.requiere_laboratorio):
            raise ValueError(
                f"El espacio {solicitud.espacio.codigo} ({solicitud.espacio.tipo.value}, cap. {solicitud.espacio.capacidad}) "
                f"no cumple los requisitos de {asig.nombre} ({par.num_estudiantes} est., lab={asig.requiere_laboratorio})."
            )
        super().validar(solicitud)


class ValidadorCargaDocente(ValidadorHorario):
    def validar(self, solicitud: SolicitudBloque) -> None:
        docente = solicitud.asignacion.docente
        horas_actuales = sum(
            b.franja.duracion_horas
            for b in solicitud.bloques_existentes
            if b.asignacion.docente.id == docente.id
        )
        if (horas_actuales + solicitud.franja.duracion_horas) > docente.max_horas_docencia:
            raise ValueError(
                f"El docente {docente.nombres} excedería su tope de {docente.max_horas_docencia}h semanales."
            )
        super().validar(solicitud)


class ValidadorCruces(ValidadorHorario):
    def validar(self, solicitud: SolicitudBloque) -> None:
        for b in solicitud.bloques_existentes:
            if b.franja.id != solicitud.franja.id:
                continue

            if b.asignacion.docente.id == solicitud.asignacion.docente.id:
                raise ValueError(
                    f"Cruce de docente: {solicitud.asignacion.docente.nombres} ya dicta clase en esa franja."
                )

            if b.asignacion.paralelo.id == solicitud.asignacion.paralelo.id:
                raise ValueError(
                    f"Cruce de paralelo: Nivel {solicitud.asignacion.paralelo.nivel} "
                    f"Paralelo {solicitud.asignacion.paralelo.codigo} ya tiene clase en esa franja."
                )

            if (
                solicitud.espacio is not None
                and b.espacio is not None
                and b.espacio.id == solicitud.espacio.id
            ):
                raise ValueError(
                    f"Cruce de espacio: {solicitud.espacio.codigo} ya está ocupado en esa franja."
                )
        super().validar(solicitud)


def construir_cadena_validacion() -> ValidadorHorario:
    v1 = ValidadorPeriodoActivo()
    v2 = ValidadorJornadaParalelo()
    v3 = ValidadorEspacioYAforo()
    v4 = ValidadorCargaDocente()
    v5 = ValidadorCruces()
    v1.encadenar(v2).encadenar(v3).encadenar(v4).encadenar(v5)
    return v1
