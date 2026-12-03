from typing import Dict, Type
from sqlalchemy.orm import Session

from app.application.facades.sigha_facade import SighaSchedulingFacade
from app.application.observers.notificadores import BitacoraConsolaObserver
from app.application.strategies.cpsat_generador import CPSATGeneradorStrategy
from app.domain.interfaces.contratos import IGeneradorHorariosStrategy
from app.infrastructure.database.repositorio_sql import RepositorioHorariosSQL


class ConfiguracionSistema:
    """
    Patrón Creacional SINGLETON:
    Garantiza una única instancia global de configuración académica de SIGHA.
    """

    _instancia = None

    def __new__(cls):
        if cls._instancia is None:
            cls._instancia = super().__new__(cls)
            cls._instancia.version = "3.1.0"
            cls._instancia.duracion_bloque_horas = 2
            cls._instancia.max_horas_docente_contrato = 40
            cls._instancia.estrategia_por_defecto = "cpsat"
        return cls._instancia

    @classmethod
    def obtener(cls) -> "ConfiguracionSistema":
        return cls()


class SighaSchedulingFactory:
    """
    Patrón Creacional FACTORY METHOD:
    Centraliza la creación de estrategias de generación y ensambla
    SighaSchedulingFacade con Inyección de Dependencias.
    """

    _estrategias: Dict[str, Type[IGeneradorHorariosStrategy]] = {
        "cpsat": CPSATGeneradorStrategy,
    }

    @classmethod
    def registrar_estrategia(cls, nombre: str, clase: Type[IGeneradorHorariosStrategy]) -> None:
        cls._estrategias[nombre.strip().lower()] = clase

    @classmethod
    def crear_generador(cls, tipo: str | None = None) -> IGeneradorHorariosStrategy:
        cfg = ConfiguracionSistema.obtener()
        clave = (tipo or cfg.estrategia_por_defecto).strip().lower()
        if clave not in cls._estrategias:
            raise ValueError(f"Estrategia de generación no registrada: '{clave}'.")
        return cls._estrategias[clave]()

    @classmethod
    def crear_facade(cls, db: Session, estrategia: str | None = None) -> SighaSchedulingFacade:
        repo = RepositorioHorariosSQL(db)
        generador = cls.crear_generador(estrategia)
        observadores = [BitacoraConsolaObserver()]
        return SighaSchedulingFacade(repo, generador, observadores)
