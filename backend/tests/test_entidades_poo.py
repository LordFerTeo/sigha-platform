import pytest
from app.domain.entities.enums import Jornada, RolUsuario, TipoEspacio
from app.domain.entities.modelos import (
    AsignacionAcademica,
    Asignatura,
    BloqueHorario,
    Docente,
    EspacioFisico,
    FranjaHoraria,
    Paralelo,
    Usuario,
)


def test_encapsulamiento_y_validacion_setter_docente():
    doc = Docente(
        id=1,
        cedula="1310000037",
        nombres="Ing. Carlos Mendoza",
        correo="cmendoza@uleam.edu.ec",
        rol=RolUsuario.DOCENTE,
        horas_contrato=40,
        max_horas_docencia=20,
    )
    assert doc.max_horas_docencia == 20

    doc.max_horas_docencia = 16
    assert doc.max_horas_docencia == 16

    with pytest.raises(ValueError):
        doc.max_horas_docencia = 0

    with pytest.raises(ValueError):
        doc.max_horas_docencia = 45


def test_constructor_alternativo_docente_desde_dict():
    doc = Docente.desde_dict({
        "id": 12,
        "cedula": "1310000045",
        "nombres": "Ing. Patricia Zambrano",
        "correo": "pzambrano@uleam.edu.ec",
        "titulo": "Mgtr.",
        "horas_contrato": 40,
        "max_horas_docencia": 18,
    })
    assert isinstance(doc, Usuario)
    assert isinstance(doc, Docente)
    assert doc.titulo == "Mgtr."
    assert doc.max_horas_docencia == 18


def test_sobrecarga_singledispatch_espacio_fisico():
    lab = EspacioFisico(1, "Lab-202", TipoEspacio.LABORATORIO, capacidad=35)
    assert lab.capacidad == 35

    with pytest.raises(ValueError):
        lab.capacidad = 2

    paralelo_ok = Paralelo(1, 1, 1, 1, "A", Jornada.MATUTINA, num_estudiantes=32)
    paralelo_excede = Paralelo(2, 1, 1, 1, "B", Jornada.MATUTINA, num_estudiantes=38)

    assert lab.soporta(35) is True
    assert lab.soporta(36) is False
    assert lab.soporta(paralelo_ok) is True
    assert lab.soporta(paralelo_excede) is False

    with pytest.raises(TypeError):
        lab.soporta("cadena_invalida")


def test_sobrecarga_operadores_y_constructores_bloque():
    u1 = Usuario(1, "1310000037", "Carlos", "c@uleam.edu.ec", RolUsuario.DOCENTE)
    u2 = Usuario(99, "1310000037", "Carlos M.", "c2@uleam.edu.ec", RolUsuario.DOCENTE)
    assert u1 == u2
    assert "Carlos" in str(u1)

    f1 = FranjaHoraria(1, 1, Jornada.MATUTINA, 1, "07:00", "09:00")
    f2 = FranjaHoraria(2, 1, Jornada.MATUTINA, 1, "09:00", "11:00")
    f3 = FranjaHoraria(3, 1, Jornada.MATUTINA, 2, "07:00", "09:00")
    assert f1 < f2 < f3

    doc = Docente(1, "1310000037", "Carlos", "c@uleam.edu.ec", RolUsuario.DOCENTE)
    par = Paralelo(1, 1, 1, 1, "A", Jornada.MATUTINA, 30)
    asig_mat = Asignatura(1, 1, 1, "TI-101", "Programación", 4, False)
    carga = AsignacionAcademica(1, 1, par, asig_mat, doc)

    b_fijo = BloqueHorario.fijo(1, carga, f1, None)
    b_auto = BloqueHorario.automatico(1, carga, f1, None)
    assert b_fijo.fijado_manualmente is True
    assert b_auto.fijado_manualmente is False
    assert b_fijo == b_auto
    assert "TI-101" in str(b_fijo)
