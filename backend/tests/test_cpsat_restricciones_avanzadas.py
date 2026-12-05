from app.application.strategies.cpsat_generador import CPSATGeneradorStrategy
from app.domain.entities.enums import EstadoPeriodo, Jornada, RolUsuario, TipoEspacio
from app.domain.entities.modelos import (
    AsignacionAcademica,
    Asignatura,
    Docente,
    EspacioFisico,
    FranjaHoraria,
    Paralelo,
    PeriodoAcademico,
)


def test_cpsat_evita_cruce_docente_entre_dos_paralelos():
    periodo = PeriodoAcademico(1, "2026-2", EstadoPeriodo.ACTIVO)
    docente = Docente(1, "1310000037", "Ing. Carlos Mendoza", "cmendoza@uleam.edu.ec", RolUsuario.DOCENTE)

    par_a = Paralelo(1, 1, 1, 1, "A", Jornada.MATUTINA, num_estudiantes=28)
    par_b = Paralelo(2, 1, 1, 1, "B", Jornada.MATUTINA, num_estudiantes=30)
    materia = Asignatura(1, 1, 1, "TI-101", "Programación", horas_semanales=2, requiere_laboratorio=False)

    asig_a = AsignacionAcademica(1, 1, par_a, materia, docente)
    asig_b = AsignacionAcademica(2, 1, par_b, materia, docente)

    aulas = [
        EspacioFisico(1, "Aula-101", TipoEspacio.AULA, capacidad=40),
        EspacioFisico(2, "Aula-102", TipoEspacio.AULA, capacidad=40),
    ]
    franjas = [
        FranjaHoraria(1, 1, Jornada.MATUTINA, 1, "07:00", "09:00"),
        FranjaHoraria(2, 1, Jornada.MATUTINA, 1, "09:00", "11:00"),
    ]

    solver = CPSATGeneradorStrategy()
    bloques = solver.generar(periodo, [asig_a, asig_b], franjas, aulas, [])

    assert len(bloques) == 2
    assert bloques[0].franja.id != bloques[1].franja.id


def test_cpsat_evita_doble_ocupacion_de_laboratorio():
    periodo = PeriodoAcademico(1, "2026-2", EstadoPeriodo.ACTIVO)
    doc_1 = Docente(1, "1310000037", "Ing. Docente Uno", "d1@uleam.edu.ec", RolUsuario.DOCENTE)
    doc_2 = Docente(2, "1310000045", "Ing. Docente Dos", "d2@uleam.edu.ec", RolUsuario.DOCENTE)

    par_a = Paralelo(1, 1, 1, 1, "A", Jornada.MATUTINA, num_estudiantes=25)
    par_b = Paralelo(2, 1, 1, 2, "A", Jornada.MATUTINA, num_estudiantes=25)
    mat_lab = Asignatura(1, 1, 1, "TI-201", "Redes", horas_semanales=2, requiere_laboratorio=True)

    asig_1 = AsignacionAcademica(1, 1, par_a, mat_lab, doc_1)
    asig_2 = AsignacionAcademica(2, 1, par_b, mat_lab, doc_2)

    unico_lab = [EspacioFisico(1, "Lab-Redes", TipoEspacio.LABORATORIO, capacidad=35)]
    franjas = [
        FranjaHoraria(1, 1, Jornada.MATUTINA, 1, "07:00", "09:00"),
        FranjaHoraria(2, 1, Jornada.MATUTINA, 2, "07:00", "09:00"),
    ]

    solver = CPSATGeneradorStrategy()
    bloques = solver.generar(periodo, [asig_1, asig_2], franjas, unico_lab, [])

    assert len(bloques) == 2
    assert bloques[0].espacio.id == unico_lab[0].id
    assert bloques[1].espacio.id == unico_lab[0].id
    assert bloques[0].franja.id != bloques[1].franja.id


def test_cpsat_respeta_jornada_vespertina_del_paralelo():
    periodo = PeriodoAcademico(1, "2026-2", EstadoPeriodo.ACTIVO)
    docente = Docente(1, "1310000037", "Ing. Carlos", "c@uleam.edu.ec", RolUsuario.DOCENTE)
    par_vesp = Paralelo(1, 1, 1, 3, "A", Jornada.VESPERTINA, num_estudiantes=25)
    materia = Asignatura(1, 1, 3, "TI-301", "Base de Datos", horas_semanales=2, requiere_laboratorio=False)
    asig = AsignacionAcademica(1, 1, par_vesp, materia, docente)

    aula = [EspacioFisico(1, "Aula-201", TipoEspacio.AULA, capacidad=35)]
    franjas = [
        FranjaHoraria(1, 1, Jornada.MATUTINA, 1, "07:00", "09:00"),
        FranjaHoraria(2, 1, Jornada.VESPERTINA, 1, "15:00", "17:00"),
    ]

    solver = CPSATGeneradorStrategy()
    bloques = solver.generar(periodo, [asig], franjas, aula, [])

    assert len(bloques) == 1
    assert bloques[0].franja.jornada == Jornada.VESPERTINA
    assert bloques[0].franja.id == 2
