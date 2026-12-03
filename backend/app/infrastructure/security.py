import os
import re
from datetime import datetime, timedelta, timezone
from typing import Optional

import bcrypt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jose import JWTError, jwt
from sqlalchemy.orm import Session

from app.infrastructure.database.conexion import get_db
from app.infrastructure.database.orm_models import UsuarioORM

SECRET_KEY = os.getenv("SIGHA_SECRET_KEY", "sigha-saas-jwt-key-2026-change-in-production")
ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_MINUTES = int(os.getenv("SIGHA_TOKEN_EXPIRE_MINUTES", "720"))

bearer_scheme = HTTPBearer(auto_error=False)


def es_hash_bcrypt(valor: str) -> bool:
    return isinstance(valor, str) and valor.startswith(("$2a$", "$2b$", "$2y$"))


def hash_password(password: str) -> str:
    salt = bcrypt.gensalt(rounds=12)
    return bcrypt.hashpw(password.encode("utf-8"), salt).decode("utf-8")


def verify_password(plain_password: str, hashed_password: str) -> bool:
    if not plain_password or not hashed_password:
        return False
    try:
        if es_hash_bcrypt(hashed_password):
            return bcrypt.checkpw(plain_password.encode("utf-8"), hashed_password.encode("utf-8"))
        return plain_password == hashed_password
    except ValueError:
        return False


def create_access_token(subject_id: int, rol: str, institucion_id: int) -> str:
    expire = datetime.now(timezone.utc) + timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)
    payload = {
        "sub": str(subject_id),
        "rol": rol,
        "inst_id": institucion_id,
        "exp": expire,
    }
    return jwt.encode(payload, SECRET_KEY, algorithm=ALGORITHM)


def decode_access_token(token: str) -> dict:
    try:
        return jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
    except JWTError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Sesión expirada o token inválido. Inicia sesión nuevamente.",
        )


def get_current_user(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> UsuarioORM:
    if not credentials or not credentials.credentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Autenticación requerida.",
        )
    payload = decode_access_token(credentials.credentials)
    user_id = payload.get("sub")
    if not user_id:
        raise HTTPException(status_code=401, detail="Token malformado.")
    user = db.query(UsuarioORM).filter(UsuarioORM.id == int(user_id)).first()
    if not user or not user.activo:
        raise HTTPException(status_code=401, detail="Usuario no encontrado o desactivado.")
    return user


def get_optional_user(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> Optional[UsuarioORM]:
    if not credentials or not credentials.credentials:
        return None
    try:
        payload = jwt.decode(credentials.credentials, SECRET_KEY, algorithms=[ALGORITHM])
        user_id = payload.get("sub")
        if not user_id:
            return None
        user = db.query(UsuarioORM).filter(UsuarioORM.id == int(user_id)).first()
        return user if (user and user.activo) else None
    except JWTError:
        return None


def require_roles(*roles: str):
    def dependency(user: UsuarioORM = Depends(get_current_user)) -> UsuarioORM:
        if user.rol not in roles:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="No tienes permisos suficientes para realizar esta acción.",
            )
        return user

    return dependency


def validar_cedula_ecuatoriana(cedula: str) -> str:
    ced = (cedula or "").strip()
    if not ced.isdigit() or len(ced) != 10:
        raise HTTPException(status_code=400, detail="La cédula debe contener exactamente 10 dígitos numéricos.")
    prov = int(ced[:2])
    if (prov < 1 or prov > 24) and prov != 30:
        raise HTTPException(status_code=400, detail="Código de provincia inválido en la cédula ecuatoriana.")
    if int(ced[2]) > 5:
        raise HTTPException(status_code=400, detail="El tercer dígito de la cédula de persona natural debe estar entre 0 y 5.")
    coef = [2, 1, 2, 1, 2, 1, 2, 1, 2]
    total = 0
    for i in range(9):
        val = int(ced[i]) * coef[i]
        if val >= 10:
            val -= 9
        total += val
    verificador = (10 - (total % 10)) % 10
    if verificador != int(ced[9]):
        raise HTTPException(status_code=400, detail="La cédula ecuatoriana ingresada no es válida (dígito verificador incorrecto).")
    return ced


def validar_correo(correo: str) -> str:
    mail = (correo or "").strip().lower()
    if not re.match(r"^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$", mail):
        raise HTTPException(status_code=400, detail="Ingresa un correo institucional con formato válido.")
    return mail


def validar_fortaleza_clave(password: str) -> None:
    if not password or len(password) < 8:
        raise HTTPException(status_code=400, detail="La contraseña debe tener al menos 8 caracteres.")
    if not re.search(r"[A-Z]", password) or not re.search(r"[a-z]", password) or not re.search(r"\d", password):
        raise HTTPException(
            status_code=400,
            detail="La contraseña debe incluir al menos una mayúscula, una minúscula y un número.",
        )


def generar_clave_temporal(cedula: str) -> str:
    return f"Sigha{cedula[-4:]}!"
