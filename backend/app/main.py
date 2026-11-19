from typing import Optional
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
    EspacioFisicoORM,
    FranjaHorariaORM,
    ParaleloORM,
    PeriodoORM,
    UsuarioORM,
)
from app.infrastructure.database.repositorio_sql import RepositorioHorariosSQL
from app.infrastructure.database.seed import poblar_datos_iniciales

app = FastAPI(title="SIGHA API - Sistema de Gestión de Horarios Académicos", version="1.1.0")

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


class CrearDocenteRequest(BaseModel):
    cedula: str
    nombres: str
    correo: str
    titulo: str = "Ing."
    max_horas_docencia: int = 20


class CrearEspacioRequest(BaseModel):
    codigo: str
    tipo: str  # AULA | LABORATORIO
    capacidad: int = 35


class CrearParaleloRequest(BaseModel):
    periodo_id: int
    nivel: int
    codigo: str
    jornada: str  # MATUTINA | VESPERTINA
    num_estudiantes: int = 30


class CrearAsignaturaRequest(BaseModel):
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


# --- Endpoints de Autenticación y Catálogo ---
@app.post("/api/v1/login")
def login(datos: LoginRequest, db: Session = Depends(get_db)):
    user = (
        db.query(UsuarioORM)
        .filter(UsuarioORM.correo == datos.correo, UsuarioORM.password_hash == datos.password)
        .first()
    )
    if not user:
        raise HTTPException(status_code=401, detail="Credenciales incorrectas.")
    return {
        "id": user.id,
        "nombres": user.nombres,
        "correo": user.correo,
        "rol": user.rol,
        "carrera_id": user.carrera_id,
    }


