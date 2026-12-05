import ast
from pathlib import Path
from app.application.factories.sigha_factory import ConfiguracionSistema, SighaSchedulingFactory
from app.application.validators.cadena import construir_cadena_validacion
from app.domain.interfaces.contratos import IGeneradorHorariosStrategy, ValidadorHorario


def test_capa_dominio_no_depende_de_infraestructura():
    """Verifica mediante análisis AST que el dominio puro no importa FastAPI, SQLAlchemy ni OR-Tools."""
    raiz_app = Path(__file__).resolve().parents[1] / "app"
    archivos_dominio = [
        raiz_app / "domain" / "entities" / "modelos.py",
        raiz_app / "domain" / "entities" / "enums.py",
        raiz_app / "domain" / "interfaces" / "contratos.py",
    ]
    librerias_prohibidas = {"fastapi", "sqlalchemy", "ortools", "openpyxl", "jose", "bcrypt"}

    for archivo in archivos_dominio:
        arbol = ast.parse(archivo.read_text(encoding="utf-8-sig"))
        for nodo in ast.walk(arbol):
            if isinstance(nodo, ast.Import):
                for alias in nodo.names:
                    assert alias.name.split(".")[0] not in librerias_prohibidas
            elif isinstance(nodo, ast.ImportFrom) and nodo.module:
                assert nodo.module.split(".")[0] not in librerias_prohibidas


def test_integracion_configuracion_singleton_y_fabrica():
    cfg = ConfiguracionSistema.obtener()
    generador = SighaSchedulingFactory.crear_generador(cfg.estrategia_por_defecto)
    assert isinstance(generador, IGeneradorHorariosStrategy)


def test_integracion_cadena_validacion_enlazada():
    cabeza = construir_cadena_validacion()
    assert isinstance(cabeza, ValidadorHorario)
    eslabones = 0
    actual = cabeza
    while actual is not None:
        eslabones += 1
        actual = actual._siguiente
    assert eslabones == 6
