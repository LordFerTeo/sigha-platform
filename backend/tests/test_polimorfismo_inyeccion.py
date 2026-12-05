from typing import List, Optional, Set, Tuple
from app.application.facades.sigha_facade import SighaSchedulingFacade
from app.application.strategies.cpsat_generador import CPSATGeneradorStrategy
from app.domain.entities.enums import EstadoPeriodo, Jornada, RolUsuario, TipoEspacio
from app.domain.entities.modelos import (
    AsignacionAcademica,
    Asignatura,
    BloqueHorario,
    Docente,
    EspacioFisico,
    FranjaHoraria,
    Paralelo,
    PeriodoAcademico,
)
from app.domain.interfaces.contratos import IObserverHorario, IRepositorioHorarios


class RepositorioEnMemoriaPrueba(IRepositorioHorarios):
    """Implementación polimórfica en memoria para verificar Inyección de Dependencias."""

    def __init__(self, periodo: PeriodoAcademico):
        self.periodo = periodo
        self.bloques: List[BloqueHorario] = []
        self._seq = 1

    def obtener_periodo(self, periodo_id: int) -> Optional[PeriodoAcademico]:
        return self.periodo if self.periodo.id == periodo_id else None

    def listar_bloques_periodo(self, periodo_id: int) -> List[BloqueHorario]:
        return [b for b in self.bloques if b.periodo_id == periodo_id]

    def guardar_bloque(self, bloque: BloqueHorario) -> BloqueHorario:
        if bloque.id is None:
            bloque.id = self._seq
            self._seq += 1
        self.bloques.append(bloque)
        return bloque

    def eliminar_bloques_no_fijos(self, periodo_id: int, nivel: Optional[int] = None) -> None:
        self.bloques = [
            b
            for b in self.bloques
            if b.periodo_id != periodo_id
            or b.fijado_manualmente
            or (nivel is not None and b.asignacion.paralelo.nivel != nivel)
        ]

    def listar_asignaciones(self,*a,**k): return []
    def listar_espacios(self,*a,**k): return []
    def listar_franjas(self,*a,**k): return []

    def listar_asignaciones(self,*a,**k): return []
    def listar_espacios(self,*a,**k): return []
    def listar_franjas(self,*a,**k): return []

    def listar_indisponibilidades(self, periodo_id: int) -> Set[Tuple[int, int]]:
        return set()


class ObserverAuditoriaPrueba(IObserverHorario):
    def __init__(self):
        self.eventos: List[Tuple[str, str]] = []

    def notificar(self, evento: str, detalle: str) -> None:
        self.eventos.append((evento, detalle))


def test_polimorfismo_e_inyeccion_dependencias_en_facade():
    periodo = PeriodoAcademico(1, "2026-2", EstadoPeriodo.ACTIVO)
    repo_ram = RepositorioEnMemoriaPrueba(periodo)
    estrategia = CPSATGeneradorStrategy()
    observer = ObserverAuditoriaPrueba()

    facade = SighaSchedulingFacade(repo_ram, estrategia, [observer])

    doc = Docente(1, "1310000037", "Ing. Carlos", "c@uleam.edu.ec", RolUsuario.DOCENTE)
    par = Paralelo(1, 1, 1, 1, "A", Jornada.MATUTINA, num_estudiantes=30)
    mat = Asignatura(1, 1, 1, "TI-101", "POO", horas_semanales=4, requiere_laboratorio=True)
    asig = AsignacionAcademica(1, 1, par, mat, doc)
    lab = EspacioFisico(1, "Lab-201", TipoEspacio.LABORATORIO, capacidad=35)
    franjas = [
        FranjaHoraria(1, 1, Jornada.MATUTINA, 1, "07:00", "09:00"),
        FranjaHoraria(2, 1, Jornada.MATUTINA, 2, "07:00", "09:00"),
        FranjaHoraria(3, 1, Jornada.MATUTINA, 3, "07:00", "09:00"),
    ]

    generados = facade.generar_horarios_automaticos(periodo, [asig], franjas, [lab])
    assert len(generados) == 2
    assert len(repo_ram.listar_bloques_periodo(1)) == 2
    assert len(observer.eventos) == 1
    assert observer.eventos[0][0] == "GENERACION_AUTOMATICA_COMPLETADA"
