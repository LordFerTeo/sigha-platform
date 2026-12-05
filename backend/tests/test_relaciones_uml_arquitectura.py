from app.application.factories.sigha_factory import SighaSchedulingFactory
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


def test_relacion_uml_herencia_docente_usuario():
    """Verifica la relación UML de Generalización/Herencia (Docente hereda de Usuario)."""
    docente = Docente(
        id=1,
        cedula="1310000037",
        nombres="Ing. Carlos Mendoza",
        correo="cmendoza@uleam.edu.ec",
        rol=RolUsuario.DOCENTE,
        titulo="Mgtr.",
        horas_contrato=40,
        max_horas_docencia=20,
    )
    assert isinstance(docente, Docente)
    assert isinstance(docente, Usuario)
    assert docente.rol == RolUsuario.DOCENTE
    assert docente.max_horas_docencia == 20


def test_relacion_uml_asociacion_y_composicion_bloque_horario():
    """Verifica cómo BloqueHorario agrupa AsignacionAcademica, FranjaHoraria y EspacioFisico."""
    docente = Docente(1, "1310000037", "Ing. Carlos Mendoza", "c@uleam.edu.ec", RolUsuario.DOCENTE)
    paralelo = Paralelo(1, 1, 1, 1, "A", Jornada.MATUTINA, num_estudiantes=30)
    asignatura = Asignatura(1, 1, 1, "TI-101", "Programación Orientada a Objetos", 4, True)

    asignacion = AsignacionAcademica(
        id=1,
        periodo_id=1,
        paralelo=paralelo,
        asignatura=asignatura,
        docente=docente,
    )
    franja = FranjaHoraria(1, 1, Jornada.MATUTINA, 1, "07:00", "09:00")
    laboratorio = EspacioFisico(1, "Lab-201", TipoEspacio.LABORATORIO, capacidad=35)

    bloque = BloqueHorario.fijo(
        periodo_id=1,
        asignacion=asignacion,
        franja=franja,
        espacio=laboratorio,
    )

    assert bloque.asignacion.docente.nombres == "Ing. Carlos Mendoza"
    assert bloque.asignacion.paralelo.codigo == "A"
    assert bloque.espacio.codigo == "Lab-201"
    assert bloque.fijado_manualmente is True


def test_ciclo_vida_periodo_academico():
    """Verifica la máquina de estados del PeriodoAcademico."""
    activo = PeriodoAcademico(1, "2026-2", EstadoPeriodo.ACTIVO)
    planificacion = PeriodoAcademico(2, "2027-1", EstadoPeriodo.PLANIFICACION)
    cerrado = PeriodoAcademico(3, "2026-1", EstadoPeriodo.CERRADO)

    assert activo.permite_edicion() is True
    assert planificacion.permite_edicion() is True
    assert cerrado.permite_edicion() is False


def test_capa_aplicacion_instancia_generador_cpsat():
    """Verifica que la fábrica de aplicación construye el motor CP-SAT sin acoplamiento."""
    generador = SighaSchedulingFactory.crear_generador("cpsat")
    assert generador is not None
