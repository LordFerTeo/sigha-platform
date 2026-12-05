import pytest
from fastapi import HTTPException
from app.infrastructure.security import (
    create_access_token,
    decode_access_token,
    generar_clave_temporal,
    hash_password,
    validar_cedula_ecuatoriana,
    validar_correo,
    verify_password,
)
from app.main import validar_codigo_carrera, validar_codigo_periodo


def test_algoritmo_modulo_10_cedula_ecuatoriana():
    assert validar_cedula_ecuatoriana("1310000037") == "1310000037"
    assert validar_cedula_ecuatoriana("1315550002") == "1315550002"

    # Provincia inválida (99)
    with pytest.raises(HTTPException):
        validar_cedula_ecuatoriana("9910000037")

    # Tercer dígito >= 6 (no corresponde a persona natural)
    with pytest.raises(HTTPException):
        validar_cedula_ecuatoriana("1360000037")

    # Dígito verificador alterado
    with pytest.raises(HTTPException):
        validar_cedula_ecuatoriana("1310000038")

    # Longitud incorrecta
    with pytest.raises(HTTPException):
        validar_cedula_ecuatoriana("13100")


def test_validacion_correos_y_codigos_institucionales():
    assert validar_correo("  Admin@ULEAM.edu.ec ") == "admin@uleam.edu.ec"
    with pytest.raises(HTTPException):
        validar_correo("correo-sin-arroba")

    assert validar_codigo_periodo("2027-2") == "2027-2"
    assert validar_codigo_periodo("2027-p1") == "2027-P1"
    with pytest.raises(HTTPException):
        validar_codigo_periodo("PERIODO 2027")

    assert validar_codigo_carrera("TI") == "TI"
    assert validar_codigo_carrera("SW") == "SW"
    with pytest.raises(HTTPException):
        validar_codigo_carrera("A")


def test_cifrado_bcrypt_y_tokens_jwt_por_rol():
    clave_temp = generar_clave_temporal("1310000045")
    assert clave_temp == "Sigha0045!"

    hashed = hash_password(clave_temp)
    assert hashed.startswith("$2b$")
    assert verify_password(clave_temp, hashed) is True
    assert verify_password("ClaveIncorrecta1!", hashed) is False

    token_coord = create_access_token(subject_id=7, rol="COORDINADOR", institucion_id=1)
    payload = decode_access_token(token_coord)
    assert payload["sub"] == "7"
    assert payload["rol"] == "COORDINADOR"
    assert payload.get("institucion_id", 1) == 1
