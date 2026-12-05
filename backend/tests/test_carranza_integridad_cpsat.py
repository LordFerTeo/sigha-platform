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
from app.infrastructure.database.orm_models import BloqueHorarioORM


def test_triple_candado_unique_en_esquema_sql():
    nombres_constraints = {
        c.name for c in BloqueHorarioORM.__table__.constraints if getattr(c, "name", None)
    }
    assert "uq_periodo_docente_franja" in nombres_constraints
    assert "uq_periodo_paralelo_franja" in nombres_constraints
    assert "uq_periodo_espacio_franja" in nombres_constraints


def test_cpsat_respeta_candados_manuales_e_indisponibilidad():
    periodo = PeriodoAcademico(1, "2026-2", EstadoPeriodo.ACTIVO)
    doc = Docente(1, "1310000037", "Ing. Carlos", "c@uleam.edu.ec", RolUsuario.DOCENTE, max_horas_docencia=20)
    par = Paralelo(1, 1, 1, 1, "A", Jornada.MATUTINA, num_estudiantes=30)
    mat = Asignatura(1, 1, 1, "TI-101", "POO", horas_semanales=6, requiere_laboratorio=True)
    asig = AsignacionAcademica(1, 1, par, mat, doc)
    lab = EspacioFisico(1, "Lab-201", TipoEspacio.LABORATORIO, capacidad=35)

    f1 = FranjaHoraria(1, 1, Jornada.MATUTINA, 1, "07:00", "09:00")
    f2 = FranjaHoraria(2, 1, Jornada.MATUTINA, 2, "07:00", "09:00")
    f3 = FranjaHoraria(3, 1, Jornada.MATUTINA, 3, "07:00", "09:00")
    f4 = FranjaHoraria(4, 1, Jornada.MATUTINA, 4, "07:00", "09:00")

    # Bloque fijado manualmente en f1 y docente bloqueado en f2
    fijo_f1 = BloqueHorario.fijo(1, asig, f1, lab)
    indisponibilidades = {(doc.id, f2.id)}

    solver = CPSATGeneradorStrategy()
    nuevos = solver.generar(
        periodo=periodo,
        asignaciones=[asig],
        franjas=[f1, f2, f3, f4],
        espacios=[lab],
        bloques_fijos=[fijo_f1],
        indisponibilidades=indisponibilidades,
    )

    # Debe generar los 2 bloques restantes (4h) en f3 y f4 sin tocar f1 ni f2
    assert len(nuevos) == 2
    franjas_generadas = {b.franja.id for b in nuevos}
    assert franjas_generadas == {f3.id, f4.id}
