from abc import ABC, abstractmethod
from typing import List, Optional
from app.domain.entities.modelos import (
    AsignacionAcademica,
    BloqueHorario,
    EspacioFisico,
    FranjaHoraria,
    PeriodoAcademico,
)


class IRepositorioHorarios(ABC):
    @abstractmethod
    def obtener_periodo(self, periodo_id: int) -> Optional[PeriodoAcademico]:
        pass

    @abstractmethod
    def listar_bloques_periodo(self, periodo_id: int) -> List[BloqueHorario]:
        pass

    @abstractmethod
    def guardar_bloques(self, bloques: List[BloqueHorario]) -> List[BloqueHorario]:
        pass

    @abstractmethod
    def eliminar_no_fijados(self, periodo_id: int, nivel: Optional[int] = None) -> None:
        pass


class IGeneradorHorariosStrategy(ABC):
    """Contrato para el motor de generación automática (Patrón Strategy)."""

    @abstractmethod
    def generar(
        self,
        periodo: PeriodoAcademico,
        asignaciones_pendientes: List[AsignacionAcademica],
        bloques_ocupados: List[BloqueHorario],
        franjas_disponibles: List[FranjaHoraria],
        espacios_disponibles: List[EspacioFisico],
    ) -> List[BloqueHorario]:
        pass


class INotificadorObserver(ABC):
    """Contrato para observadores de cambios (Patrón Observer)."""

    @abstractmethod
    def notificar(self, evento: str, detalle: str) -> None:
        pass