@app.get("/api/v1/catalogo/{periodo_id}")
def obtener_catalogo(periodo_id: int, db: Session = Depends(get_db)):
    periodos = db.query(PeriodoORM).all()
    carreras = db.query(CarreraORM).all()
    paralelos = db.query(ParaleloORM).filter(ParaleloORM.periodo_id == periodo_id).all()
    asignaturas = db.query(AsignaturaORM).all()
    docentes = db.query(UsuarioORM).filter(UsuarioORM.rol == "DOCENTE").all()
    espacios = db.query(EspacioFisicoORM).all()
    franjas = db.query(FranjaHorariaORM).filter(FranjaHorariaORM.periodo_id == periodo_id).all()
    asignaciones = db.query(AsignacionAcademicaORM).filter(AsignacionAcademicaORM.periodo_id == periodo_id).all()

    return {
        "periodos": [{"id": p.id, "codigo": p.codigo, "estado": p.estado} for p in periodos],
        "carreras": [{"id": c.id, "codigo": c.codigo, "nombre": c.nombre} for c in carreras],
        "paralelos": [
            {
                "id": p.id,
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
        "asignaciones": [
            {
                "id": asig.id,
                "paralelo_id": asig.paralelo_id,
                "paralelo_texto": f"Nivel {asig.paralelo.nivel} - {asig.paralelo.codigo} ({asig.paralelo.jornada})",
                "asignatura_nombre": asig.asignatura.nombre,
                "horas_semanales": asig.asignatura.horas_semanales,
                "requiere_laboratorio": asig.asignatura.requiere_laboratorio,
                "docente_id": asig.docente_id,
                "docente_nombre": asig.docente.nombres,
            }
            for asig in asignaciones
        ],
    }


# --- Endpoints de Parametrización (CRUD) ---
@app.post("/api/v1/docentes")
def crear_docente(req: CrearDocenteRequest, db: Session = Depends(get_db)):
    if db.query(UsuarioORM).filter((UsuarioORM.cedula == req.cedula) | (UsuarioORM.correo == req.correo)).first():
        raise HTTPException(status_code=400, detail="Ya existe un docente con esa cédula o correo.")
    carrera = db.query(CarreraORM).first()
    nuevo = UsuarioORM(
        cedula=req.cedula,
        nombres=req.nombres,
        correo=req.correo,
        password_hash="doc123",
        rol="DOCENTE",
        titulo=req.titulo,
        horas_contrato=40,
        max_horas_docencia=req.max_horas_docencia,
        carrera_id=carrera.id if carrera else 1,
    )
    db.add(nuevo)
    db.commit()
    return {"mensaje": f"Docente {req.nombres} registrado correctamente."}


@app.post("/api/v1/espacios")
def crear_espacio(req: CrearEspacioRequest, db: Session = Depends(get_db)):
    if db.query(EspacioFisicoORM).filter(EspacioFisicoORM.codigo == req.codigo.strip()).first():
        raise HTTPException(status_code=400, detail="Ya existe un espacio físico con ese código.")
    nuevo = EspacioFisicoORM(
        codigo=req.codigo.strip(),
        tipo=req.tipo.upper(),
        capacidad=req.capacidad,
        tiene_proyector=True,
    )
    db.add(nuevo)
    db.commit()
    return {"mensaje": f"Espacio {req.codigo} ({req.tipo}) creado."}


@app.post("/api/v1/paralelos")
def crear_paralelo(req: CrearParaleloRequest, db: Session = Depends(get_db)):
    carrera = db.query(CarreraORM).first()
    nuevo = ParaleloORM(
        carrera_id=carrera.id if carrera else 1,
        periodo_id=req.periodo_id,
        nivel=req.nivel,
        codigo=req.codigo.upper(),
        jornada=req.jornada.upper(),
        num_estudiantes=req.num_estudiantes,
    )
    db.add(nuevo)
    db.commit()
    return {"mensaje": f"Paralelo Nivel {req.nivel} - {req.codigo.upper()} creado."}


@app.post("/api/v1/asignaturas")
def crear_asignatura(req: CrearAsignaturaRequest, db: Session = Depends(get_db)):
    carrera = db.query(CarreraORM).first()
    nueva = AsignaturaORM(
        carrera_id=carrera.id if carrera else 1,
        nivel=req.nivel,
        codigo=req.codigo.upper(),
        nombre=req.nombre,
        horas_semanales=req.horas_semanales,
        requiere_laboratorio=req.requiere_laboratorio,
    )
    db.add(nueva)
    db.commit()
    return {"mensaje": f"Asignatura {req.nombre} registrada."}


@app.post("/api/v1/asignaciones")
def crear_asignacion(req: CrearAsignacionRequest, db: Session = Depends(get_db)):
    nueva = AsignacionAcademicaORM(
        periodo_id=req.periodo_id,
        paralelo_id=req.paralelo_id,
        asignatura_id=req.asignatura_id,
        docente_id=req.docente_id,
    )
    db.add(nueva)
    db.commit()
    return {"mensaje": "Carga académica asignada al paralelo."}


# --- Endpoints Excel (Adapter) ---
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


# --- Endpoints de Horarios y Generación ---
@app.get("/api/v1/horarios/{periodo_id}")
def listar_horarios(periodo_id: int, db: Session = Depends(get_db)):
    bloques = db.query(BloqueHorarioORM).filter(BloqueHorarioORM.periodo_id == periodo_id).all()
    return [
        {
            "id": b.id,
            "periodo_id": b.periodo_id,
            "asignacion_id": b.asignacion_id,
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
        return {"mensaje": "Bloque asignado correctamente.", "id": bloque.id}
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@app.delete("/api/v1/horarios/{bloque_id}")
def eliminar_bloque(bloque_id: int, db: Session = Depends(get_db)):
    bloque = db.query(BloqueHorarioORM).filter(BloqueHorarioORM.id == bloque_id).first()
    if not bloque:
        raise HTTPException(status_code=404, detail="Bloque no encontrado.")
    db.delete(bloque)
    db.commit()
    return {"mensaje": "Bloque eliminado."}