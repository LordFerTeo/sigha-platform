import pytest
from fastapi import HTTPException

from app.application.facades.sigha_facade import SighaSchedulingFacade
from app.application.observers.notificadores import BitacoraConsolaObserver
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
from app.domain.interfaces.contratos import IRepositorioHorarios
from app.infrastructure.security import (
    create_access_token,
    decode_access_token,
    hash_password,
    validar_cedula_ecuatoriana,
    verify_password,
)


class RepoMemoria(IRepositorioHorarios):
    def __init__(self, periodo: PeriodoAcademico, indisponibilidades=None):
        self.periodo = periodo
        self.bloques = []
        self.indisponibilidades = set(indisponibilidades or [])
        self.asignaciones = []
        self.franjas = []
        self.espacios = []

    def obtener_periodo(self, periodo_id: int):
        return self.periodo

    def listar_asignaciones(self, periodo_id: int):
        return list(self.asignaciones)

    def listar_franjas(self, periodo_id: int):
        return list(self.franjas)

    def listar_espacios(self):
        return list(self.espacios)

    def listar_indisponibilidades(self, periodo_id: int):
        return set(self.indisponibilidades)

    def listar_bloques_periodo(self, periodo_id: int):
        return list(self.bloques)

    def guardar_bloque(self, bloque: BloqueHorario) -> BloqueHorario:
        bloque.id = len(self.bloques) + 1
        self.bloques.append(bloque)
        return bloque

    def eliminar_bloques_no_fijos(self, periodo_id: int, nivel=None) -> None:
        self.bloques = [
            b
            for b in self.bloques
            if b.fijado_manualmente or (nivel is not None and b.asignacion.paralelo.nivel != nivel)
        ]


def test_generacion_sin_cruces():
    periodo = PeriodoAcademico(id=1, codigo="2026-2", estado=EstadoPeriodo.ACTIVO)
    repo = RepoMemoria(periodo)
    facade = SighaSchedulingFacade(repo, CPSATGeneradorStrategy(), [BitacoraConsolaObserver()])

    doc1 = Docente(
        id=1,
        cedula="1310000037",
        nombres="Ing. Carlos Mendoza",
        correo="cmendoza@uleam.edu.ec",
        rol=RolUsuario.DOCENTE,
        titulo="Mgtr.",
        max_horas_docencia=20,
    )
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
    assert len({b.franja.id for b in generados}) == 4


def test_respeto_indisponibilidad_docente():
    periodo = PeriodoAcademico(id=1, codigo="2026-2", estado=EstadoPeriodo.ACTIVO)
    repo = RepoMemoria(periodo, indisponibilidades={(1, 1)})
    facade = SighaSchedulingFacade(repo, CPSATGeneradorStrategy(), [BitacoraConsolaObserver()])

    doc1 = Docente(
        id=1,
        cedula="1310000037",
        nombres="Ing. Carlos Mendoza",
        correo="cmendoza@uleam.edu.ec",
        rol=RolUsuario.DOCENTE,
        titulo="Mgtr.",
        max_horas_docencia=20,
    )
    par_1a = Paralelo(1, carrera_id=1, periodo_id=1, nivel=1, codigo="A", jornada=Jornada.MATUTINA, num_estudiantes=30)
    mat = Asignatura(1, 1, 1, "TI-102", "Redes", horas_semanales=2, requiere_laboratorio=False)
    asig = AsignacionAcademica(1, 1, par_1a, mat, doc1)

    espacios = [EspacioFisico(1, "Aula-101", TipoEspacio.AULA, capacidad=40)]
    franjas = [
        FranjaHoraria(1, 1, Jornada.MATUTINA, 1, "07:00", "09:00"),
        FranjaHoraria(2, 1, Jornada.MATUTINA, 2, "07:00", "09:00"),
    ]

    generados = facade.generar_horarios_automaticos(periodo, [asig], franjas, espacios)
    assert len(generados) == 1
    assert generados[0].franja.id == 2


def test_validacion_cedula_modulo_10():
    assert validar_cedula_ecuatoriana("1315550002") == "1315550002"
    with pytest.raises(HTTPException):
        validar_cedula_ecuatoriana("1315550001")
    with pytest.raises(HTTPException):
        validar_cedula_ecuatoriana("9915550002")


def test_seguridad_bcrypt_y_jwt():
    hashed = hash_password("Sigha2026!")
    assert hashed.startswith("$2b$")
    assert verify_password("Sigha2026!", hashed)
    assert not verify_password("otraClave", hashed)

    token = create_access_token(subject_id=7, rol="ADMIN", institucion_id=2)
    payload = decode_access_token(token)
    assert payload["sub"] == "7"
    assert payload["rol"] == "ADMIN"
    assert payload["inst_id"] == 2


def test_validacion_codigos_institucionales():
    from app.main import validar_codigo_carrera, validar_codigo_periodo

    assert validar_codigo_periodo("2027-2") == "2027-2"
    assert validar_codigo_periodo("2027-p1") == "2027-P1"
    with pytest.raises(HTTPException):
        validar_codigo_periodo("HOLA")

    assert validar_codigo_carrera("ti") == "TI"
    with pytest.raises(HTTPException):
        validar_codigo_carrera("A")
    with pytest.raises(HTTPException):
        validar_codigo_carrera("TI 2026")


def test_patrones_creacionales_singleton_factory():
    from app.application.factories.sigha_factory import ConfiguracionSistema, SighaSchedulingFactory

    c1 = ConfiguracionSistema.obtener()
    c2 = ConfiguracionSistema()
    assert c1 is c2
    assert c1.duracion_bloque_horas == 2

    gen = SighaSchedulingFactory.crear_generador("cpsat")
    assert isinstance(gen, CPSATGeneradorStrategy)
    with pytest.raises(ValueError):
        SighaSchedulingFactory.crear_generador("inexistente")


def test_propiedades_y_sobrecarga_poo():
    doc = Docente.desde_dict({
        "id": 9,
        "cedula": "1315550002",
        "nombres": "Ing. María López",
        "correo": "mlopez@uleam.edu.ec",
        "max_horas_docencia": 18,
    })
    assert doc.max_horas_docencia == 18
    with pytest.raises(ValueError):
        doc.max_horas_docencia = 50  # Supera horas_contrato (40h)

    lab = EspacioFisico(1, "Lab-201", TipoEspacio.LABORATORIO, capacidad=35)
    par_ok = Paralelo(1, 1, 1, 1, "A", Jornada.MATUTINA, num_estudiantes=32)
    par_excede = Paralelo(2, 1, 1, 1, "B", Jornada.MATUTINA, num_estudiantes=40)

    # Sobrecarga @singledispatchmethod: soporta(int) y soporta(Paralelo)
    assert lab.soporta(30) is True
    assert lab.soporta(38) is False
    assert lab.soporta(par_ok) is True
    assert lab.soporta(par_excede) is False

    # Sobrecarga de operador __lt__ en FranjaHoraria
    f_martes = FranjaHoraria(2, 1, Jornada.MATUTINA, 2, "07:00", "09:00")
    f_lunes = FranjaHoraria(1, 1, Jornada.MATUTINA, 1, "09:00", "11:00")
    assert f_lunes < f_martes
