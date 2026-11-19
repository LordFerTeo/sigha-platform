from typing import List, Optional
from fastapi import Depends, FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.application.facades.sigha_facade import SighaSchedulingFacade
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
    ParaleloORM,
    PeriodoORM,
    UsuarioORM,
)
from app.infrastructure.database.repositorio_sql import RepositorioHorariosSQL
from app.infrastructure.database.seed import poblar_datos_iniciales

app = FastAPI(title="SIGHA API - Sistema de Gestión de Horarios Académicos", version="2.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("startup")
def startup_event():
    poblar_datos_iniciales()


# --- Esquemas Pydantic ---
class LoginRequest(BaseModel):
    correo: str
    password: str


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
    carrera_id: int = 1


class CrearEspacioRequest(BaseModel):
    codigo: str
    tipo: str
    capacidad: int = 35


class CrearParaleloRequest(BaseModel):
    periodo_id: int
    carrera_id: int = 1
    nivel: int
    codigo: str
    jornada: str
    num_estudiantes: int = 30


class CrearAsignaturaRequest(BaseModel):
    carrera_id: int = 1
    nivel: int
    codigo: str
    nombre: str
    horas_semanales: int = 4
    requiere_laboratorio: bool = False


class CrearAsignacionRequest(BaseModel):
    periodo_id: int
    paralelo_id: int
    asignatura_id: int
    docente_id: int


class CrearCarreraRequest(BaseModel):
    codigo: str
    nombre: str


class CrearCoordinadorRequest(BaseModel):
    cedula: str
    nombres: str
    correo: str
    carreras_ids: List[int]


class CambiarEstadoPeriodoRequest(BaseModel):
    estado: str  # PLANIFICACION | ACTIVO | CERRADO


class ToggleDisponibilidadRequest(BaseModel):
    periodo_id: int
    docente_id: int
    franja_id: int
    motivo: str = "No disponible / Gestión"


# --- Autenticación ---
@app.post("/api/v1/login")
def login(datos: LoginRequest, db: Session = Depends(get_db)):
    user = (
        db.query(UsuarioORM)
        .filter(UsuarioORM.correo == datos.correo, UsuarioORM.password_hash == datos.password)
        .first()
    )
    if not user:
        raise HTTPException(status_code=401, detail="Credenciales incorrectas.")
    carreras_asignadas = [
        {"id": cc.carrera.id, "codigo": cc.carrera.codigo, "nombre": cc.carrera.nombre}
        for cc in db.query(CoordinadorCarreraORM).filter(CoordinadorCarreraORM.usuario_id == user.id).all()
    ]
    return {
        "id": user.id,
        "nombres": user.nombres,
        "correo": user.correo,
        "rol": user.rol,
        "carrera_id": user.carrera_id,
        "carreras": carreras_asignadas,
    }


# --- Catálogo General ---
@app.get("/api/v1/catalogo/{periodo_id}")
def obtener_catalogo(periodo_id: int, db: Session = Depends(get_db)):
    periodos = db.query(PeriodoORM).all()
    carreras = db.query(CarreraORM).all()
    paralelos = db.query(ParaleloORM).filter(ParaleloORM.periodo_id == periodo_id).all()
    asignaturas = db.query(AsignaturaORM).all()
    docentes = db.query(UsuarioORM).filter(UsuarioORM.rol == "DOCENTE").all()
    coordinadores = db.query(UsuarioORM).filter(UsuarioORM.rol == "COORDINADOR").all()
    espacios = db.query(EspacioFisicoORM).all()
    franjas = db.query(FranjaHorariaORM).filter(FranjaHorariaORM.periodo_id == periodo_id).all()
    asignaciones = db.query(AsignacionAcademicaORM).filter(AsignacionAcademicaORM.periodo_id == periodo_id).all()
    indisponibilidades = (
        db.query(DocenteDisponibilidadORM)
        .filter(
            DocenteDisponibilidadORM.periodo_id == periodo_id,
            DocenteDisponibilidadORM.disponible == False,  # noqa: E712
        )
        .all()
    )

    return {
        "periodos": [{"id": p.id, "codigo": p.codigo, "estado": p.estado} for p in periodos],
        "carreras": [{"id": c.id, "codigo": c.codigo, "nombre": c.nombre} for c in carreras],
        "coordinadores": [
            {
                "id": c.id,
                "cedula": c.cedula,
                "nombres": c.nombres,
                "correo": c.correo,
                "carreras": [
                    cc.carrera.codigo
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
                "titulo": d.titulo,
                "horas_contrato": d.horas_contrato,
                "max_horas_docencia": d.max_horas_docencia,
            }
            for d in docentes
        ],
        "espacios": [
            {"id": e.id, "codigo": e.codigo, "tipo": e.tipo, "capacidad": e.capacidad}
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
                "asignatura_nombre": asig.asignatura.nombre,
                "horas_semanales": asig.asignatura.horas_semanales,
                "requiere_laboratorio": asig.asignatura.requiere_laboratorio,
                "docente_id": asig.docente_id,
                "docente_nombre": asig.docente.nombres,
            }
            for asig in asignaciones
        ],
    }


# --- Endpoints de Administración Multi-Carrera ---
@app.post("/api/v1/admin/carreras")
def crear_carrera(req: CrearCarreraRequest, db: Session = Depends(get_db)):
    cod = req.codigo.strip().upper()
    nom = req.nombre.strip()
    if not cod or not nom:
        raise HTTPException(status_code=400, detail="El código y nombre de la carrera son obligatorios.")
    if db.query(CarreraORM).filter((CarreraORM.codigo == cod) | (CarreraORM.nombre.ilike(nom))).first():
        raise HTTPException(status_code=400, detail="Ya existe una carrera con ese código o nombre.")
    nueva = CarreraORM(codigo=cod, nombre=nom)
    db.add(nueva)
    db.commit()
    return {"mensaje": f"Carrera {nom} ({cod}) creada."}


@app.post("/api/v1/admin/coordinadores")
def crear_coordinador(req: CrearCoordinadorRequest, db: Session = Depends(get_db)):
    if db.query(UsuarioORM).filter((UsuarioORM.cedula == req.cedula) | (UsuarioORM.correo == req.correo)).first():
        raise HTTPException(status_code=400, detail="Ya existe un usuario con esa cédula o correo.")
    coord = UsuarioORM(
        cedula=req.cedula,
        nombres=req.nombres,
        correo=req.correo,
        password_hash="coord123",
        rol="COORDINADOR",
        carrera_id=req.carreras_ids[0] if req.carreras_ids else None,
    )
    db.add(coord)
    db.flush()
    for cid in req.carreras_ids:
        db.add(CoordinadorCarreraORM(usuario_id=coord.id, carrera_id=cid))
    db.commit()
    return {"mensaje": f"Coordinador {req.nombres} creado con {len(req.carreras_ids)} carrera(s) asignada(s)."}


@app.patch("/api/v1/admin/periodos/{periodo_id}")
def cambiar_estado_periodo(periodo_id: int, req: CambiarEstadoPeriodoRequest, db: Session = Depends(get_db)):
    p = db.query(PeriodoORM).filter(PeriodoORM.id == periodo_id).first()
    if not p:
        raise HTTPException(status_code=404, detail="Periodo no encontrado.")
    estado_nuevo = req.estado.upper()
    if estado_nuevo not in ("PLANIFICACION", "ACTIVO", "CERRADO"):
        raise HTTPException(status_code=400, detail="Estado inválido.")
    p.estado = estado_nuevo
    db.commit()
    return {"mensaje": f"Periodo {p.codigo} actualizado a estado {estado_nuevo}."}


# --- Disponibilidad Horaria por Docente ---
@app.post("/api/v1/docentes/disponibilidad/toggle")
def toggle_disponibilidad(req: ToggleDisponibilidadRequest, db: Session = Depends(get_db)):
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
    else:
        db.add(
            DocenteDisponibilidadORM(
                periodo_id=req.periodo_id,
                docente_id=req.docente_id,
                franja_id=req.franja_id,
                disponible=False,
                motivo=req.motivo,
            )
        )
        db.commit()
        return {"mensaje": "Franja bloqueada (No disponible) para el docente.", "disponible": False}


# --- Parametrización Académica ---
@app.post("/api/v1/docentes")
def crear_docente(req: CrearDocenteRequest, db: Session = Depends(get_db)):
    if req.max_horas_docencia < 1 or req.max_horas_docencia > 40:
        raise HTTPException(status_code=400, detail="El tope de horas semanales debe estar entre 1 y 40.")
    if db.query(UsuarioORM).filter((UsuarioORM.cedula == req.cedula.strip()) | (UsuarioORM.correo == req.correo.strip())).first():
        raise HTTPException(status_code=400, detail="Ya existe un docente con esa cédula o correo.")
    nuevo = UsuarioORM(
        cedula=req.cedula.strip(),
        nombres=req.nombres.strip(),
        correo=req.correo.strip(),
        password_hash="doc123",
        rol="DOCENTE",
        titulo=req.titulo.strip(),
        horas_contrato=40,
        max_horas_docencia=req.max_horas_docencia,
        carrera_id=req.carrera_id,
    )
    db.add(nuevo)
    db.commit()
    return {"mensaje": f"Docente {req.nombres.strip()} registrado (tope {req.max_horas_docencia}h/sem)."}


@app.post("/api/v1/espacios")
def crear_espacio(req: CrearEspacioRequest, db: Session = Depends(get_db)):
    if db.query(EspacioFisicoORM).filter(EspacioFisicoORM.codigo == req.codigo.strip()).first():
        raise HTTPException(status_code=400, detail="Ya existe un espacio físico con ese código.")
    db.add(
        EspacioFisicoORM(
            codigo=req.codigo.strip(),
            tipo=req.tipo.upper(),
            capacidad=req.capacidad,
            tiene_proyector=True,
        )
    )
    db.commit()
    return {"mensaje": f"Espacio {req.codigo} ({req.tipo}) creado."}


@app.post("/api/v1/paralelos")
def crear_paralelo(req: CrearParaleloRequest, db: Session = Depends(get_db)):
    cod = req.codigo.strip().upper()
    jor = req.jornada.strip().upper()
    if not cod or req.nivel < 1 or req.num_estudiantes < 1:
        raise HTTPException(status_code=400, detail="Código, nivel y número de estudiantes deben ser válidos.")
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


@app.post("/api/v1/asignaturas")
def crear_asignatura(req: CrearAsignaturaRequest, db: Session = Depends(get_db)):
    cod = req.codigo.strip().upper()
    nom = req.nombre.strip()
    if not cod or not nom or req.nivel < 1:
        raise HTTPException(status_code=400, detail="Código, nombre y nivel son obligatorios.")
    if req.horas_semanales < 1 or req.horas_semanales > 20:
        raise HTTPException(status_code=400, detail="Las horas semanales deben estar entre 1 y 20.")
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


@app.post("/api/v1/asignaciones")
def crear_asignacion(req: CrearAsignacionRequest, db: Session = Depends(get_db)):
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
    docente = db.query(UsuarioORM).filter(UsuarioORM.id == req.docente_id).first()
    asig = db.query(AsignaturaORM).filter(AsignaturaORM.id == req.asignatura_id).first()
    if not docente or not asig:
        raise HTTPException(status_code=404, detail="Docente o asignatura no encontrados.")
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


# --- Excel Adapter (Importación + Exportación SICSE) ---
@app.get("/api/v1/excel/plantilla")
def descargar_plantilla_excel():
    stream = ExcelSighaAdapter.generar_plantilla_excel()
    return StreamingResponse(
        stream,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": "attachment; filename=plantilla_carga_sigha.xlsx"},
    )


@app.post("/api/v1/excel/importar/{periodo_id}")
async def importar_excel(periodo_id: int, archivo: UploadFile = File(...), db: Session = Depends(get_db)):
    if not archivo.filename.endswith(".xlsx"):
        raise HTTPException(status_code=400, detail="El archivo debe ser formato .xlsx")
    contenido = await archivo.read()
    try:
        creados, asignaciones = ExcelSighaAdapter.importar_desde_excel(contenido, periodo_id, db)
        return {
            "mensaje": f"Importación exitosa: {creados} registros base y {asignaciones} cargas académicas importadas."
        }
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Error leyendo el Excel: {str(e)}")


@app.get("/api/v1/excel/exportar/{periodo_id}")
def exportar_horarios_excel(periodo_id: int, docente_id: int | None = None, db: Session = Depends(get_db)):
    repo = RepositorioHorariosSQL(db)
    periodo = repo.obtener_periodo(periodo_id)
    if not periodo:
        raise HTTPException(status_code=404, detail="Periodo no encontrado.")
    bloques = [b for b in repo.listar_bloques_periodo(periodo_id) if docente_id is None or b.asignacion.docente.id == docente_id]
    stream = ExcelSighaAdapter.exportar_horarios_excel(periodo.codigo, bloques)
    return StreamingResponse(
        stream,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f"attachment; filename=horarios_SICSE_{periodo.codigo}.xlsx"},
    )


