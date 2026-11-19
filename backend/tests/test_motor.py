from app.application.facades.sigha_facade import SighaSchedulingFacade
from app.application.observers.notificadores import BitacoraConsolaObserver
from app.application.strategies.cpsat_generador import CPSATGeneradorStrategy
from app.domain.entities.enums import EstadoPeriodo, Jornada, TipoEspacio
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
from app.domain.interfaces.contratos import IRepositorioHorarios


class RepoMemoria(IRepositorioHorarios):
    def __init__(self, periodo: PeriodoAcademico):
        self.periodo = periodo
        self.bloques = []

    def obtener_periodo(self, periodo_id: int):
        return self.periodo

    def listar_bloques_periodo(self, periodo_id: int):
        return list(self.bloques)

    def guardar_bloques(self, bloques):
        for i, b in enumerate(bloques, start=len(self.bloques) + 1):
            b.id = i
            self.bloques.append(b)
        return bloques

    def eliminar_no_fijados(self, periodo_id: int, nivel=None):
        self.bloques = [
            b
            for b in self.bloques
            if b.fijado_manualmente or (nivel is not None and b.asignacion.paralelo.nivel != nivel)
        ]


def test_generacion_sin_cruces():
    periodo = PeriodoAcademico(id=1, codigo="2026-2", estado=EstadoPeriodo.ACTIVO)
    repo = RepoMemoria(periodo)
    facade = SighaSchedulingFacade(repo, CPSATGeneradorStrategy(), [BitacoraConsolaObserver()])

    doc1 = Docente(1, "1301", "Ing. Carlos Mendoza", "c@uleam.edu.ec", "Mgtr.", max_horas_docencia=20)
    par_1a = Paralelo(1, carrera_id=1, periodo_id=1, nivel=1, codigo="A", jornada=Jornada.MATUTINA, num_estudiantes=30)
    par_1b = Paralelo(2, carrera_id=1, periodo_id=1, nivel=1, codigo="B", jornada=Jornada.MATUTINA, num_estudiantes=28)

    mat_poo = Asignatura(1, 1, 1, "TI-101", "POO", horas_semanales=4, requiere_laboratorio=True)
    asig1 = AsignacionAcademica(1, 1, par_1a, mat_poo, doc1)
    asig2 = AsignacionAcademica(2, 1, par_1b, mat_poo, doc1)

    espacios = [EspacioFisico(1, "Lab-204", TipoEspacio.LABORATORIO, capacidad=35)]
    franjas = [
        FranjaHoraria(1, 1, Jornada.MATUTINA, 1, "08:00", "10:00"),
        FranjaHoraria(2, 1, Jornada.MATUTINA, 2, "08:00", "10:00"),
        FranjaHoraria(3, 1, Jornada.MATUTINA, 3, "08:00", "10:00"),
        FranjaHoraria(4, 1, Jornada.MATUTINA, 4, "08:00", "10:00"),
    ]

    generados = facade.generar_horarios_automaticos(periodo, [asig1, asig2], franjas, espacios, nivel_objetivo=1)
    assert len(generados) == 4
    franjas_usadas = {b.franja.id for b in generados}
    assert len(franjas_usadas) == 4  # Mismo docente y mismo laboratorio: 4 franjas distintas, 0 cruces
