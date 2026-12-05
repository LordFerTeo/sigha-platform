import openpyxl
import pytest
from app.application.factories.sigha_factory import ConfiguracionSistema, SighaSchedulingFactory
from app.application.observers.notificadores import BitacoraConsolaObserver
from app.domain.interfaces.contratos import IGeneradorHorariosStrategy
from app.infrastructure.adapters.excel_adapter import ExcelSighaAdapter


def test_patron_creacional_singleton():
    inst1 = ConfiguracionSistema.obtener()
    inst2 = ConfiguracionSistema()
    assert inst1 is inst2
    assert inst1.duracion_bloque_horas == 2
    assert inst1.estrategia_por_defecto == "cpsat"


def test_patron_creacional_factory_method_y_ocp():
    class EstrategiaPersonalizada(IGeneradorHorariosStrategy):
        def generar(self, periodo, asignaciones, franjas, espacios, bloques_fijos, indisponibilidades=None):
            return []

    SighaSchedulingFactory.registrar_estrategia("personalizada", EstrategiaPersonalizada)
    creada = SighaSchedulingFactory.crear_generador("personalizada")
    assert isinstance(creada, EstrategiaPersonalizada)

    with pytest.raises(ValueError):
        SighaSchedulingFactory.crear_generador("estrategia_inexistente")


def test_patron_estructural_adapter_plantilla_excel():
    plantilla_stream = ExcelSighaAdapter.generar_plantilla_excel()
    wb_plantilla = openpyxl.load_workbook(plantilla_stream)
    assert set(wb_plantilla.sheetnames) == {"Docentes", "Espacios", "Paralelos", "Asignaturas_y_Carga"}


def test_patron_comportamiento_observer():
    obs = BitacoraConsolaObserver()
    obs.notificar("AUDITORIA_TEST", "Registro de evento desacoplado mediante Observer")
