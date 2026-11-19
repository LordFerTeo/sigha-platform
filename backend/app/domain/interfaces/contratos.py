from abc import ABC, abstractmethod
from typing import Any, List, Optional, Set, Tuple

from app.domain.entities.modelos import (
    AsignacionAcademica,
    BloqueHorario,
    EspacioFisico,
    FranjaHoraria,
    PeriodoAcademico,
)


class ValidadorHorario(ABC):
    """Patrón Chain of Responsibility: clase base para validadores secuenciales."""

    def __init__(self) -> None:
        self._siguiente: Optional["ValidadorHorario"] = None

    def encadenar(self, siguiente: "ValidadorHorario") -> "ValidadorHorario":
        self._siguiente = siguiente
        return siguiente

    @abstractmethod
    def validar(self, ctx: Any) -> None:
        if self._siguiente:
            self._siguiente.validar(ctx)


class IRepositorioHorarios(ABC):
    """Contrato de persistencia (Dependency Inversion Principle - SOLID)."""

    @abstractmethod
    def obtener_periodo(self, periodo_id: int) -> Optional[PeriodoAcademico]:
        pass

    @abstractmethod
    def listar_asignaciones(self, periodo_id: int) -> List[AsignacionAcademica]:
        pass

    @abstractmethod
    def listar_franjas(self, periodo_id: int) -> List[FranjaHoraria]:
        pass

    @abstractmethod
    def listar_espacios(self) -> List[EspacioFisico]:
        pass

    @abstractmethod
    def listar_indisponibilidades(self, periodo_id: int) -> Set[Tuple[int, int]]:
        pass

    @abstractmethod
    def listar_bloques_periodo(self, periodo_id: int) -> List[BloqueHorario]:
        pass

    @abstractmethod
    def guardar_bloque(self, bloque: BloqueHorario) -> BloqueHorario:
        pass

    @abstractmethod
    def eliminar_bloques_no_fijos(self, periodo_id: int, nivel: Optional[int] = None) -> None:
        pass


class IGeneradorHorariosStrategy(ABC):
    """Patrón Strategy: contrato para motores de generación automática."""

    @abstractmethod
    def generar(
        self,
        periodo: PeriodoAcademico,
        asignaciones: List[AsignacionAcademica],
        franjas: List[FranjaHoraria],
        espacios: List[EspacioFisico],
        bloques_fijos: List[BloqueHorario],
        indisponibilidades: Optional[Set[Tuple[int, int]]] = None,
    ) -> List[BloqueHorario]:
        pass


class IObserverHorario(ABC):
    """Patrón Observer: contrato para suscriptores de eventos del sistema."""

    @abstractmethod
    def notificar(self, evento: str, detalle: str) -> None:
        pass


INotificadorObserver = IObserverHorario