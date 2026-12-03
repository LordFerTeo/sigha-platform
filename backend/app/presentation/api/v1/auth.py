import re
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.infrastructure.database.conexion import get_db
from app.infrastructure.database.orm_models import (
    CoordinadorCarreraORM,
    FranjaHorariaORM,
    InstitucionORM,
    PeriodoORM,
    UsuarioORM,
)
from app.infrastructure.security import (
    create_access_token,
    generar_clave_temporal,
    get_current_user,
    hash_password,
    require_roles,
    validar_cedula_ecuatoriana,
    validar_correo,
    validar_fortaleza_clave,
    verify_password,
)

router = APIRouter(prefix="/api/v1", tags=["Autenticación e Institución"])


class LoginRequest(BaseModel):
    correo: str
    password: str


class CambiarClaveRequest(BaseModel):
    password_actual: str
    password_nueva: str


class RegistrarInstitucionRequest(BaseModel):
    institucion_nombre: str
    institucion_siglas: str
    institucion_subtitulo: Optional[str] = "Sistema Inteligente de Gestión de Horarios Académicos"
    color_primario: str = "#1e40af"
    admin_cedula: str
    admin_nombres: str
    admin_correo: str
    admin_password: str


class ActualizarInstitucionRequest(BaseModel):
    nombre: str
    siglas: str
    subtitulo: str
    color_primario: str


class RecuperarClaveRequest(BaseModel):
    correo: str


def _serializar_institucion(inst: Optional[InstitucionORM]) -> dict:
    if not inst:
        return {
            "id": 1,
            "siglas": "SIGHA",
            "nombre": "SIGHA Cloud",
            "subtitulo": "Sistema Inteligente de Gestión de Horarios Académicos",
            "color_primario": "#1e40af",
            "logo_url": None,
        }
    return {
        "id": inst.id,
        "siglas": inst.siglas,
        "nombre": inst.nombre,
        "subtitulo": inst.subtitulo,
        "color_primario": inst.color_primario,
        "logo_url": inst.logo_url,
    }


def _serializar_sesion(user: UsuarioORM, db: Session) -> dict:
    carreras_asignadas = [
        {"id": cc.carrera.id, "codigo": cc.carrera.codigo, "nombre": cc.carrera.nombre}
        for cc in db.query(CoordinadorCarreraORM).filter(CoordinadorCarreraORM.usuario_id == user.id).all()
    ]
    inst = db.query(InstitucionORM).filter(InstitucionORM.id == user.institucion_id).first()
    token = create_access_token(user.id, user.rol, user.institucion_id)
    usuario_payload = {
        "id": user.id,
        "cedula": user.cedula,
        "nombres": user.nombres,
        "correo": user.correo,
        "rol": user.rol,
        "titulo": user.titulo,
        "institucion_id": user.institucion_id,
        "carrera_id": user.carrera_id,
        "carreras": carreras_asignadas,
        "debe_cambiar_clave": bool(user.debe_cambiar_clave),
        "institucion": _serializar_institucion(inst),
    }
    return {
        "access_token": token,
        "token_type": "bearer",
        "usuario": usuario_payload,
        # Compatibilidad directa con componentes existentes
        **usuario_payload,
    }


@router.get("/public/institucion")
def obtener_institucion_publica(institucion_id: Optional[int] = None, db: Session = Depends(get_db)):
    query = db.query(InstitucionORM)
    inst = query.filter(InstitucionORM.id == institucion_id).first() if institucion_id else query.first()
    total = db.query(InstitucionORM).count()
    return {
        "institucion": _serializar_institucion(inst),
        "total_instituciones": total,
    }