# --- Horarios, Generación CP-SAT, Candados y Drag & Drop ---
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
def generar_horarios(req: GenerarRequest, db: Session = Depends(get_db)):
    repo = RepositorioHorariosSQL(db)
    periodo = repo.obtener_periodo(req.periodo_id)
    if not periodo:
        raise HTTPException(status_code=404, detail="Periodo académico no encontrado.")

    facade = SighaSchedulingFacade(repo, CPSATGeneradorStrategy(), [BitacoraConsolaObserver()])
    try:
        generados = facade.generar_horarios_automaticos(
            periodo=periodo,
            todas_asignaciones=repo.listar_asignaciones(req.periodo_id),
            franjas=repo.listar_franjas(req.periodo_id),
            espacios=repo.listar_espacios(),
            nivel_objetivo=req.nivel,
        )
        return {"mensaje": f"Se generaron {len(generados)} bloques sin cruces.", "total": len(generados)}
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@app.post("/api/v1/horarios/manual")
def asignar_manual(req: AsignarManualRequest, db: Session = Depends(get_db)):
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

    facade = SighaSchedulingFacade(repo, CPSATGeneradorStrategy(), [BitacoraConsolaObserver()])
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
def mover_bloque_drag_drop(bloque_id: int, req: MoverBloqueRequest, db: Session = Depends(get_db)):
    bloque_orm = db.query(BloqueHorarioORM).filter(BloqueHorarioORM.id == bloque_id).first()
    if not bloque_orm:
        raise HTTPException(status_code=404, detail="Bloque no encontrado.")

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

    facade = SighaSchedulingFacade(repo, CPSATGeneradorStrategy(), [BitacoraConsolaObserver()])
    try:
        # Validar la nueva posición excluyendo el propio bloque antes de moverlo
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
def toggle_candado_bloque(bloque_id: int, db: Session = Depends(get_db)):
    bloque = db.query(BloqueHorarioORM).filter(BloqueHorarioORM.id == bloque_id).first()
    if not bloque:
        raise HTTPException(status_code=404, detail="Bloque no encontrado.")
    bloque.fijado_manualmente = not bloque.fijado_manualmente
    db.commit()
    estado = "fijado con candado" if bloque.fijado_manualmente else "liberado para autogeneración"
    return {"mensaje": f"Bloque {estado}.", "fijado_manualmente": bloque.fijado_manualmente}


@app.delete("/api/v1/horarios/{bloque_id}")
def eliminar_bloque(bloque_id: int, db: Session = Depends(get_db)):
    bloque = db.query(BloqueHorarioORM).filter(BloqueHorarioORM.id == bloque_id).first()
    if not bloque:
        raise HTTPException(status_code=404, detail="Bloque no encontrado.")
    db.delete(bloque)
    db.commit()
    return {"mensaje": "Bloque eliminado."}
