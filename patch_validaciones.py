from pathlib import Path

path = Path("backend/app/main.py")
lines = path.read_text(encoding="utf-8").splitlines()

def reemplazar_funcion(lines_list, firma_inicio, nueva_funcion_str):
    start_idx = next((i for i, l in enumerate(lines_list) if firma_inicio in l), None)
    assert start_idx is not None, f"No se encontró {firma_inicio}"
    # Retroceder 1 línea para incluir el decorador @app.post(...)
    dec_idx = start_idx - 1
    end_idx = start_idx + 1
    while end_idx < len(lines_list):
        if lines_list[end_idx].startswith("@app.") or lines_list[end_idx].startswith("# ---"):
            break
        end_idx += 1
    return lines_list[:dec_idx] + nueva_funcion_str.splitlines() + ["", ""] + lines_list[end_idx:]

# 1. Carrera (bloquea código o nombre duplicado)
fn_carrera = '''@app.post("/api/v1/admin/carreras")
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
    return {"mensaje": f"Carrera {nom} ({cod}) creada."}'''

# 2. Docente (valida rango de horas y limpia espacios)
fn_docente = '''@app.post("/api/v1/docentes")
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
    return {"mensaje": f"Docente {req.nombres.strip()} registrado (tope {req.max_horas_docencia}h/sem)."}'''

# 3. Paralelo (bloquea duplicado exacto de periodo + carrera + nivel + código + jornada)
fn_paralelo = '''@app.post("/api/v1/paralelos")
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
    return {"mensaje": f"Paralelo Nivel {req.nivel} - {cod} ({jor}) creado."}'''

# 4. Asignatura (bloquea código o nombre repetido en la carrera y valida horas)
fn_asignatura = '''@app.post("/api/v1/asignaturas")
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
    return {"mensaje": f"Asignatura {nom} registrada."}'''

# 5. Asignación académica (bloquea asignar la misma materia 2 veces al mismo paralelo y periodo, y valida tope 20h)
fn_asignacion = '''@app.post("/api/v1/asignaciones")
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
    return {"mensaje": "Carga académica asignada al paralelo."}'''

lines = reemplazar_funcion(lines, "def crear_carrera(", fn_carrera)
lines = reemplazar_funcion(lines, "def crear_docente(", fn_docente)
lines = reemplazar_funcion(lines, "def crear_paralelo(", fn_paralelo)
lines = reemplazar_funcion(lines, "def crear_asignatura(", fn_asignatura)
lines = reemplazar_funcion(lines, "def crear_asignacion(", fn_asignacion)

path.write_text("\n".join(lines) + "\n", encoding="utf-8")

# Limpiar paralelos duplicados huérfanos en la BD local
import sys
sys.path.insert(0, "backend")
from app.infrastructure.database.connection import SessionLocal
from app.infrastructure.database.orm_models import ParaleloORM, AsignacionAcademicaORM

db = SessionLocal()
vistos = set()
eliminados = 0
for p in db.query(ParaleloORM).order_by(ParaleloORM.id.asc()).all():
    clave = (p.periodo_id, p.carrera_id, p.nivel, p.codigo, p.jornada)
    if clave in vistos:
        tiene_uso = db.query(AsignacionAcademicaORM).filter(AsignacionAcademicaORM.paralelo_id == p.id).first()
        if not tiene_uso:
            db.delete(p)
            eliminados += 1
    else:
        vistos.add(clave)
db.commit()
db.close()

print(f"OK: Validaciones aplicadas y {eliminados} paralelo(s) duplicado(s) limpiado(s).")