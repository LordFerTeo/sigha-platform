from typing import List, Optional
from app.application.validators.cadena import SolicitudBloque, construir_cadena_validacion
from app.domain.entities.modelos import (
    AsignacionAcademica,
    BloqueHorario,
    EspacioFisico,
    FranjaHoraria,
    PeriodoAcademico,
)
from app.domain.interfaces.contratos import (
    IGeneradorHorariosStrategy,
    INotificadorObserver,
    IRepositorioHorarios,
)


class SighaSchedulingFacade:
    """
    Fachada central del sistema SIGHA.
    Coordina validaciones, generación automática (total o por nivel),
    asignación manual y notificaciones a observadores.
    """

    def __init__(
        self,
        repositorio: IRepositorioHorarios,
        estrategia_generacion: IGeneradorHorariosStrategy,
        observadores: Optional[List[INotificadorObserver]] = None,
    ):
        self._repo = repositorio
        self._generador = estrategia_generacion
        self._observadores = observadores or []
        self._validador = construir_cadena_validacion()

    def _emitir_evento(self, evento: str, detalle: str) -> None:
        for obs in self._observadores:
            obs.notificar(evento, detalle)

    def asignar_bloque_manual(
        self,
        periodo: PeriodoAcademico,
        asignacion: AsignacionAcademica,
        franja: FranjaHoraria,
        espacio: Optional[EspacioFisico],
        fijado: bool = True,
    ) -> BloqueHorario:
        existentes = self._repo.listar_bloques_periodo(periodo.id)
        solicitud = SolicitudBloque(
            periodo=periodo,
            asignacion=asignacion,
            franja=franja,
            espacio=espacio,
            bloques_existentes=existentes,
        )
        self._validador.validar(solicitud)

        nuevo = BloqueHorario(
            id=None,
            periodo_id=periodo.id,
            asignacion=asignacion,
            franja=franja,
            espacio=espacio,
            fijado_manualmente=fijado,
        )
        guardados = self._repo.guardar_bloques([nuevo])
        self._emitir_evento(
            "ASIGNACION_MANUAL",
            f"{asignacion.asignatura.nombre} asignada a {asignacion.paralelo.nivel}-{asignacion.paralelo.codigo}",
        )
        return guardados[0]

    def generar_horarios_automaticos(
        self,
        periodo: PeriodoAcademico,
        todas_asignaciones: List[AsignacionAcademica],
        franjas: List[FranjaHoraria],
        espacios: List[EspacioFisico],
        nivel_objetivo: Optional[int] = None,
    ) -> List[BloqueHorario]:
        """
        Genera horarios para toda la carrera (nivel_objetivo=None)
        o exclusivamente para un nivel específico respetando niveles ya generados.
        """
        self._repo.eliminar_no_fijados(periodo.id, nivel=nivel_objetivo)
        bloques_ocupados = self._repo.listar_bloques_periodo(periodo.id)

        # Filtrar asignaciones según alcance (todo o por nivel) y descontar bloques ya fijados
        asignaciones_filtradas = [
            a
            for a in todas_asignaciones
            if nivel_objetivo is None or a.paralelo.nivel == nivel_objetivo
        ]

        pendientes: List[AsignacionAcademica] = []
        for asig in asignaciones_filtradas:
            bloques_req = max(1, asig.asignatura.horas_semanales // asig.asignatura.duracion_bloque)
            ya_fijados = sum(1 for b in bloques_ocupados if b.asignacion.id == asig.id)
            if ya_fijados < bloques_req:
                pendientes.append(asig)

        generados = self._generador.generar(
            periodo=periodo,
            asignaciones_pendientes=pendientes,
            bloques_ocupados=bloques_ocupados,
            franjas_disponibles=franjas,
            espacios_disponibles=espacios,
        )

        guardados = self._repo.guardar_bloques(generados)
        alcance = f"Nivel {nivel_objetivo}" if nivel_objetivo else "Carrera Completa"
        self._emitir_evento(
            "GENERACION_AUTOMATICA",
            f"Generados {len(guardados)} bloques sin cruces ({alcance}).",
        )
        return guardados
