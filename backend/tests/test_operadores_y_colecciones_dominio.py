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
    Usuario,
)


def test_ordenamiento_cronologico_franjas_con_sorted():
    f_miercoles = FranjaHoraria(3, 1, Jornada.MATUTINA, 3, "07:00", "09:00")
    f_lunes_tarde = FranjaHoraria(2, 1, Jornada.MATUTINA, 1, "09:00", "11:00")
    f_lunes_manana = FranjaHoraria(1, 1, Jornada.MATUTINA, 1, "07:00", "09:00")

    ordenadas = sorted([f_miercoles, f_lunes_tarde, f_lunes_manana])
    assert [f.id for f in ordenadas] == [1, 2, 3]


def test_igualdad_usuarios_por_cedula_y_desigualdad():
    u1 = Usuario(1, "1310000037", "Ing. Carlos Mendoza", "c1@uleam.edu.ec", RolUsuario.DOCENTE)
    u2 = Usuario(50, "1310000037", "Carlos Mendoza", "c2@uleam.edu.ec", RolUsuario.COORDINADOR)
    u3 = Usuario(2, "1310000045", "Ing. Ana López", "ana@uleam.edu.ec", RolUsuario.DOCENTE)

    assert u1 == u2
    assert u1 != u3
    assert (u1 == "1310000037") is False


def test_representacion_textual_entidades_y_bloque_sin_aula():
    periodo = PeriodoAcademico(1, "2026-2", EstadoPeriodo.ACTIVO)
    assert "2026-2" in str(periodo)
    assert "ACTIVO" in str(periodo)

    doc = Docente(1, "1310000037", "Ing. Carlos Mendoza", "c@uleam.edu.ec", RolUsuario.DOCENTE)
    par = Paralelo(1, 1, 1, 2, "B", Jornada.VESPERTINA, num_estudiantes=25)
    mat = Asignatura(1, 1, 2, "TI-204", "Estructura de Datos", 4, False)
    asig = AsignacionAcademica(1, 1, par, mat, doc)
    franja = FranjaHoraria(1, 1, Jornada.VESPERTINA, 2, "15:00", "17:00")

    bloque_sin_aula = BloqueHorario.automatico(1, asig, franja, espacio=None)
    texto = str(bloque_sin_aula)
    assert "TI-204" in texto
    assert "Sin aula" in texto

    aula = EspacioFisico(1, "Aula-305", TipoEspacio.AULA, capacidad=40)
    bloque_con_aula = BloqueHorario.fijo(1, asig, franja, espacio=aula)
    assert "Aula-305" in str(bloque_con_aula)
