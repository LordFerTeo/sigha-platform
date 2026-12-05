import pytest
from app.application.validators.cadena import ContextoValidacion, construir_cadena_validacion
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


def _crear_escenario_base():
    periodo = PeriodoAcademico(1, "2026-2", EstadoPeriodo.ACTIVO)
    doc = Docente(1, "1310000037", "Ing. Carlos", "c@uleam.edu.ec", RolUsuario.DOCENTE, max_horas_docencia=4)
    par = Paralelo(1, 1, 1, 1, "A", Jornada.MATUTINA, num_estudiantes=32)
    mat_lab = Asignatura(1, 1, 1, "TI-101", "Programación", horas_semanales=4, requiere_laboratorio=True)
    asig = AsignacionAcademica(1, 1, par, mat_lab, doc)
    f_mat_1 = FranjaHoraria(1, 1, Jornada.MATUTINA, 1, "07:00", "09:00")
    f_mat_2 = FranjaHoraria(2, 1, Jornada.MATUTINA, 2, "07:00", "09:00")
    f_vesp = FranjaHoraria(3, 1, Jornada.VESPERTINA, 1, "15:00", "17:00")
    lab_ok = EspacioFisico(1, "Lab-201", TipoEspacio.LABORATORIO, capacidad=35)
    aula_teoria = EspacioFisico(2, "Aula-101", TipoEspacio.AULA, capacidad=40)
    lab_pequeno = EspacioFisico(3, "Lab-Mini", TipoEspacio.LABORATORIO, capacidad=20)
    return periodo, doc, par, mat_lab, asig, f_mat_1, f_mat_2, f_vesp, lab_ok, aula_teoria, lab_pequeno


def test_cadena_valida_todos_los_eslabones():
    cadena = construir_cadena_validacion()
    periodo, doc, par, mat_lab, asig, f1, f2, f_vesp, lab_ok, aula_teoria, lab_peq = _crear_escenario_base()

    p_cerrado = PeriodoAcademico(2, "2026-1", EstadoPeriodo.CERRADO)
    with pytest.raises(ValueError, match="CERRADO"):
        cadena.validar(ContextoValidacion(p_cerrado, BloqueHorario.fijo(2, asig, f1, lab_ok), [], set()))

    with pytest.raises(ValueError, match="NO DISPONIBLE"):
        cadena.validar(ContextoValidacion(periodo, BloqueHorario.fijo(1, asig, f1, lab_ok), [], {(doc.id, f1.id)}))

    with pytest.raises(ValueError, match="jornada"):
        cadena.validar(ContextoValidacion(periodo, BloqueHorario.fijo(1, asig, f_vesp, lab_ok), [], set()))

    with pytest.raises(ValueError, match="LABORATORIO"):
        cadena.validar(ContextoValidacion(periodo, BloqueHorario.fijo(1, asig, f1, aula_teoria), [], set()))
    with pytest.raises(ValueError, match="Aforo insuficiente"):
        cadena.validar(ContextoValidacion(periodo, BloqueHorario.fijo(1, asig, f1, lab_peq), [], set()))

    existente = BloqueHorario.fijo(1, asig, f1, lab_ok)
    with pytest.raises(ValueError, match="Cruce"):
        cadena.validar(ContextoValidacion(periodo, BloqueHorario.fijo(1, asig, f1, lab_ok), [existente], set()))

    cadena.validar(ContextoValidacion(periodo, BloqueHorario.fijo(1, asig, f2, lab_ok), [existente], set()))
