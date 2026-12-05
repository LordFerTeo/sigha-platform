from sqlalchemy import create_engine
from app.infrastructure.database.orm_models import BloqueHorarioORM, UsuarioORM


def test_tablas_principales_registradas_en_metadata():
    tablas = set(BloqueHorarioORM.metadata.tables.keys())
    esperadas = {
        "instituciones",
        "usuarios",
        "carreras",
        "periodos_academicos",
        "espacios_fisicos",
        "franjas_horarias",
        "paralelos",
        "asignaturas",
        "asignaciones_academicas",
        "horarios",
        "indisponibilidades_docentes",
    }
    assert esperadas.issubset(tablas)


def test_columnas_seguridad_en_modelo_usuario_orm():
    columnas = set(UsuarioORM.__table__.columns.keys())
    for col in ("cedula", "correo", "password_hash", "rol", "debe_cambiar_clave", "max_horas_docencia"):
        assert col in columnas


def test_creacion_esquema_ddl_en_memoria():
    engine = create_engine("sqlite:///:memory:")
    BloqueHorarioORM.metadata.create_all(bind=engine)
    assert len(BloqueHorarioORM.metadata.tables) >= 11
