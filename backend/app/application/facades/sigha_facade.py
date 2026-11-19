from typing import List, Optional
from app.application.validators.cadena import ContextoValidacion, construir_cadena_validacion
from app.domain.entities.modelos import (
    AsignacionAcademica,
    BloqueHorario,
    EspacioFisico,
    FranjaHoraria,
    PeriodoAcademico,
)
from app.domain.interfaces.contratos import (
    IGeneradorHorariosStrategy,
    IObserverHorario,
    IRepositorioHorarios,
)


class SighaSchedulingFacade:
    def __init__(
        self,
        repositorio: IRepositorioHorarios,
        generador: IGeneradorHorariosStrategy,
        observadores: Optional[List[IObserverHorario]] = None,
    ):
        self._repo = repositorio
        self._generador = generador
        self._observadores = observadores or []
        self._cadena_validacion = construir_cadena_validacion()

    def _notificar(self, evento: str, detalle: str) -> None:
        for obs in self._observadores:
            obs.notificar(evento, detalle)

    def asignar_bloque_manual(
        self,
        periodo: PeriodoAcademico,
        asignacion: AsignacionAcademica,
        franja: FranjaHoraria,
        espacio: Optional[EspacioFisico],
        fijado: bool = True,
        excluir_bloque_id: Optional[int] = None,
    ) -> BloqueHorario:
        existentes = [
            b for b in self._repo.listar_bloques_periodo(periodo.id)
            if excluir_bloque_id is None or b.id != excluir_bloque_id
        ]
        indisponibilidades = self._repo.listar_indisponibilidades(periodo.id)
        nuevo = BloqueHorario(
            id=None,
            periodo_id=periodo.id,
            asignacion=asignacion,
            franja=franja,
            espacio=espacio,
            fijado_manualmente=fijado,
        )
        ctx = ContextoValidacion(periodo, nuevo, existentes, indisponibilidades)
        self._cadena_validacion.validar(ctx)

        guardado = self._repo.guardar_bloque(nuevo)
        self._notificar(
            "BLOQUE_MANUAL_ASIGNADO",
            f"{asignacion.asignatura.nombre} ({asignacion.paralelo.nivel}-{asignacion.paralelo.codigo}) -> Día {franja.dia_semana} {franja.hora_inicio}",
        )
        return guardado

    def generar_horarios_automaticos(
        self,
        periodo: PeriodoAcademico,
        todas_asignaciones: List[AsignacionAcademica],
        franjas: List[FranjaHoraria],
        espacios: List[EspacioFisico],
        nivel_objetivo: Optional[int] = None,
    ) -> List[BloqueHorario]:
        if not periodo.permite_edicion():
            raise ValueError(
                f"Operación bloqueada: El periodo '{periodo.codigo}' está {periodo.estado.value}."
            )

        self._repo.eliminar_bloques_no_fijos(periodo.id, nivel=nivel_objetivo)
        bloques_fijos = self._repo.listar_bloques_periodo(periodo.id)
        indisponibilidades = self._repo.listar_indisponibilidades(periodo.id)

        asignaciones_objetivo = [
            a for a in todas_asignaciones
            if nivel_objetivo is None or a.paralelo.nivel == nivel_objetivo
        ]
        if not asignaciones_objetivo:
            raise ValueError("No existen asignaciones académicas configuradas para el alcance seleccionado.")

        generados = self._generador.generar(
            periodo=periodo,
            asignaciones=asignaciones_objetivo,
            franjas=franjas,
            espacios=espacios,
            bloques_fijos=bloques_fijos,
            indisponibilidades=indisponibilidades,
        )

        resultado: List[BloqueHorario] = []
        for b in generados:
            resultado.append(self._repo.guardar_bloque(b))

        alcance = f"Nivel {nivel_objetivo}" if nivel_objetivo else "Toda la Carrera"
        self._notificar(
            "GENERACION_AUTOMATICA_COMPLETADA",
            f"Periodo {periodo.codigo} ({alcance}): {len(resultado)} bloques generados sin cruces.",
        )
        return resultado