@router.post("/auth/login")
@router.post("/login")
def login(datos: LoginRequest, db: Session = Depends(get_db)):
    correo = validar_correo(datos.correo)
    if not datos.password:
        raise HTTPException(status_code=400, detail="Ingresa tu contraseña.")
    user = db.query(UsuarioORM).filter(UsuarioORM.correo.ilike(correo)).first()
    if not user or not verify_password(datos.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Correo institucional o contraseña incorrectos.")
    if not user.activo:
        raise HTTPException(status_code=403, detail="Tu cuenta se encuentra desactivada. Contacta al administrador.")
    return _serializar_sesion(user, db)


@router.get("/auth/me")
def obtener_perfil_actual(user: UsuarioORM = Depends(get_current_user), db: Session = Depends(get_db)):
    return _serializar_sesion(user, db)


@router.post("/auth/cambiar-clave")
def cambiar_clave(
    req: CambiarClaveRequest,
    user: UsuarioORM = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if not verify_password(req.password_actual, user.password_hash):
        raise HTTPException(status_code=400, detail="La contraseña actual no es correcta.")
    if req.password_actual == req.password_nueva:
        raise HTTPException(status_code=400, detail="La nueva contraseña debe ser diferente a la actual.")
    validar_fortaleza_clave(req.password_nueva)
    user.password_hash = hash_password(req.password_nueva)
    user.debe_cambiar_clave = False
    db.commit()
    return {
        "mensaje": "Contraseña actualizada correctamente.",
        "debe_cambiar_clave": False,
    }


@router.post("/auth/registrar-institucion")
def registrar_institucion(req: RegistrarInstitucionRequest, db: Session = Depends(get_db)):
    nombre_inst = req.institucion_nombre.strip()
    siglas = re.sub(r"[^A-Z0-9-]", "", req.institucion_siglas.strip().upper())
    color = req.color_primario.strip()
    subtitulo = (req.institucion_subtitulo or "Sistema Inteligente de Gestión de Horarios Académicos").strip()

    if len(nombre_inst) < 4:
        raise HTTPException(status_code=400, detail="El nombre de la institución debe tener al menos 4 caracteres.")
    if len(siglas) < 2 or len(siglas) > 20:
        raise HTTPException(status_code=400, detail="Las siglas deben tener entre 2 y 20 caracteres alfanuméricos.")
    if not re.match(r"^#[0-9a-fA-F]{6}$", color):
        raise HTTPException(status_code=400, detail="Selecciona un color corporativo hexadecimal válido.")
    if db.query(InstitucionORM).filter(InstitucionORM.siglas.ilike(siglas)).first():
        raise HTTPException(status_code=400, detail="Ya existe una institución registrada con esas siglas.")

    cedula = validar_cedula_ecuatoriana(req.admin_cedula)
    nombres = req.admin_nombres.strip()
    if len(nombres) < 5:
        raise HTTPException(status_code=400, detail="Ingresa los nombres y apellidos completos del administrador.")
    correo = validar_correo(req.admin_correo)
    validar_fortaleza_clave(req.admin_password)

    if db.query(UsuarioORM).filter((UsuarioORM.cedula == cedula) | (UsuarioORM.correo.ilike(correo))).first():
        raise HTTPException(status_code=400, detail="Ya existe un usuario registrado con esa cédula o correo.")

    inst = InstitucionORM(
        siglas=siglas,
        nombre=nombre_inst,
        subtitulo=subtitulo,
        color_primario=color,
    )
    db.add(inst)
    db.flush()

    admin = UsuarioORM(
        institucion_id=inst.id,
        cedula=cedula,
        nombres=nombres,
        correo=correo,
        password_hash=hash_password(req.admin_password),
        rol="ADMIN",
        titulo="Administrador Institucional",
        horas_contrato=40,
        max_horas_docencia=0,
        debe_cambiar_clave=False,
        activo=True,
    )
    db.add(admin)
    db.flush()

    codigo_periodo = "2026-2" if not db.query(PeriodoORM).filter(PeriodoORM.codigo == "2026-2").first() else f"2026-2-{siglas}"
    periodo = PeriodoORM(institucion_id=inst.id, codigo=codigo_periodo, estado="ACTIVO")
    db.add(periodo)
    db.flush()

    bloques_manana = [("07:00", "09:00"), ("09:00", "11:00"), ("11:00", "13:00")]
    bloques_tarde = [("13:00", "15:00"), ("15:00", "17:00"), ("17:00", "19:00")]
    for dia in range(1, 6):
        for ini, fin in bloques_manana:
            db.add(FranjaHorariaORM(periodo_id=periodo.id, jornada="MATUTINA", dia_semana=dia, hora_inicio=ini, hora_fin=fin, duracion_horas=2))
        for ini, fin in bloques_tarde:
            db.add(FranjaHorariaORM(periodo_id=periodo.id, jornada="VESPERTINA", dia_semana=dia, hora_inicio=ini, hora_fin=fin, duracion_horas=2))

    db.commit()
    return _serializar_sesion(admin, db)


@router.post("/auth/solicitar-recuperacion")
def solicitar_recuperacion(req: RecuperarClaveRequest, db: Session = Depends(get_db)):
    correo = validar_correo(req.correo)
    user = db.query(UsuarioORM).filter(UsuarioORM.correo.ilike(correo)).first()
    if user:
        print(f"[SIGHA-SEGURIDAD] Solicitud de recuperación de acceso registrada para: {user.correo} (Rol: {user.rol})")
    return {
        "mensaje": "Si el correo pertenece a una cuenta activa, se ha registrado la solicitud. Por política institucional, solicita a tu Administrador o Coordinador el restablecimiento de clave temporal desde el panel de usuarios.",
    }


@router.patch("/admin/institucion")
def actualizar_institucion(
    req: ActualizarInstitucionRequest,
    admin: UsuarioORM = Depends(require_roles("ADMIN")),
    db: Session = Depends(get_db),
):
    inst = db.query(InstitucionORM).filter(InstitucionORM.id == admin.institucion_id).first()
    if not inst:
        raise HTTPException(status_code=404, detail="Institución no encontrada.")
    nombre = req.nombre.strip()
    siglas = re.sub(r"[^A-Z0-9-]", "", req.siglas.strip().upper())
    subtitulo = req.subtitulo.strip()
    color = req.color_primario.strip()

    if len(nombre) < 4 or len(siglas) < 2:
        raise HTTPException(status_code=400, detail="Nombre (mín. 4) y siglas (mín. 2) son obligatorios.")
    if not re.match(r"^#[0-9a-fA-F]{6}$", color):
        raise HTTPException(status_code=400, detail="Color hexadecimal inválido.")

    dup = db.query(InstitucionORM).filter(InstitucionORM.siglas.ilike(siglas), InstitucionORM.id != inst.id).first()
    if dup:
        raise HTTPException(status_code=400, detail="Otra institución ya usa esas siglas.")

    inst.nombre = nombre
    inst.siglas = siglas
    inst.subtitulo = subtitulo or "Sistema Inteligente de Gestión de Horarios Académicos"
    inst.color_primario = color
    db.commit()
    return {"mensaje": "Identidad institucional actualizada.", "institucion": _serializar_institucion(inst)}


@router.post("/admin/usuarios/{usuario_id}/reset-clave")
def restablecer_clave_usuario(
    usuario_id: int,
    operador: UsuarioORM = Depends(require_roles("ADMIN", "COORDINADOR")),
    db: Session = Depends(get_db),
):
    objetivo = (
        db.query(UsuarioORM)
        .filter(UsuarioORM.id == usuario_id, UsuarioORM.institucion_id == operador.institucion_id)
        .first()
    )
    if not objetivo:
        raise HTTPException(status_code=404, detail="Usuario no encontrado en tu institución.")
    if objetivo.rol == "ADMIN" and operador.rol != "ADMIN":
        raise HTTPException(status_code=403, detail="Solo un Administrador puede restablecer otra cuenta de Administración.")

    clave_temp = generar_clave_temporal(objetivo.cedula)
    objetivo.password_hash = hash_password(clave_temp)
    objetivo.debe_cambiar_clave = True
    db.commit()
    return {
        "mensaje": f"Clave temporal generada para {objetivo.nombres}. Se exigirá cambio en el próximo inicio de sesión.",
        "clave_temporal": clave_temp,
    }
