import re
from typing import List, Optional
from fastapi import Depends, FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.application.factories.sigha_factory import ConfiguracionSistema, SighaSchedulingFactory
from app.application.observers.notificadores import BitacoraConsolaObserver
from app.application.strategies.cpsat_generador import CPSATGeneradorStrategy
from app.infrastructure.adapters.excel_adapter import ExcelSighaAdapter
from app.infrastructure.database.conexion import get_db
from app.infrastructure.database.orm_models import (
    AsignacionAcademicaORM,
    AsignaturaORM,
    BloqueHorarioORM,
    CarreraORM,
    CoordinadorCarreraORM,
    DocenteDisponibilidadORM,
    EspacioFisicoORM,
    FranjaHorariaORM,
    InstitucionORM,
    ParaleloORM,
    PeriodoORM,
    UsuarioORM,
)
from app.infrastructure.database.repositorio_sql import RepositorioHorariosSQL
from app.infrastructure.database.seed import poblar_datos_iniciales
from app.infrastructure.security import (
    generar_clave_temporal,
    get_current_user,
    get_optional_user,
    hash_password,
    require_roles,
    validar_cedula_ecuatoriana,
    validar_correo,
)
from app.presentation.api.v1.auth import router as auth_router

app = FastAPI(title="SIGHA API - Sistema de Gestión de Horarios Académicos", version="3.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth_router)


@app.get("/")
def root_health():
    return {"sistema": "SIGHA Enterprise API", "estado": "operativo", "docs": "/docs"}


@app.on_event("startup")
def startup_event():
    poblar_datos_iniciales()


# --- Validadores de formato y reglas institucionales ---
def validar_codigo_periodo(codigo: str) -> str:
    cod = (codigo or "").strip().upper()
    if not re.match(r"^\d{4}-[A-Z0-9]{1,10}$", cod):
        raise HTTPException(
            status_code=400,
            detail="El código del periodo debe seguir el formato AAAA-N (ej. 2027-1, 2027-2, 2027-P1).",
        )
    return cod


def validar_codigo_carrera(codigo: str) -> str:
    cod = (codigo or "").strip().upper()
    if not re.match(r"^[A-Z0-9-]{2,15}$", cod):
        raise HTTPException(
            status_code=400,
            detail="El código de carrera debe tener entre 2 y 15 caracteres alfanuméricos sin espacios (ej. TI, SW, IA).",
        )
    return cod


def obtener_periodo_editable(periodo_id: int, inst_id: int, db: Session) -> PeriodoORM:
    periodo = (
        db.query(PeriodoORM)
        .filter(PeriodoORM.id == periodo_id, PeriodoORM.institucion_id == inst_id)
        .first()
    )
    if not periodo:
        raise HTTPException(status_code=404, detail="Periodo académico no encontrado en tu institución.")
    if periodo.estado == "CERRADO":
        raise HTTPException(
            status_code=400,
            detail=f"Operación bloqueada: El periodo '{periodo.codigo}' está CERRADO (modo solo lectura para auditoría).",
        )
    return periodo


def _carreras_permitidas_coordinador(user: Optional[UsuarioORM], db: Session) -> Optional[set]:
    if not user or user.rol != "COORDINADOR":
        return None
    ids = {
        cc.carrera_id
        for cc in db.query(CoordinadorCarreraORM)
        .filter(CoordinadorCarreraORM.usuario_id == user.id)
        .all()
    }
    if not ids and user.carrera_id:
        ids.add(user.carrera_id)
    return ids


def _validar_permiso_carrera(user: UsuarioORM, carrera_id: int, db: Session) -> None:
    permitidas = _carreras_permitidas_coordinador(user, db)
    if permitidas is not None and carrera_id not in permitidas:
        raise HTTPException(
            status_code=403,
            detail="No tienes permisos sobre esta carrera. Solo puedes gestionar tus carreras asignadas.",
        )


def _resolver_institucion_id(user: Optional[UsuarioORM], periodo_id: Optional[int], db: Session) -> int:
    if user:
        return user.institucion_id
    if periodo_id:
        p = db.query(PeriodoORM).filter(PeriodoORM.id == periodo_id).first()
        if p:
            return p.institucion_id
    return 1


# --- Esquemas Pydantic ---
class GenerarRequest(BaseModel):
    periodo_id: int
    nivel: Optional[int] = None


class AsignarManualRequest(BaseModel):
    periodo_id: int
    asignacion_id: int
    franja_id: int
    espacio_id: Optional[int] = None
    fijado_manualmente: bool = True


class MoverBloqueRequest(BaseModel):
    nueva_franja_id: int
    nuevo_espacio_id: Optional[int] = None


class CrearDocenteRequest(BaseModel):
    cedula: str
    nombres: str
    correo: str
    titulo: str = "Ing."
    max_horas_docencia: int = 20
    carrera_id: Optional[int] = None


class ActualizarDocenteRequest(BaseModel):
    cedula: str
    nombres: str
    correo: str
    titulo: str = "Ing."
    max_horas_docencia: int = 20


class CrearEspacioRequest(BaseModel):
    codigo: str
    tipo: str
    capacidad: int = 35
    recursos: str = "Proyector, Pizarra"


class ActualizarEspacioRequest(BaseModel):
    codigo: str
    tipo: str
    capacidad: int
    recursos: str = "Proyector, Pizarra"


class CrearParaleloRequest(BaseModel):
    periodo_id: int
    carrera_id: int
    nivel: int
    codigo: str
    jornada: str
    num_estudiantes: int = 30


class ActualizarParaleloRequest(BaseModel):
    nivel: int
    codigo: str
    jornada: str
    num_estudiantes: int


class CrearAsignaturaRequest(BaseModel):
    carrera_id: int
    nivel: int
    codigo: str
    nombre: str
    horas_semanales: int = 4
    requiere_laboratorio: bool = False


class ActualizarAsignaturaRequest(BaseModel):
    nivel: int
    codigo: str
    nombre: str
    horas_semanales: int
    requiere_laboratorio: bool


class CrearAsignacionRequest(BaseModel):
    periodo_id: int
    paralelo_id: int
    asignatura_id: int
    docente_id: int


class ReasignarDocenteCargaRequest(BaseModel):
    docente_id: int


class CrearCarreraRequest(BaseModel):
    codigo: str
    nombre: str


class ActualizarCarreraRequest(BaseModel):
    codigo: str
    nombre: str


class CrearCoordinadorRequest(BaseModel):
    cedula: str
    nombres: str
    correo: str
    carreras_ids: List[int]


class ActualizarCoordinadorRequest(BaseModel):
    cedula: str
    nombres: str
    correo: str
    carreras_ids: List[int]


class CrearPeriodoRequest(BaseModel):
    codigo: str
    estado: str = "PLANIFICACION"


class CambiarEstadoPeriodoRequest(BaseModel):
    estado: str  # PLANIFICACION | ACTIVO | CERRADO


class ToggleDisponibilidadRequest(BaseModel):
    periodo_id: int
    docente_id: int
    franja_id: int
    motivo: str = "No disponible / Gestión"


class LoteDisponibilidadRequest(BaseModel):
    periodo_id: int
    docente_id: int
    franjas_ids: List[int]
    bloquear: bool
    motivo: str = "No disponible / Gestión"


# --- Catálogo General (Aislado por Institución) ---
@app.get("/api/v1/catalogo/{periodo_id}")
def obtener_catalogo(
    periodo_id: int,
    user: Optional[UsuarioORM] = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    inst_id = _resolver_institucion_id(user, periodo_id, db)
    inst = db.query(InstitucionORM).filter(InstitucionORM.id == inst_id).first()
    periodos = (
        db.query(PeriodoORM)
        .filter(PeriodoORM.institucion_id == inst_id)
        .order_by(PeriodoORM.codigo.desc())
        .all()
    )

    periodo_ids_validos = {p.id for p in periodos}
    if periodo_id in periodo_ids_validos:
        periodo_efectivo = periodo_id
    else:
        p_act = next((p for p in periodos if p.estado == "ACTIVO"), None)
        periodo_efectivo = p_act.id if p_act else (periodos[0].id if periodos else periodo_id)

    permitidas = _carreras_permitidas_coordinador(user, db)
    q_carreras = db.query(CarreraORM).filter(CarreraORM.institucion_id == inst_id)
    if permitidas is not None:
        q_carreras = q_carreras.filter(CarreraORM.id.in_(permitidas)) if permitidas else q_carreras.filter(CarreraORM.id == -1)
    carreras = q_carreras.order_by(CarreraORM.codigo.asc()).all()
    carrera_ids = [c.id for c in carreras]

    paralelos = (
        db.query(ParaleloORM)
        .filter(ParaleloORM.periodo_id == periodo_efectivo, ParaleloORM.carrera_id.in_(carrera_ids))
        .all()
        if carrera_ids
        else []
    )
    asignaturas = (
        db.query(AsignaturaORM).filter(AsignaturaORM.carrera_id.in_(carrera_ids)).all()
        if carrera_ids
        else []
    )
    docentes = (
        db.query(UsuarioORM)
        .filter(UsuarioORM.institucion_id == inst_id, UsuarioORM.rol == "DOCENTE", UsuarioORM.activo == True)  # noqa: E712
        .all()
    )
    coordinadores = (
        db.query(UsuarioORM)
        .filter(UsuarioORM.institucion_id == inst_id, UsuarioORM.rol == "COORDINADOR", UsuarioORM.activo == True)  # noqa: E712
        .all()
    )
    espacios = db.query(EspacioFisicoORM).filter(EspacioFisicoORM.institucion_id == inst_id).all()
    franjas = db.query(FranjaHorariaORM).filter(FranjaHorariaORM.periodo_id == periodo_efectivo).all()
    paralelo_ids = [p.id for p in paralelos]
    asignaciones = (
        db.query(AsignacionAcademicaORM)
        .filter(
            AsignacionAcademicaORM.periodo_id == periodo_efectivo,
            AsignacionAcademicaORM.paralelo_id.in_(paralelo_ids),
        )
        .all()
        if (permitidas is not None and paralelo_ids)
        else (
            []
            if permitidas is not None
            else db.query(AsignacionAcademicaORM).filter(AsignacionAcademicaORM.periodo_id == periodo_efectivo).all()
        )
    )
    indisponibilidades = (
        db.query(DocenteDisponibilidadORM)
        .filter(
            DocenteDisponibilidadORM.periodo_id == periodo_efectivo,
            DocenteDisponibilidadORM.disponible == False,  # noqa: E712
        )
        .all()
    )

    return {
        "institucion": {
            "id": inst.id,
            "siglas": inst.siglas,
            "nombre": inst.nombre,
            "subtitulo": inst.subtitulo,
            "color_primario": inst.color_primario,
            "logo_url": inst.logo_url,
        }
        if inst
        else None,
        "periodo_activo_id": periodo_efectivo,
        "periodos": [{"id": p.id, "codigo": p.codigo, "estado": p.estado} for p in periodos],
        "carreras": [{"id": c.id, "codigo": c.codigo, "nombre": c.nombre} for c in carreras],
        "coordinadores": [
            {
                "id": c.id,
                "cedula": c.cedula,
                "nombres": c.nombres,
                "correo": c.correo,
                "debe_cambiar_clave": bool(c.debe_cambiar_clave),
                "carreras": [
                    cc.carrera.codigo
                    for cc in db.query(CoordinadorCarreraORM).filter(CoordinadorCarreraORM.usuario_id == c.id).all()
                ],
                "carreras_ids": [
                    cc.carrera_id
                    for cc in db.query(CoordinadorCarreraORM).filter(CoordinadorCarreraORM.usuario_id == c.id).all()
                ],
            }
            for c in coordinadores
        ],
        "paralelos": [
            {
                "id": p.id,
                "carrera_id": p.carrera_id,
                "carrera_codigo": p.carrera.codigo if p.carrera else "TI",
                "nivel": p.nivel,
                "codigo": p.codigo,
                "jornada": p.jornada,
                "num_estudiantes": p.num_estudiantes,
            }
            for p in paralelos
        ],
        "asignaturas": [
            {
                "id": a.id,
                "carrera_id": a.carrera_id,
                "carrera_codigo": next((c.codigo for c in carreras if c.id == a.carrera_id), "—"),
                "nivel": a.nivel,
                "codigo": a.codigo,
                "nombre": a.nombre,
                "horas_semanales": a.horas_semanales,
                "requiere_laboratorio": a.requiere_laboratorio,
            }
            for a in asignaturas
        ],
        "docentes": [
            {
                "id": d.id,
                "cedula": d.cedula,
                "nombres": d.nombres,
                "correo": d.correo,
                "titulo": d.titulo,
                "horas_contrato": d.horas_contrato,
                "max_horas_docencia": d.max_horas_docencia,
                "debe_cambiar_clave": bool(d.debe_cambiar_clave),
            }
            for d in docentes
        ],
        "espacios": [
            {
                "id": e.id,
                "codigo": e.codigo,
                "tipo": e.tipo,
                "capacidad": e.capacidad,
                "recursos": e.recursos or "Proyector, Pizarra",
            }
            for e in espacios
        ],
        "franjas": [
            {
                "id": f.id,
                "jornada": f.jornada,
                "dia_semana": f.dia_semana,
                "hora_inicio": f.hora_inicio,
                "hora_fin": f.hora_fin,
            }
            for f in franjas
        ],
        "indisponibilidades": [
            {"id": i.id, "docente_id": i.docente_id, "franja_id": i.franja_id, "motivo": i.motivo}
            for i in indisponibilidades
        ],
        "asignaciones": [
            {
                "id": asig.id,
                "paralelo_id": asig.paralelo_id,
                "paralelo_texto": f"[{asig.paralelo.carrera.codigo}] N{asig.paralelo.nivel}-{asig.paralelo.codigo} ({asig.paralelo.jornada})",
                "asignatura_id": asig.asignatura_id,
                "asignatura_nombre": asig.asignatura.nombre,
                "horas_semanales": asig.asignatura.horas_semanales,
                "requiere_laboratorio": asig.asignatura.requiere_laboratorio,
                "docente_id": asig.docente_id,
                "docente_nombre": asig.docente.nombres,
            }
            for asig in asignaciones
        ],
    }


# ==============================================================================
# ADMINISTRACIÓN INSTITUCIONAL (SOLO ROL ADMIN)
# ==============================================================================
@app.post("/api/v1/admin/carreras")
def crear_carrera(
    req: CrearCarreraRequest,
    admin: UsuarioORM = Depends(require_roles("ADMIN")),
    db: Session = Depends(get_db),
):
    inst_id = admin.institucion_id
    cod = validar_codigo_carrera(req.codigo)
    nom = req.nombre.strip()
    if len(nom) < 3 or len(nom) > 120:
        raise HTTPException(status_code=400, detail="El nombre de la carrera debe tener entre 3 y 120 caracteres.")
    if db.query(CarreraORM).filter((CarreraORM.codigo == cod) | ((CarreraORM.institucion_id == inst_id) & (CarreraORM.nombre.ilike(nom)))).first():
        raise HTTPException(status_code=400, detail="Ya existe una carrera con ese código o nombre.")
    db.add(CarreraORM(institucion_id=inst_id, codigo=cod, nombre=nom))
    db.commit()
    return {"mensaje": f"Carrera {nom} ({cod}) creada."}


@app.put("/api/v1/admin/carreras/{carrera_id}")
def actualizar_carrera(
    carrera_id: int,
    req: ActualizarCarreraRequest,
    admin: UsuarioORM = Depends(require_roles("ADMIN")),
    db: Session = Depends(get_db),
):
    carrera = (
        db.query(CarreraORM)
        .filter(CarreraORM.id == carrera_id, CarreraORM.institucion_id == admin.institucion_id)
        .first()
    )
    if not carrera:
        raise HTTPException(status_code=404, detail="Carrera no encontrada.")
    cod = validar_codigo_carrera(req.codigo)
    nom = req.nombre.strip()
    if len(nom) < 3 or len(nom) > 120:
        raise HTTPException(status_code=400, detail="El nombre de la carrera debe tener entre 3 y 120 caracteres.")
    dup = (
        db.query(CarreraORM)
        .filter(
            ((CarreraORM.codigo == cod) | ((CarreraORM.institucion_id == admin.institucion_id) & (CarreraORM.nombre.ilike(nom))))
            & (CarreraORM.id != carrera_id)
        )
        .first()
    )
    if dup:
        raise HTTPException(status_code=400, detail="Ya existe otra carrera con ese código o nombre.")
    carrera.codigo = cod
    carrera.nombre = nom
    db.commit()
    return {"mensaje": f"Carrera {nom} ({cod}) actualizada."}


@app.delete("/api/v1/admin/carreras/{carrera_id}")
def eliminar_carrera(
    carrera_id: int,
    admin: UsuarioORM = Depends(require_roles("ADMIN")),
    db: Session = Depends(get_db),
):
    carrera = (
        db.query(CarreraORM)
        .filter(CarreraORM.id == carrera_id, CarreraORM.institucion_id == admin.institucion_id)
        .first()
    )
    if not carrera:
        raise HTTPException(status_code=404, detail="Carrera no encontrada.")
    if (
        db.query(ParaleloORM).filter(ParaleloORM.carrera_id == carrera_id).first()
        or db.query(AsignaturaORM).filter(AsignaturaORM.carrera_id == carrera_id).first()
    ):
        raise HTTPException(status_code=400, detail="No puedes eliminar una carrera que ya tiene asignaturas o paralelos asociados.")
    db.query(CoordinadorCarreraORM).filter(CoordinadorCarreraORM.carrera_id == carrera_id).delete()
    db.delete(carrera)
    db.commit()
    return {"mensaje": f"Carrera {carrera.nombre} eliminada."}


@app.post("/api/v1/admin/coordinadores")
def crear_coordinador(
    req: CrearCoordinadorRequest,
    admin: UsuarioORM = Depends(require_roles("ADMIN")),
    db: Session = Depends(get_db),
):
    inst_id = admin.institucion_id
    ced = validar_cedula_ecuatoriana(req.cedula)
    nom = req.nombres.strip()
    if len(nom) < 5:
        raise HTTPException(status_code=400, detail="Ingresa nombres y apellidos completos (mínimo 5 caracteres).")
    mail = validar_correo(req.correo)
    ids_unicos = list(dict.fromkeys(req.carreras_ids))
    if not ids_unicos:
        raise HTTPException(status_code=400, detail="Selecciona al menos una carrera para el coordinador.")
    carreras_validas = (
        db.query(CarreraORM)
        .filter(CarreraORM.institucion_id == inst_id, CarreraORM.id.in_(ids_unicos))
        .count()
    )
    if carreras_validas != len(ids_unicos):
        raise HTTPException(status_code=400, detail="Una o más carreras seleccionadas no pertenecen a tu institución.")
    if db.query(UsuarioORM).filter((UsuarioORM.cedula == ced) | (UsuarioORM.correo.ilike(mail))).first():
        raise HTTPException(status_code=400, detail="Ya existe un usuario con esa cédula o correo.")

    clave_temp = generar_clave_temporal(ced)
    coord = UsuarioORM(
        institucion_id=inst_id,
        cedula=ced,
        nombres=nom,
        correo=mail,
        password_hash=hash_password(clave_temp),
        rol="COORDINADOR",
        titulo="Mgtr.",
        horas_contrato=40,
        max_horas_docencia=12,
        carrera_id=ids_unicos[0],
        debe_cambiar_clave=True,
        activo=True,
    )
    db.add(coord)
    db.flush()
    for cid in ids_unicos:
        db.add(CoordinadorCarreraORM(usuario_id=coord.id, carrera_id=cid))
    db.commit()
    return {
        "mensaje": f"Coordinador {nom} creado. Clave temporal inicial: {clave_temp}",
        "clave_temporal": clave_temp,
    }


@app.put("/api/v1/admin/coordinadores/{coord_id}")
def actualizar_coordinador(
    coord_id: int,
    req: ActualizarCoordinadorRequest,
    admin: UsuarioORM = Depends(require_roles("ADMIN")),
    db: Session = Depends(get_db),
):
    coord = (
        db.query(UsuarioORM)
        .filter(
            UsuarioORM.id == coord_id,
            UsuarioORM.institucion_id == admin.institucion_id,
            UsuarioORM.rol == "COORDINADOR",
        )
        .first()
    )
    if not coord:
        raise HTTPException(status_code=404, detail="Coordinador no encontrado.")
    ced = validar_cedula_ecuatoriana(req.cedula)
    nom = req.nombres.strip()
    if len(nom) < 5:
        raise HTTPException(status_code=400, detail="Ingresa nombres y apellidos completos (mínimo 5 caracteres).")
    mail = validar_correo(req.correo)
    ids_unicos = list(dict.fromkeys(req.carreras_ids))
    if not ids_unicos:
        raise HTTPException(status_code=400, detail="Selecciona al menos una carrera asignada.")
    carreras_validas = (
        db.query(CarreraORM)
        .filter(CarreraORM.institucion_id == admin.institucion_id, CarreraORM.id.in_(ids_unicos))
        .count()
    )
    if carreras_validas != len(ids_unicos):
        raise HTTPException(status_code=400, detail="Una o más carreras seleccionadas no pertenecen a tu institución.")
    dup = (
        db.query(UsuarioORM)
        .filter(((UsuarioORM.cedula == ced) | (UsuarioORM.correo.ilike(mail))) & (UsuarioORM.id != coord_id))
        .first()
    )
    if dup:
        raise HTTPException(status_code=400, detail="Otro usuario ya tiene registrada esa cédula o correo.")

    coord.cedula = ced
    coord.nombres = nom
    coord.correo = mail
    coord.carrera_id = ids_unicos[0]

    db.query(CoordinadorCarreraORM).filter(CoordinadorCarreraORM.usuario_id == coord_id).delete()
    for cid in ids_unicos:
        db.add(CoordinadorCarreraORM(usuario_id=coord_id, carrera_id=cid))
    db.commit()
    return {"mensaje": f"Coordinador {nom} actualizado correctamente."}


@app.delete("/api/v1/admin/coordinadores/{coord_id}")
def eliminar_coordinador(
    coord_id: int,
    admin: UsuarioORM = Depends(require_roles("ADMIN")),
    db: Session = Depends(get_db),
):
    coord = (
        db.query(UsuarioORM)
        .filter(
            UsuarioORM.id == coord_id,
            UsuarioORM.institucion_id == admin.institucion_id,
            UsuarioORM.rol == "COORDINADOR",
        )
        .first()
    )
    if not coord:
        raise HTTPException(status_code=404, detail="Coordinador no encontrado.")
    if (
        db.query(AsignacionAcademicaORM).filter(AsignacionAcademicaORM.docente_id == coord_id).first()
        or db.query(BloqueHorarioORM).filter(BloqueHorarioORM.docente_id == coord_id).first()
    ):
        raise HTTPException(status_code=400, detail="No se puede eliminar este coordinador porque tiene carga horaria asociada.")
    db.query(CoordinadorCarreraORM).filter(CoordinadorCarreraORM.usuario_id == coord_id).delete()
    db.query(DocenteDisponibilidadORM).filter(DocenteDisponibilidadORM.docente_id == coord_id).delete()
    db.delete(coord)
    db.commit()
    return {"mensaje": f"Coordinador {coord.nombres} eliminado."}


@app.post("/api/v1/admin/periodos")
def crear_periodo(
    req: CrearPeriodoRequest,
    admin: UsuarioORM = Depends(require_roles("ADMIN")),
    db: Session = Depends(get_db),
):
    inst_id = admin.institucion_id
    cod = validar_codigo_periodo(req.codigo)
    est = req.estado.strip().upper()
    if est not in ("PLANIFICACION", "ACTIVO", "CERRADO"):
        raise HTTPException(status_code=400, detail="Estado de periodo inválido.")
    if est == "ACTIVO":
        otro_activo = (
            db.query(PeriodoORM)
            .filter(PeriodoORM.institucion_id == inst_id, PeriodoORM.estado == "ACTIVO")
            .first()
        )
        if otro_activo:
            raise HTTPException(
                status_code=400,
                detail=f"Ya existe un periodo ACTIVO ({otro_activo.codigo}). Crea el nuevo periodo en PLANIFICACION o cierra el actual primero.",
            )
    if db.query(PeriodoORM).filter(PeriodoORM.codigo.ilike(cod)).first():
        raise HTTPException(status_code=400, detail="Ya existe un periodo académico con ese código.")

    nuevo = PeriodoORM(institucion_id=inst_id, codigo=cod, estado=est)
    db.add(nuevo)
    db.flush()

    bloques_manana = [("07:00", "09:00"), ("09:00", "11:00"), ("11:00", "13:00")]
    bloques_tarde = [("13:00", "15:00"), ("15:00", "17:00"), ("17:00", "19:00")]
    for dia in range(1, 6):
        for ini, fin in bloques_manana:
            db.add(FranjaHorariaORM(periodo_id=nuevo.id, jornada="MATUTINA", dia_semana=dia, hora_inicio=ini, hora_fin=fin, duracion_horas=2))
        for ini, fin in bloques_tarde:
            db.add(FranjaHorariaORM(periodo_id=nuevo.id, jornada="VESPERTINA", dia_semana=dia, hora_inicio=ini, hora_fin=fin, duracion_horas=2))
    db.commit()
    return {"mensaje": f"Periodo {cod} creado en estado {est} con 30 franjas horarias listas.", "id": nuevo.id}


@app.patch("/api/v1/admin/periodos/{periodo_id}")
def cambiar_estado_periodo(
    periodo_id: int,
    req: CambiarEstadoPeriodoRequest,
    admin: UsuarioORM = Depends(require_roles("ADMIN")),
    db: Session = Depends(get_db),
):
    p = (
        db.query(PeriodoORM)
        .filter(PeriodoORM.id == periodo_id, PeriodoORM.institucion_id == admin.institucion_id)
        .first()
    )
    if not p:
        raise HTTPException(status_code=404, detail="Periodo no encontrado.")
    estado_nuevo = req.estado.strip().upper()
    if estado_nuevo not in ("PLANIFICACION", "ACTIVO", "CERRADO"):
        raise HTTPException(status_code=400, detail="Estado inválido.")

    # Regla institucional: SOLO UN PERIODO ACTIVO A LA VEZ
    if estado_nuevo == "ACTIVO" and p.estado != "ACTIVO":
        otro_activo = (
            db.query(PeriodoORM)
            .filter(
                PeriodoORM.institucion_id == admin.institucion_id,
                PeriodoORM.estado == "ACTIVO",
                PeriodoORM.id != periodo_id,
            )
            .first()
        )
        if otro_activo:
            raise HTTPException(
                status_code=400,
                detail=f"Solo puede existir un periodo ACTIVO a la vez. Cambia primero '{otro_activo.codigo}' a CERRADO o PLANIFICACION antes de activar '{p.codigo}'.",
            )

    p.estado = estado_nuevo
    db.commit()
    return {"mensaje": f"Periodo {p.codigo} actualizado a estado {estado_nuevo}."}


@app.delete("/api/v1/admin/periodos/{periodo_id}")
def eliminar_periodo(
    periodo_id: int,
    admin: UsuarioORM = Depends(require_roles("ADMIN")),
    db: Session = Depends(get_db),
):
    periodo = (
        db.query(PeriodoORM)
        .filter(PeriodoORM.id == periodo_id, PeriodoORM.institucion_id == admin.institucion_id)
        .first()
    )
    if not periodo:
        raise HTTPException(status_code=404, detail="Periodo no encontrado.")
    if periodo.estado == "ACTIVO":
        raise HTTPException(status_code=400, detail="No puedes eliminar el periodo actualmente ACTIVO. Ciérralo o pásalo a PLANIFICACION primero.")
    total_inst = db.query(PeriodoORM).filter(PeriodoORM.institucion_id == admin.institucion_id).count()
    if total_inst <= 1:
        raise HTTPException(status_code=400, detail="Debe existir al menos un periodo académico en la institución.")
    if (
        db.query(ParaleloORM).filter(ParaleloORM.periodo_id == periodo_id).first()
        or db.query(AsignacionAcademicaORM).filter(AsignacionAcademicaORM.periodo_id == periodo_id).first()
        or db.query(BloqueHorarioORM).filter(BloqueHorarioORM.periodo_id == periodo_id).first()
    ):
        raise HTTPException(
            status_code=400,
            detail="No puedes eliminar un periodo que ya tiene paralelos, cargas o horarios registrados. Cámbialo a CERRADO.",
        )
    db.query(DocenteDisponibilidadORM).filter(DocenteDisponibilidadORM.periodo_id == periodo_id).delete()
    db.query(FranjaHorariaORM).filter(FranjaHorariaORM.periodo_id == periodo_id).delete()
    db.delete(periodo)
    db.commit()
    return {"mensaje": f"Periodo {periodo.codigo} eliminado."}


# ==============================================================================
# DISPONIBILIDAD HORARIA POR DOCENTE (ADMIN, COORDINADOR O EL PROPIO DOCENTE)
# ==============================================================================
@app.post("/api/v1/docentes/disponibilidad/toggle")
def toggle_disponibilidad(
    req: ToggleDisponibilidadRequest,
    user: UsuarioORM = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if user.rol == "DOCENTE" and req.docente_id != user.id:
        raise HTTPException(status_code=403, detail="Solo puedes modificar tu propia disponibilidad horaria.")
    obtener_periodo_editable(req.periodo_id, user.institucion_id, db)
    doc_obj = (
        db.query(UsuarioORM)
        .filter(UsuarioORM.id == req.docente_id, UsuarioORM.institucion_id == user.institucion_id)
        .first()
    )
    if not doc_obj:
        raise HTTPException(status_code=404, detail="Docente no encontrado en tu institución.")
    franja_ok = (
        db.query(FranjaHorariaORM)
        .filter(FranjaHorariaORM.id == req.franja_id, FranjaHorariaORM.periodo_id == req.periodo_id)
        .first()
    )
    if not franja_ok:
        raise HTTPException(status_code=400, detail="La franja horaria seleccionada no pertenece al periodo activo.")

    existente = (
        db.query(DocenteDisponibilidadORM)
        .filter(
            DocenteDisponibilidadORM.periodo_id == req.periodo_id,
            DocenteDisponibilidadORM.docente_id == req.docente_id,
            DocenteDisponibilidadORM.franja_id == req.franja_id,
        )
        .first()
    )
    if existente:
        db.delete(existente)
        db.commit()
        return {"mensaje": "Franja habilitada nuevamente para el docente.", "disponible": True}
    db.add(
        DocenteDisponibilidadORM(
            periodo_id=req.periodo_id,
            docente_id=req.docente_id,
            franja_id=req.franja_id,
            disponible=False,
            motivo=(req.motivo or "No disponible / Gestión").strip()[:120],
        )
    )
    db.commit()
    return {"mensaje": "Franja bloqueada (No disponible) para el docente.", "disponible": False}


@app.post("/api/v1/docentes/disponibilidad/lote")
def actualizar_disponibilidad_lote(
    req: LoteDisponibilidadRequest,
    user: UsuarioORM = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if user.rol == "DOCENTE" and req.docente_id != user.id:
        raise HTTPException(status_code=403, detail="Solo puedes modificar tu propia disponibilidad horaria.")
    obtener_periodo_editable(req.periodo_id, user.institucion_id, db)
    doc_obj = (
        db.query(UsuarioORM)
        .filter(UsuarioORM.id == req.docente_id, UsuarioORM.institucion_id == user.institucion_id)
        .first()
    )
    if not doc_obj:
        raise HTTPException(status_code=404, detail="Docente no encontrado en tu institución.")
    if not req.franjas_ids:
        raise HTTPException(status_code=400, detail="No se enviaron franjas para actualizar.")

    ids_unicos = list(dict.fromkeys(req.franjas_ids))
    franjas_validas = (
        db.query(FranjaHorariaORM)
        .filter(FranjaHorariaORM.periodo_id == req.periodo_id, FranjaHorariaORM.id.in_(ids_unicos))
        .count()
    )
    if franjas_validas != len(ids_unicos):
        raise HTTPException(status_code=400, detail="Una o más franjas seleccionadas no pertenecen a este periodo.")
    existentes = (
        db.query(DocenteDisponibilidadORM)
        .filter(
            DocenteDisponibilidadORM.periodo_id == req.periodo_id,
            DocenteDisponibilidadORM.docente_id == req.docente_id,
            DocenteDisponibilidadORM.franja_id.in_(ids_unicos),
        )
        .all()
    )
    mapa_existentes = {e.franja_id: e for e in existentes}

    if req.bloquear:
        motivo_limpio = (req.motivo or "No disponible / Gestión").strip()[:120]
        cambios = 0
        for fid in ids_unicos:
            if fid in mapa_existentes:
                mapa_existentes[fid].motivo = motivo_limpio
            else:
                db.add(
                    DocenteDisponibilidadORM(
                        periodo_id=req.periodo_id,
                        docente_id=req.docente_id,
                        franja_id=fid,
                        disponible=False,
                        motivo=motivo_limpio,
                    )
                )
                cambios += 1
        db.commit()
        return {"mensaje": f"Se bloquearon {len(ids_unicos)} franja(s) ({cambios} nueva(s))."}
    else:
        eliminados = len(existentes)
        for ex in existentes:
            db.delete(ex)
        db.commit()
        return {"mensaje": f"Se habilitaron nuevamente {eliminados} franja(s)."}


# ==============================================================================
# PARAMETRIZACIÓN ACADÉMICA (ADMIN Y COORDINADOR)
# ==============================================================================
@app.post("/api/v1/docentes")
def crear_docente(
    req: CrearDocenteRequest,
    user: UsuarioORM = Depends(require_roles("ADMIN", "COORDINADOR")),
    db: Session = Depends(get_db),
):
    ced = validar_cedula_ecuatoriana(req.cedula)
    nom = req.nombres.strip()
    if len(nom) < 5:
        raise HTTPException(status_code=400, detail="Ingresa nombres y apellidos completos (mínimo 5 caracteres).")
    mail = validar_correo(req.correo)
    if req.max_horas_docencia < 1 or req.max_horas_docencia > 40:
        raise HTTPException(status_code=400, detail="El tope de horas semanales debe estar entre 1 y 40.")
    if db.query(UsuarioORM).filter((UsuarioORM.cedula == ced) | (UsuarioORM.correo.ilike(mail))).first():
        raise HTTPException(status_code=400, detail="Ya existe un usuario registrado con esa cédula o correo.")

    clave_temp = generar_clave_temporal(ced)
    nuevo = UsuarioORM(
        institucion_id=user.institucion_id,
        cedula=ced,
        nombres=nom,
        correo=mail,
        password_hash=hash_password(clave_temp),
        rol="DOCENTE",
        titulo=(req.titulo or "Ing.").strip(),
        horas_contrato=40,
        max_horas_docencia=req.max_horas_docencia,
        carrera_id=req.carrera_id,
        debe_cambiar_clave=True,
        activo=True,
    )
    db.add(nuevo)
    db.commit()
    return {
        "mensaje": f"Docente {nom} registrado (tope {req.max_horas_docencia}h/sem). Clave temporal: {clave_temp}",
        "clave_temporal": clave_temp,
    }


@app.put("/api/v1/docentes/{docente_id}")
def actualizar_docente(
    docente_id: int,
    req: ActualizarDocenteRequest,
    user: UsuarioORM = Depends(require_roles("ADMIN", "COORDINADOR")),
    db: Session = Depends(get_db),
):
    doc = (
        db.query(UsuarioORM)
        .filter(
            UsuarioORM.id == docente_id,
            UsuarioORM.institucion_id == user.institucion_id,
            UsuarioORM.rol == "DOCENTE",
        )
        .first()
    )
    if not doc:
        raise HTTPException(status_code=404, detail="Docente no encontrado.")
    ced = validar_cedula_ecuatoriana(req.cedula)
    nom = req.nombres.strip()
    if len(nom) < 5:
        raise HTTPException(status_code=400, detail="Ingresa nombres y apellidos completos (mínimo 5 caracteres).")
    mail = validar_correo(req.correo)
    if req.max_horas_docencia < 1 or req.max_horas_docencia > 40:
        raise HTTPException(status_code=400, detail="El tope de horas semanales debe estar entre 1 y 40.")
    dup = (
        db.query(UsuarioORM)
        .filter(((UsuarioORM.cedula == ced) | (UsuarioORM.correo.ilike(mail))) & (UsuarioORM.id != docente_id))
        .first()
    )
    if dup:
        raise HTTPException(status_code=400, detail="Otro usuario ya tiene registrada esa cédula o correo.")

    # Validación cruzada: no permitir bajar tope debajo de horas ya asignadas en periodos abiertos
    periodos_abiertos = (
        db.query(PeriodoORM)
        .filter(PeriodoORM.institucion_id == user.institucion_id, PeriodoORM.estado != "CERRADO")
        .all()
    )
    for per in periodos_abiertos:
        cargas = (
            db.query(AsignacionAcademicaORM)
            .filter(AsignacionAcademicaORM.periodo_id == per.id, AsignacionAcademicaORM.docente_id == docente_id)
            .all()
        )
        horas_per = sum(c.asignatura.horas_semanales for c in cargas if c.asignatura)
        if req.max_horas_docencia < horas_per:
            raise HTTPException(
                status_code=400,
                detail=f"No puedes reducir el tope a {req.max_horas_docencia}h porque {doc.nombres} ya tiene {horas_per}h asignadas en el periodo {per.codigo}.",
            )

    doc.cedula = ced
    doc.nombres = nom
    doc.correo = mail
    doc.titulo = (req.titulo or "Ing.").strip()
    doc.max_horas_docencia = req.max_horas_docencia
    db.commit()
    return {"mensaje": f"Datos de {nom} actualizados."}


@app.delete("/api/v1/docentes/{docente_id}")
def eliminar_docente(
    docente_id: int,
    user: UsuarioORM = Depends(require_roles("ADMIN", "COORDINADOR")),
    db: Session = Depends(get_db),
):
    doc = (
        db.query(UsuarioORM)
        .filter(
            UsuarioORM.id == docente_id,
            UsuarioORM.institucion_id == user.institucion_id,
            UsuarioORM.rol == "DOCENTE",
        )
        .first()
    )
    if not doc:
        raise HTTPException(status_code=404, detail="Docente no encontrado.")
    if (
        db.query(AsignacionAcademicaORM).filter(AsignacionAcademicaORM.docente_id == docente_id).first()
        or db.query(BloqueHorarioORM).filter(BloqueHorarioORM.docente_id == docente_id).first()
    ):
        raise HTTPException(
            status_code=400,
            detail="No se puede eliminar este docente porque tiene cargas académicas o clases asignadas. Retira sus cargas primero.",
        )
    db.query(DocenteDisponibilidadORM).filter(DocenteDisponibilidadORM.docente_id == docente_id).delete()
    db.delete(doc)
    db.commit()
    return {"mensaje": f"Docente {doc.nombres} eliminado."}


@app.post("/api/v1/espacios")
def crear_espacio(
    req: CrearEspacioRequest,
    user: UsuarioORM = Depends(require_roles("ADMIN", "COORDINADOR")),
    db: Session = Depends(get_db),
):
    cod = req.codigo.strip()
    tipo = req.tipo.strip().upper()
    if not cod or len(cod) > 15:
        raise HTTPException(status_code=400, detail="El código del aula/laboratorio es obligatorio (máx. 15 caracteres).")
    if tipo not in ("AULA", "LABORATORIO"):
        raise HTTPException(status_code=400, detail="El tipo de espacio debe ser AULA o LABORATORIO.")
    if req.capacidad < 5 or req.capacidad > 200:
        raise HTTPException(status_code=400, detail="La capacidad del espacio debe estar entre 5 y 200 estudiantes.")
    if db.query(EspacioFisicoORM).filter(EspacioFisicoORM.codigo.ilike(cod)).first():
        raise HTTPException(status_code=400, detail="Ya existe un espacio físico con ese código.")
    db.add(
        EspacioFisicoORM(
            institucion_id=user.institucion_id,
            codigo=cod,
            tipo=tipo,
            capacidad=req.capacidad,
            tiene_proyector=True,
            recursos=(req.recursos or "Proyector, Pizarra").strip()[:200],
        )
    )
    db.commit()
    return {"mensaje": f"Espacio {cod} ({tipo}) creado."}


@app.put("/api/v1/espacios/{espacio_id}")
def actualizar_espacio(
    espacio_id: int,
    req: ActualizarEspacioRequest,
    user: UsuarioORM = Depends(require_roles("ADMIN", "COORDINADOR")),
    db: Session = Depends(get_db),
):
    esp = (
        db.query(EspacioFisicoORM)
        .filter(EspacioFisicoORM.id == espacio_id, EspacioFisicoORM.institucion_id == user.institucion_id)
        .first()
    )
    if not esp:
        raise HTTPException(status_code=404, detail="Espacio físico no encontrado.")
    cod = req.codigo.strip()
    tipo = req.tipo.strip().upper()
    if not cod or len(cod) > 15:
        raise HTTPException(status_code=400, detail="El código es obligatorio (máx. 15 caracteres).")
    if tipo not in ("AULA", "LABORATORIO"):
        raise HTTPException(status_code=400, detail="Tipo de espacio inválido.")
    if req.capacidad < 5 or req.capacidad > 200:
        raise HTTPException(status_code=400, detail="La capacidad debe estar entre 5 y 200 estudiantes.")
    dup = (
        db.query(EspacioFisicoORM)
        .filter(EspacioFisicoORM.codigo.ilike(cod), EspacioFisicoORM.id != espacio_id)
        .first()
    )
    if dup:
        raise HTTPException(status_code=400, detail="Ya existe otro espacio con ese código.")

    # Validación cruzada con clases programadas en periodos abiertos
    periodos_abiertos_ids = [
        p.id
        for p in db.query(PeriodoORM)
        .filter(PeriodoORM.institucion_id == user.institucion_id, PeriodoORM.estado != "CERRADO")
        .all()
    ]
    if periodos_abiertos_ids:
        bloques_esp = (
            db.query(BloqueHorarioORM)
            .filter(
                BloqueHorarioORM.espacio_id == espacio_id,
                BloqueHorarioORM.periodo_id.in_(periodos_abiertos_ids),
            )
            .all()
        )
        for b in bloques_esp:
            if tipo == "AULA" and b.asignacion and b.asignacion.asignatura.requiere_laboratorio:
                raise HTTPException(
                    status_code=400,
                    detail=f"No puedes cambiar '{esp.codigo}' a AULA porque tiene programada la materia de laboratorio '{b.asignacion.asignatura.nombre}'.",
                )
            if b.asignacion and b.asignacion.paralelo.num_estudiantes > req.capacidad:
                raise HTTPException(
                    status_code=400,
                    detail=f"Capacidad insuficiente ({req.capacidad}): el paralelo N{b.asignacion.paralelo.nivel}-{b.asignacion.paralelo.codigo} ({b.asignacion.paralelo.num_estudiantes} est.) tiene clases aquí.",
                )

    esp.codigo = cod
    esp.tipo = tipo
    esp.capacidad = req.capacidad
    esp.recursos = (req.recursos or "Proyector, Pizarra").strip()[:200]
    db.commit()
    return {"mensaje": f"Espacio {cod} actualizado."}


@app.delete("/api/v1/espacios/{espacio_id}")
def eliminar_espacio(
    espacio_id: int,
    user: UsuarioORM = Depends(require_roles("ADMIN", "COORDINADOR")),
    db: Session = Depends(get_db),
):
    esp = (
        db.query(EspacioFisicoORM)
        .filter(EspacioFisicoORM.id == espacio_id, EspacioFisicoORM.institucion_id == user.institucion_id)
        .first()
    )
    if not esp:
        raise HTTPException(status_code=404, detail="Espacio físico no encontrado.")
    if db.query(BloqueHorarioORM).filter(BloqueHorarioORM.espacio_id == espacio_id).first():
        raise HTTPException(status_code=400, detail="No puedes eliminar un espacio que actualmente tiene clases programadas en el tablero.")
    db.delete(esp)
    db.commit()
    return {"mensaje": f"Espacio {esp.codigo} eliminado."}


@app.post("/api/v1/paralelos")
def crear_paralelo(
    req: CrearParaleloRequest,
    user: UsuarioORM = Depends(require_roles("ADMIN", "COORDINADOR")),
    db: Session = Depends(get_db),
):
    obtener_periodo_editable(req.periodo_id, user.institucion_id, db)
    _validar_permiso_carrera(user, req.carrera_id, db)
    cod = req.codigo.strip().upper()
    jor = req.jornada.strip().upper()
    if not cod or len(cod) > 3:
        raise HTTPException(status_code=400, detail="El código de paralelo debe tener entre 1 y 3 caracteres (ej. A, B).")
    if req.nivel < 1 or req.nivel > 10:
        raise HTTPException(status_code=400, detail="El nivel académico debe estar entre 1 y 10.")
    if jor not in ("MATUTINA", "VESPERTINA"):
        raise HTTPException(status_code=400, detail="La jornada debe ser MATUTINA o VESPERTINA.")
    if req.num_estudiantes < 5 or req.num_estudiantes > 80:
        raise HTTPException(status_code=400, detail="El número de estudiantes debe estar entre 5 y 80.")
    existe_par = (
        db.query(ParaleloORM)
        .filter(
            ParaleloORM.periodo_id == req.periodo_id,
            ParaleloORM.carrera_id == req.carrera_id,
            ParaleloORM.nivel == req.nivel,
            ParaleloORM.codigo == cod,
            ParaleloORM.jornada == jor,
        )
        .first()
    )
    if existe_par:
        raise HTTPException(status_code=400, detail=f"Ya existe el paralelo Nivel {req.nivel}-{cod} ({jor}) en este periodo.")
    db.add(
        ParaleloORM(
            carrera_id=req.carrera_id,
            periodo_id=req.periodo_id,
            nivel=req.nivel,
            codigo=cod,
            jornada=jor,
            num_estudiantes=req.num_estudiantes,
        )
    )
    db.commit()
    return {"mensaje": f"Paralelo Nivel {req.nivel} - {cod} ({jor}) creado."}


@app.put("/api/v1/paralelos/{paralelo_id}")
def actualizar_paralelo(
    paralelo_id: int,
    req: ActualizarParaleloRequest,
    user: UsuarioORM = Depends(require_roles("ADMIN", "COORDINADOR")),
    db: Session = Depends(get_db),
):
    par = db.query(ParaleloORM).filter(ParaleloORM.id == paralelo_id).first()
    if not par:
        raise HTTPException(status_code=404, detail="Paralelo no encontrado.")
    obtener_periodo_editable(par.periodo_id, user.institucion_id, db)
    _validar_permiso_carrera(user, par.carrera_id, db)

    cod = req.codigo.strip().upper()
    jor = req.jornada.strip().upper()
    if not cod or len(cod) > 3:
        raise HTTPException(status_code=400, detail="El código debe tener entre 1 y 3 caracteres (ej. A, B).")
    if req.nivel < 1 or req.nivel > 10:
        raise HTTPException(status_code=400, detail="El nivel debe estar entre 1 y 10.")
    if req.num_estudiantes < 5 or req.num_estudiantes > 80:
        raise HTTPException(status_code=400, detail="El número de estudiantes debe estar entre 5 y 80.")
    if jor not in ("MATUTINA", "VESPERTINA"):
        raise HTTPException(status_code=400, detail="Jornada inválida.")

    dup = (
        db.query(ParaleloORM)
        .filter(
            ParaleloORM.periodo_id == par.periodo_id,
            ParaleloORM.carrera_id == par.carrera_id,
            ParaleloORM.nivel == req.nivel,
            ParaleloORM.codigo == cod,
            ParaleloORM.jornada == jor,
            ParaleloORM.id != paralelo_id,
        )
        .first()
    )
    if dup:
        raise HTTPException(status_code=400, detail=f"Ya existe el paralelo Nivel {req.nivel}-{cod} ({jor}) en este periodo.")

    cambio_jornada = par.jornada != jor
    bloques_par = db.query(BloqueHorarioORM).filter(BloqueHorarioORM.paralelo_id == paralelo_id).all()
    if not cambio_jornada:
        for b in bloques_par:
            if b.espacio and b.espacio.capacidad < req.num_estudiantes:
                raise HTTPException(
                    status_code=400,
                    detail=f"El aula/lab '{b.espacio.codigo}' (aforo {b.espacio.capacidad}) no soporta {req.num_estudiantes} estudiantes. Reubica esa clase primero.",
                )

    par.nivel = req.nivel
    par.codigo = cod
    par.jornada = jor
    par.num_estudiantes = req.num_estudiantes

    liberados = 0
    if cambio_jornada:
        liberados = len(bloques_par)
        for b in bloques_par:
            db.delete(b)
    db.commit()

    aviso = f" Se liberaron {liberados} bloque(s) de la jornada anterior para regenerar." if liberados else ""
    return {"mensaje": f"Paralelo Nivel {req.nivel}-{cod} actualizado.{aviso}"}


@app.delete("/api/v1/paralelos/{paralelo_id}")
def eliminar_paralelo(
    paralelo_id: int,
    user: UsuarioORM = Depends(require_roles("ADMIN", "COORDINADOR")),
    db: Session = Depends(get_db),
):
    par = db.query(ParaleloORM).filter(ParaleloORM.id == paralelo_id).first()
    if not par:
        raise HTTPException(status_code=404, detail="Paralelo no encontrado.")
    obtener_periodo_editable(par.periodo_id, user.institucion_id, db)
    _validar_permiso_carrera(user, par.carrera_id, db)
    if (
        db.query(AsignacionAcademicaORM).filter(AsignacionAcademicaORM.paralelo_id == paralelo_id).first()
        or db.query(BloqueHorarioORM).filter(BloqueHorarioORM.paralelo_id == paralelo_id).first()
    ):
        raise HTTPException(status_code=400, detail="Retira primero las cargas académicas asociadas a este paralelo antes de eliminarlo.")
    db.delete(par)
    db.commit()
    return {"mensaje": f"Paralelo Nivel {par.nivel}-{par.codigo} eliminado."}


@app.post("/api/v1/asignaturas")
def crear_asignatura(
    req: CrearAsignaturaRequest,
    user: UsuarioORM = Depends(require_roles("ADMIN", "COORDINADOR")),
    db: Session = Depends(get_db),
):
    carrera = (
        db.query(CarreraORM)
        .filter(CarreraORM.id == req.carrera_id, CarreraORM.institucion_id == user.institucion_id)
        .first()
    )
    if not carrera:
        raise HTTPException(status_code=404, detail="Carrera no encontrada en tu institución.")
    _validar_permiso_carrera(user, req.carrera_id, db)
    cod = req.codigo.strip().upper()
    nom = req.nombre.strip()
    if not cod or len(cod) > 15 or len(nom) < 3:
        raise HTTPException(status_code=400, detail="Código (máx. 15) y nombre de asignatura (mín. 3) son obligatorios.")
    if req.nivel < 1 or req.nivel > 10:
        raise HTTPException(status_code=400, detail="El nivel debe estar entre 1 y 10.")
    if req.horas_semanales < 2 or req.horas_semanales > 20 or req.horas_semanales % 2 != 0:
        raise HTTPException(status_code=400, detail="Las horas semanales deben ser un número par entre 2 y 20 (bloques de 2h).")
    existe_asig = (
        db.query(AsignaturaORM)
        .filter(
            AsignaturaORM.carrera_id == req.carrera_id,
            (AsignaturaORM.codigo == cod) | (AsignaturaORM.nombre.ilike(nom)),
        )
        .first()
    )
    if existe_asig:
        raise HTTPException(status_code=400, detail="Ya existe una asignatura con ese código o nombre en esta carrera.")
    db.add(
        AsignaturaORM(
            carrera_id=req.carrera_id,
            nivel=req.nivel,
            codigo=cod,
            nombre=nom,
            horas_semanales=req.horas_semanales,
            requiere_laboratorio=req.requiere_laboratorio,
        )
    )
    db.commit()
    return {"mensaje": f"Asignatura {nom} registrada."}


@app.put("/api/v1/asignaturas/{asignatura_id}")
def actualizar_asignatura(
    asignatura_id: int,
    req: ActualizarAsignaturaRequest,
    user: UsuarioORM = Depends(require_roles("ADMIN", "COORDINADOR")),
    db: Session = Depends(get_db),
):
    asig = db.query(AsignaturaORM).filter(AsignaturaORM.id == asignatura_id).first()
    if not asig:
        raise HTTPException(status_code=404, detail="Asignatura no encontrada.")
    _validar_permiso_carrera(user, asig.carrera_id, db)
    cod = req.codigo.strip().upper()
    nom = req.nombre.strip()
    if not cod or len(cod) > 15 or len(nom) < 3:
        raise HTTPException(status_code=400, detail="Código y nombre de materia son obligatorios.")
    if req.nivel < 1 or req.nivel > 10:
        raise HTTPException(status_code=400, detail="El nivel debe estar entre 1 y 10.")
    if req.horas_semanales < 2 or req.horas_semanales > 20 or req.horas_semanales % 2 != 0:
        raise HTTPException(status_code=400, detail="Las horas semanales deben ser un número par entre 2 y 20 (bloques de 2h).")
    dup = (
        db.query(AsignaturaORM)
        .filter(
            AsignaturaORM.carrera_id == asig.carrera_id,
            (AsignaturaORM.codigo == cod) | (AsignaturaORM.nombre.ilike(nom)),
            AsignaturaORM.id != asignatura_id,
        )
        .first()
    )
    if dup:
        raise HTTPException(status_code=400, detail="Ya existe otra asignatura con ese código o nombre en esta carrera.")

    # Validación cruzada: si aumentan horas semanales, validar topes docentes en periodos abiertos
    delta = req.horas_semanales - asig.horas_semanales
    if delta > 0:
        periodos_abiertos = (
            db.query(PeriodoORM)
            .filter(PeriodoORM.institucion_id == user.institucion_id, PeriodoORM.estado != "CERRADO")
            .all()
        )
        for per in periodos_abiertos:
            cargas_asig = (
                db.query(AsignacionAcademicaORM)
                .filter(
                    AsignacionAcademicaORM.periodo_id == per.id,
                    AsignacionAcademicaORM.asignatura_id == asignatura_id,
                )
                .all()
            )
            docentes_afectados = {}
            for ca in cargas_asig:
                docentes_afectados[ca.docente_id] = docentes_afectados.get(ca.docente_id, 0) + delta
            for did, extra_h in docentes_afectados.items():
                doc = db.query(UsuarioORM).filter(UsuarioORM.id == did).first()
                todas_doc = (
                    db.query(AsignacionAcademicaORM)
                    .filter(AsignacionAcademicaORM.periodo_id == per.id, AsignacionAcademicaORM.docente_id == did)
                    .all()
                )
                total_nuevo = sum(c.asignatura.horas_semanales for c in todas_doc if c.asignatura) + extra_h
                if doc and total_nuevo > doc.max_horas_docencia:
                    raise HTTPException(
                        status_code=400,
                        detail=f"No se puede subir a {req.horas_semanales}h: {doc.nombres} alcanzaría {total_nuevo}h en el periodo {per.codigo} (tope {doc.max_horas_docencia}h).",
                    )

    asig.nivel = req.nivel
    asig.codigo = cod
    asig.nombre = nom
    asig.horas_semanales = req.horas_semanales
    asig.requiere_laboratorio = req.requiere_laboratorio
    db.commit()
    return {"mensaje": f"Asignatura {nom} actualizada."}


@app.delete("/api/v1/asignaturas/{asignatura_id}")
def eliminar_asignatura(
    asignatura_id: int,
    user: UsuarioORM = Depends(require_roles("ADMIN", "COORDINADOR")),
    db: Session = Depends(get_db),
):
    asig = db.query(AsignaturaORM).filter(AsignaturaORM.id == asignatura_id).first()
    if not asig:
        raise HTTPException(status_code=404, detail="Asignatura no encontrada.")
    _validar_permiso_carrera(user, asig.carrera_id, db)
    if db.query(AsignacionAcademicaORM).filter(AsignacionAcademicaORM.asignatura_id == asignatura_id).first():
        raise HTTPException(status_code=400, detail="No puedes eliminar una asignatura que ya está vinculada a una carga académica.")
    db.delete(asig)
    db.commit()
    return {"mensaje": f"Asignatura {asig.nombre} eliminada."}


@app.post("/api/v1/asignaciones")
def crear_asignacion(
    req: CrearAsignacionRequest,
    user: UsuarioORM = Depends(require_roles("ADMIN", "COORDINADOR")),
    db: Session = Depends(get_db),
):
    obtener_periodo_editable(req.periodo_id, user.institucion_id, db)
    existe_carga = (
        db.query(AsignacionAcademicaORM)
        .filter(
            AsignacionAcademicaORM.periodo_id == req.periodo_id,
            AsignacionAcademicaORM.paralelo_id == req.paralelo_id,
            AsignacionAcademicaORM.asignatura_id == req.asignatura_id,
        )
        .first()
    )
    if existe_carga:
        raise HTTPException(status_code=400, detail="Esta asignatura ya está asignada a este paralelo en el periodo actual.")
    docente = (
        db.query(UsuarioORM)
        .filter(UsuarioORM.id == req.docente_id, UsuarioORM.institucion_id == user.institucion_id)
        .first()
    )
    asig = db.query(AsignaturaORM).filter(AsignaturaORM.id == req.asignatura_id).first()
    if not docente or not asig:
        raise HTTPException(status_code=404, detail="Docente o asignatura no encontrados.")
    _validar_permiso_carrera(user, asig.carrera_id, db)
    cargas_doc = (
        db.query(AsignacionAcademicaORM)
        .filter(AsignacionAcademicaORM.periodo_id == req.periodo_id, AsignacionAcademicaORM.docente_id == req.docente_id)
        .all()
    )
    horas_actuales = sum(c.asignatura.horas_semanales for c in cargas_doc if c.asignatura)
    if horas_actuales + asig.horas_semanales > docente.max_horas_docencia:
        raise HTTPException(
            status_code=400,
            detail=f"Tope excedido: {docente.nombres} ya tiene {horas_actuales}h y esta materia suma {asig.horas_semanales}h (máximo {docente.max_horas_docencia}h).",
        )
    db.add(
        AsignacionAcademicaORM(
            periodo_id=req.periodo_id,
            paralelo_id=req.paralelo_id,
            asignatura_id=req.asignatura_id,
            docente_id=req.docente_id,
        )
    )
    db.commit()
    return {"mensaje": "Carga académica asignada al paralelo."}


@app.patch("/api/v1/asignaciones/{asignacion_id}")
def reasignar_docente_carga(
    asignacion_id: int,
    req: ReasignarDocenteCargaRequest,
    user: UsuarioORM = Depends(require_roles("ADMIN", "COORDINADOR")),
    db: Session = Depends(get_db),
):
    asig = db.query(AsignacionAcademicaORM).filter(AsignacionAcademicaORM.id == asignacion_id).first()
    if not asig:
        raise HTTPException(status_code=404, detail="Carga académica no encontrada.")
    obtener_periodo_editable(asig.periodo_id, user.institucion_id, db)
    _validar_permiso_carrera(user, asig.paralelo.carrera_id, db)

    nuevo_doc = (
        db.query(UsuarioORM)
        .filter(
            UsuarioORM.id == req.docente_id,
            UsuarioORM.institucion_id == user.institucion_id,
            UsuarioORM.rol == "DOCENTE",
        )
        .first()
    )
    if not nuevo_doc:
        raise HTTPException(status_code=404, detail="Docente destino no encontrado.")
    if asig.docente_id == nuevo_doc.id:
        return {"mensaje": "La carga ya pertenece al docente seleccionado."}

    cargas_doc = (
        db.query(AsignacionAcademicaORM)
        .filter(
            AsignacionAcademicaORM.periodo_id == asig.periodo_id,
            AsignacionAcademicaORM.docente_id == nuevo_doc.id,
        )
        .all()
    )
    horas_actuales = sum(c.asignatura.horas_semanales for c in cargas_doc if c.asignatura)
    if horas_actuales + asig.asignatura.horas_semanales > nuevo_doc.max_horas_docencia:
        raise HTTPException(
            status_code=400,
            detail=f"Tope excedido: {nuevo_doc.nombres} ya tiene {horas_actuales}h y esta materia suma {asig.asignatura.horas_semanales}h (máximo {nuevo_doc.max_horas_docencia}h).",
        )

    bloques_asig = db.query(BloqueHorarioORM).filter(BloqueHorarioORM.asignacion_id == asignacion_id).all()
    ocupadas_doc = {
        b.franja_id
        for b in db.query(BloqueHorarioORM)
        .filter(BloqueHorarioORM.periodo_id == asig.periodo_id, BloqueHorarioORM.docente_id == nuevo_doc.id)
        .all()
    }
    indisp_doc = {
        i.franja_id
        for i in db.query(DocenteDisponibilidadORM)
        .filter(
            DocenteDisponibilidadORM.periodo_id == asig.periodo_id,
            DocenteDisponibilidadORM.docente_id == nuevo_doc.id,
            DocenteDisponibilidadORM.disponible == False,  # noqa: E712
        )
        .all()
    }

    asig.docente_id = nuevo_doc.id
    liberados = 0
    for b in bloques_asig:
        if b.franja_id in ocupadas_doc or b.franja_id in indisp_doc:
            db.delete(b)
            liberados += 1
        else:
            b.docente_id = nuevo_doc.id
    db.commit()

    aviso = (
        f" Se liberaron {liberados} bloque(s) por cruce/disponibilidad; regenera el horario para reubicarlos."
        if liberados
        else ""
    )
    return {"mensaje": f"Docente reasignado a {nuevo_doc.nombres}.{aviso}"}


@app.delete("/api/v1/asignaciones/{asignacion_id}")
def eliminar_asignacion(
    asignacion_id: int,
    user: UsuarioORM = Depends(require_roles("ADMIN", "COORDINADOR")),
    db: Session = Depends(get_db),
):
    asig = db.query(AsignacionAcademicaORM).filter(AsignacionAcademicaORM.id == asignacion_id).first()
    if not asig:
        raise HTTPException(status_code=404, detail="Carga académica no encontrada.")
    obtener_periodo_editable(asig.periodo_id, user.institucion_id, db)
    _validar_permiso_carrera(user, asig.paralelo.carrera_id, db)
    db.query(BloqueHorarioORM).filter(BloqueHorarioORM.asignacion_id == asignacion_id).delete()
    db.delete(asig)
    db.commit()
    return {"mensaje": "Carga académica y sus bloques asociados eliminados."}


# ==============================================================================
# EXCEL ADAPTER (IMPORTACIÓN + EXPORTACIÓN SICSE WHITE-LABEL)
# ==============================================================================
@app.get("/api/v1/excel/plantilla")
def descargar_plantilla_excel():
    stream = ExcelSighaAdapter.generar_plantilla_excel()
    return StreamingResponse(
        stream,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": "attachment; filename=plantilla_carga_sigha.xlsx"},
    )


@app.post("/api/v1/excel/importar/{periodo_id}")
async def importar_excel(
    periodo_id: int,
    carrera_id: Optional[int] = None,
    archivo: UploadFile = File(...),
    user: UsuarioORM = Depends(require_roles("ADMIN", "COORDINADOR")),
    db: Session = Depends(get_db),
):
    obtener_periodo_editable(periodo_id, user.institucion_id, db)
    permitidas = _carreras_permitidas_coordinador(user, db)
    carrera_objetivo = carrera_id
    if carrera_objetivo is not None:
        _validar_permiso_carrera(user, carrera_objetivo, db)
    elif permitidas is not None:
        if not permitidas:
            raise HTTPException(status_code=403, detail="No tienes carreras asignadas para importar datos.")
        carrera_objetivo = sorted(permitidas)[0]

    if not archivo.filename or not archivo.filename.lower().endswith(".xlsx"):
        raise HTTPException(status_code=400, detail="El archivo debe ser formato .xlsx")
    contenido = await archivo.read()
    try:
        creados, asignaciones, advertencias = ExcelSighaAdapter.importar_desde_excel(
            contenido, periodo_id, db, carrera_id=carrera_objetivo
        )
        resumen = f"Importación completada: {creados} registros base y {asignaciones} cargas académicas importadas."
        if advertencias:
            resumen += f" ({len(advertencias)} fila(s) omitida(s) por validación: {advertencias[0]})"
        return {"mensaje": resumen, "advertencias": advertencias}
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Error leyendo el Excel: {str(e)}")


@app.get("/api/v1/excel/exportar/{periodo_id}")
def exportar_horarios_excel(periodo_id: int, docente_id: int | None = None, db: Session = Depends(get_db)):
    repo = RepositorioHorariosSQL(db)
    periodo = repo.obtener_periodo(periodo_id)
    if not periodo:
        raise HTTPException(status_code=404, detail="Periodo no encontrado.")
    bloques = [b for b in repo.listar_bloques_periodo(periodo_id) if docente_id is None or b.asignacion.docente.id == docente_id]
    inst_id = repo.obtener_institucion_id_periodo(periodo_id)
    inst = db.query(InstitucionORM).filter(InstitucionORM.id == inst_id).first() if inst_id else None
    siglas = inst.siglas if inst else "SIGHA"
    stream = ExcelSighaAdapter.exportar_horarios_excel(
        periodo.codigo,
        bloques,
        institucion_nombre=inst.nombre if inst else "SIGHA Platform",
        institucion_siglas=siglas,
        color_primario=inst.color_primario if inst else "#0F172A",
    )
    return StreamingResponse(
        stream,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f"attachment; filename=horarios_{siglas}_{periodo.codigo}.xlsx"},
    )


# ==============================================================================
# HORARIOS, GENERACIÓN CP-SAT, CANDADOS Y DRAG & DROP
# ==============================================================================
@app.get("/api/v1/horarios/{periodo_id}")
def listar_horarios(periodo_id: int, db: Session = Depends(get_db)):
    bloques = db.query(BloqueHorarioORM).filter(BloqueHorarioORM.periodo_id == periodo_id).all()
    return [
        {
            "id": b.id,
            "periodo_id": b.periodo_id,
            "asignacion_id": b.asignacion_id,
            "carrera_codigo": b.asignacion.paralelo.carrera.codigo if b.asignacion.paralelo.carrera else "TI",
            "nivel": b.asignacion.paralelo.nivel,
            "paralelo_id": b.paralelo_id,
            "paralelo_codigo": b.asignacion.paralelo.codigo,
            "jornada": b.franja.jornada,
            "asignatura_codigo": b.asignacion.asignatura.codigo,
            "asignatura_nombre": b.asignacion.asignatura.nombre,
            "requiere_laboratorio": b.asignacion.asignatura.requiere_laboratorio,
            "docente_id": b.docente_id,
            "docente_nombre": b.asignacion.docente.nombres,
            "espacio_id": b.espacio_id,
            "espacio_codigo": b.espacio.codigo if b.espacio else "VIRTUAL",
            "espacio_tipo": b.espacio.tipo if b.espacio else "VIRTUAL",
            "franja_id": b.franja_id,
            "dia_semana": b.franja.dia_semana,
            "hora_inicio": b.franja.hora_inicio,
            "hora_fin": b.franja.hora_fin,
            "fijado_manualmente": b.fijado_manualmente,
        }
        for b in bloques
    ]


@app.post("/api/v1/horarios/generar")
def generar_horarios(
    req: GenerarRequest,
    user: UsuarioORM = Depends(require_roles("ADMIN", "COORDINADOR")),
    db: Session = Depends(get_db),
):
    obtener_periodo_editable(req.periodo_id, user.institucion_id, db)
    repo = RepositorioHorariosSQL(db)
    periodo = repo.obtener_periodo(req.periodo_id)
    if not periodo:
        raise HTTPException(status_code=404, detail="Periodo académico no encontrado.")

    facade = SighaSchedulingFactory.crear_facade(db)
    try:
        generados = facade.generar_horarios_automaticos(
            periodo=periodo,
            todas_asignaciones=repo.listar_asignaciones(req.periodo_id),
            franjas=repo.listar_franjas(req.periodo_id),
            espacios=repo.listar_espacios(institucion_id=user.institucion_id),
            nivel_objetivo=req.nivel,
        )
        return {"mensaje": f"Se generaron {len(generados)} bloques sin cruces.", "total": len(generados)}
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@app.post("/api/v1/horarios/manual")
def asignar_manual(
    req: AsignarManualRequest,
    user: UsuarioORM = Depends(require_roles("ADMIN", "COORDINADOR")),
    db: Session = Depends(get_db),
):
    obtener_periodo_editable(req.periodo_id, user.institucion_id, db)
    repo = RepositorioHorariosSQL(db)
    periodo = repo.obtener_periodo(req.periodo_id)
    if not periodo:
        raise HTTPException(status_code=404, detail="Periodo no encontrado.")

    asig_orm = db.query(AsignacionAcademicaORM).filter(AsignacionAcademicaORM.id == req.asignacion_id).first()
    franja_orm = db.query(FranjaHorariaORM).filter(FranjaHorariaORM.id == req.franja_id).first()
    espacio_orm = (
        db.query(EspacioFisicoORM).filter(EspacioFisicoORM.id == req.espacio_id).first()
        if req.espacio_id
        else None
    )
    if not asig_orm or not franja_orm:
        raise HTTPException(status_code=404, detail="Asignación o franja inválida.")
    _validar_permiso_carrera(user, asig_orm.paralelo.carrera_id, db)

    facade = SighaSchedulingFactory.crear_facade(db)
    try:
        bloque = facade.asignar_bloque_manual(
            periodo=periodo,
            asignacion=repo.map_asignacion(asig_orm),
            franja=repo._map_franja(franja_orm),
            espacio=repo._map_espacio(espacio_orm),
            fijado=req.fijado_manualmente,
        )
        return {"mensaje": "Bloque fijado correctamente.", "id": bloque.id}
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@app.put("/api/v1/horarios/{bloque_id}/mover")
def mover_bloque_drag_drop(
    bloque_id: int,
    req: MoverBloqueRequest,
    user: UsuarioORM = Depends(require_roles("ADMIN", "COORDINADOR")),
    db: Session = Depends(get_db),
):
    bloque_orm = db.query(BloqueHorarioORM).filter(BloqueHorarioORM.id == bloque_id).first()
    if not bloque_orm:
        raise HTTPException(status_code=404, detail="Bloque no encontrado.")
    obtener_periodo_editable(bloque_orm.periodo_id, user.institucion_id, db)
    _validar_permiso_carrera(user, bloque_orm.asignacion.paralelo.carrera_id, db)

    repo = RepositorioHorariosSQL(db)
    periodo = repo.obtener_periodo(bloque_orm.periodo_id)
    nueva_franja_orm = db.query(FranjaHorariaORM).filter(FranjaHorariaORM.id == req.nueva_franja_id).first()
    espacio_id = req.nuevo_espacio_id if req.nuevo_espacio_id is not None else bloque_orm.espacio_id
    nuevo_espacio_orm = (
        db.query(EspacioFisicoORM).filter(EspacioFisicoORM.id == espacio_id).first()
        if espacio_id
        else None
    )
    if not nueva_franja_orm:
        raise HTTPException(status_code=404, detail="Franja destino no válida.")

    try:
        from app.application.validators.cadena import ContextoValidacion, construir_cadena_validacion
        from app.domain.entities.modelos import BloqueHorario

        existentes = [b for b in repo.listar_bloques_periodo(periodo.id) if b.id != bloque_id]
        candidato = BloqueHorario(
            id=bloque_id,
            periodo_id=periodo.id,
            asignacion=repo.map_asignacion(bloque_orm.asignacion),
            franja=repo._map_franja(nueva_franja_orm),
            espacio=repo._map_espacio(nuevo_espacio_orm),
            fijado_manualmente=True,
        )
        ctx = ContextoValidacion(periodo, candidato, existentes, repo.listar_indisponibilidades(periodo.id))
        construir_cadena_validacion().validar(ctx)

        bloque_orm.franja_id = nueva_franja_orm.id
        bloque_orm.espacio_id = nuevo_espacio_orm.id if nuevo_espacio_orm else None
        bloque_orm.fijado_manualmente = True
        db.commit()
        return {"mensaje": "Bloque movido y fijado con candado sin cruces."}
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@app.patch("/api/v1/horarios/{bloque_id}/candado")
def toggle_candado_bloque(
    bloque_id: int,
    user: UsuarioORM = Depends(require_roles("ADMIN", "COORDINADOR")),
    db: Session = Depends(get_db),
):
    bloque = db.query(BloqueHorarioORM).filter(BloqueHorarioORM.id == bloque_id).first()
    if not bloque:
        raise HTTPException(status_code=404, detail="Bloque no encontrado.")
    obtener_periodo_editable(bloque.periodo_id, user.institucion_id, db)
    _validar_permiso_carrera(user, bloque.asignacion.paralelo.carrera_id, db)
    bloque.fijado_manualmente = not bloque.fijado_manualmente
    db.commit()
    estado = "fijado con candado" if bloque.fijado_manualmente else "liberado para autogeneración"
    return {"mensaje": f"Bloque {estado}.", "fijado_manualmente": bloque.fijado_manualmente}


@app.delete("/api/v1/horarios/{bloque_id}")
def eliminar_bloque(
    bloque_id: int,
    user: UsuarioORM = Depends(require_roles("ADMIN", "COORDINADOR")),
    db: Session = Depends(get_db),
):
    bloque = db.query(BloqueHorarioORM).filter(BloqueHorarioORM.id == bloque_id).first()
    if not bloque:
        raise HTTPException(status_code=404, detail="Bloque no encontrado.")
    obtener_periodo_editable(bloque.periodo_id, user.institucion_id, db)
    _validar_permiso_carrera(user, bloque.asignacion.paralelo.carrera_id, db)
    db.delete(bloque)
    db.commit()
    return {"mensaje": "Bloque eliminado."}


@app.delete("/api/v1/horarios/periodo/{periodo_id}/no-fijos")
def limpiar_bloques_no_fijados(
    periodo_id: int,
    nivel: Optional[int] = None,
    user: UsuarioORM = Depends(require_roles("ADMIN", "COORDINADOR")),
    db: Session = Depends(get_db),
):
    obtener_periodo_editable(periodo_id, user.institucion_id, db)
    repo = RepositorioHorariosSQL(db)
    antes = db.query(BloqueHorarioORM).filter(BloqueHorarioORM.periodo_id == periodo_id).count()
    repo.eliminar_bloques_no_fijos(periodo_id, nivel=nivel)
    despues = db.query(BloqueHorarioORM).filter(BloqueHorarioORM.periodo_id == periodo_id).count()
    eliminados = max(0, antes - despues)
    return {
        "mensaje": f"Se limpiaron {eliminados} bloque(s) sin candado. Se conservaron {despues} bloque(s) fijado(s).",
        "eliminados": eliminados,
    }
