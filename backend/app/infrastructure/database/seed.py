from sqlalchemy import text

from app.infrastructure.database.conexion import Base, DATABASE_URL, SessionLocal, engine
from app.infrastructure.database.orm_models import (
    AsignacionAcademicaORM,
    AsignaturaORM,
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
from app.infrastructure.security import es_hash_bcrypt, hash_password


def aplicar_migraciones_ligeras():
    """Agrega columnas nuevas en bases SQLite existentes y migra claves legadas a bcrypt."""
    Base.metadata.create_all(bind=engine)
    if DATABASE_URL.startswith("sqlite"):
        with engine.begin() as conn:
            cols_inst = {row[1] for row in conn.execute(text("PRAGMA table_info(instituciones)")).fetchall()}
            if "subtitulo" not in cols_inst:
                conn.execute(
                    text(
                        "ALTER TABLE instituciones ADD COLUMN subtitulo VARCHAR(200) NOT NULL DEFAULT 'Sistema Inteligente de Gestión de Horarios Académicos'"
                    )
                )
            if "color_primario" not in cols_inst:
                conn.execute(
                    text(
                        "ALTER TABLE instituciones ADD COLUMN color_primario VARCHAR(20) NOT NULL DEFAULT '#1e40af'"
                    )
                )
            if "logo_url" not in cols_inst:
                conn.execute(text("ALTER TABLE instituciones ADD COLUMN logo_url VARCHAR(300)"))

            cols_usr = {row[1] for row in conn.execute(text("PRAGMA table_info(usuarios)")).fetchall()}
            if "debe_cambiar_clave" not in cols_usr:
                conn.execute(
                    text("ALTER TABLE usuarios ADD COLUMN debe_cambiar_clave BOOLEAN NOT NULL DEFAULT 0")
                )
            if "activo" not in cols_usr:
                conn.execute(text("ALTER TABLE usuarios ADD COLUMN activo BOOLEAN NOT NULL DEFAULT 1"))

    db = SessionLocal()
    try:
        usuarios = db.query(UsuarioORM).all()
        hubo_cambios = False
        mapa_cedulas_legadas = {
            "1300000001": "1310000011",
            "1300000002": "1310000029",
            "1310000001": "1310000037",
            "1310000002": "1310000045",
            "1310000003": "1310000052",
            "1310000004": "1310000060",
        }
        cedulas_existentes = {u.cedula for u in usuarios}
        for u in usuarios:
            if not es_hash_bcrypt(u.password_hash):
                u.password_hash = hash_password(u.password_hash)
                hubo_cambios = True
            if u.cedula in mapa_cedulas_legadas:
                nueva_ced = mapa_cedulas_legadas[u.cedula]
                if nueva_ced not in cedulas_existentes:
                    cedulas_existentes.discard(u.cedula)
                    u.cedula = nueva_ced
                    cedulas_existentes.add(nueva_ced)
                    hubo_cambios = True
        bloques_manana = [("07:00", "09:00"), ("09:00", "11:00"), ("11:00", "13:00")]
        bloques_tarde = [("13:00", "15:00"), ("15:00", "17:00"), ("17:00", "19:00")]
        for per in db.query(PeriodoORM).all():
            tiene_franjas = db.query(FranjaHorariaORM).filter(FranjaHorariaORM.periodo_id == per.id).first()
            if not tiene_franjas:
                for dia in range(1, 6):
                    for ini, fin in bloques_manana:
                        db.add(FranjaHorariaORM(periodo_id=per.id, jornada="MATUTINA", dia_semana=dia, hora_inicio=ini, hora_fin=fin, duracion_horas=2))
                    for ini, fin in bloques_tarde:
                        db.add(FranjaHorariaORM(periodo_id=per.id, jornada="VESPERTINA", dia_semana=dia, hora_inicio=ini, hora_fin=fin, duracion_horas=2))
                hubo_cambios = True
        if hubo_cambios:
            db.commit()
    finally:
        db.close()


def poblar_datos_iniciales():
    aplicar_migraciones_ligeras()
    db = SessionLocal()
    try:
        if db.query(InstitucionORM).first():
            return

        inst = InstitucionORM(
            siglas="ULEAM-FCVT",
            nombre="Universidad Laica Eloy Alfaro de Manabí - FCVT",
            subtitulo="Gestión y Optimización de Horarios Académicos",
            color_primario="#1e40af",
        )
        db.add(inst)
        db.flush()

        p_activo = PeriodoORM(institucion_id=inst.id, codigo="2026-2", estado="ACTIVO")
        p_plan = PeriodoORM(institucion_id=inst.id, codigo="2027-1", estado="PLANIFICACION")
        p_cerrado = PeriodoORM(institucion_id=inst.id, codigo="2026-1", estado="CERRADO")
        db.add_all([p_activo, p_plan, p_cerrado])
        db.flush()

        ti = CarreraORM(institucion_id=inst.id, codigo="TI", nombre="Tecnologías de la Información")
        sw = CarreraORM(institucion_id=inst.id, codigo="SW", nombre="Ingeniería de Software")
        db.add_all([ti, sw])
        db.flush()

        admin = UsuarioORM(
            institucion_id=inst.id, cedula="1310000011", nombres="Ing. Admin Decanato",
            correo="admin@uleam.edu.ec", password_hash=hash_password("admin123"), rol="ADMIN",
            debe_cambiar_clave=False, activo=True,
        )
        coord = UsuarioORM(
            institucion_id=inst.id, cedula="1310000029", nombres="Ing. Roberto Coordinador",
            correo="coord.ti@uleam.edu.ec", password_hash=hash_password("coord123"), rol="COORDINADOR",
            carrera_id=ti.id, debe_cambiar_clave=False, activo=True,
        )
        doc1 = UsuarioORM(
            institucion_id=inst.id, cedula="1310000037", nombres="Ing. Carlos Mendoza",
            correo="cmendoza@uleam.edu.ec", password_hash=hash_password("doc123"), rol="DOCENTE",
            titulo="Mgtr. en Ingeniería de Software", horas_contrato=40, max_horas_docencia=20,
            carrera_id=ti.id, debe_cambiar_clave=False, activo=True,
        )
        doc2 = UsuarioORM(
            institucion_id=inst.id, cedula="1310000045", nombres="Ing. Patricia Zambrano",
            correo="pzambrano@uleam.edu.ec", password_hash=hash_password("doc123"), rol="DOCENTE",
            titulo="Mgtr. en Redes y Telecomunicaciones", horas_contrato=40, max_horas_docencia=20,
            carrera_id=ti.id, debe_cambiar_clave=False, activo=True,
        )
        doc3 = UsuarioORM(
            institucion_id=inst.id, cedula="1310000052", nombres="Ing. Andrés Cevallos",
            correo="acevallos@uleam.edu.ec", password_hash=hash_password("doc123"), rol="DOCENTE",
            titulo="Mgtr. en Base de Datos", horas_contrato=40, max_horas_docencia=20,
            carrera_id=ti.id, debe_cambiar_clave=False, activo=True,
        )
        doc4 = UsuarioORM(
            institucion_id=inst.id, cedula="1310000060", nombres="Ing. Gabriela Loor",
            correo="gloor@uleam.edu.ec", password_hash=hash_password("doc123"), rol="DOCENTE",
            titulo="Mgtr. en Ciberseguridad", horas_contrato=40, max_horas_docencia=16,
            carrera_id=ti.id, debe_cambiar_clave=False, activo=True,
        )
        db.add_all([admin, coord, doc1, doc2, doc3, doc4])
        db.flush()

        db.add_all([
            CoordinadorCarreraORM(usuario_id=coord.id, carrera_id=ti.id),
            CoordinadorCarreraORM(usuario_id=coord.id, carrera_id=sw.id),
        ])

        espacios = [
            EspacioFisicoORM(institucion_id=inst.id, codigo="Lab-201", tipo="LABORATORIO", capacidad=35, recursos="35 PCs Corei7, Proyector"),
            EspacioFisicoORM(institucion_id=inst.id, codigo="Lab-202", tipo="LABORATORIO", capacidad=35, recursos="35 PCs, Switch Cisco"),
            EspacioFisicoORM(institucion_id=inst.id, codigo="Lab-203", tipo="LABORATORIO", capacidad=32, recursos="32 PCs Linux/Windows"),
            EspacioFisicoORM(institucion_id=inst.id, codigo="Aula-101", tipo="AULA", capacidad=45, recursos="Proyector, Pizarra Acrílica"),
            EspacioFisicoORM(institucion_id=inst.id, codigo="Aula-102", tipo="AULA", capacidad=45, recursos="Proyector, Pizarra Acrílica"),
            EspacioFisicoORM(institucion_id=inst.id, codigo="Aula-103", tipo="AULA", capacidad=40, recursos="Proyector"),
        ]
        db.add_all(espacios)
        db.flush()

        p1_a = ParaleloORM(carrera_id=ti.id, periodo_id=p_activo.id, nivel=1, codigo="A", jornada="MATUTINA", num_estudiantes=32)
        p1_b = ParaleloORM(carrera_id=ti.id, periodo_id=p_activo.id, nivel=1, codigo="B", jornada="VESPERTINA", num_estudiantes=30)
        p2_a = ParaleloORM(carrera_id=ti.id, periodo_id=p_activo.id, nivel=2, codigo="A", jornada="MATUTINA", num_estudiantes=30)
        p3_a = ParaleloORM(carrera_id=ti.id, periodo_id=p_activo.id, nivel=3, codigo="A", jornada="MATUTINA", num_estudiantes=28)
        db.add_all([p1_a, p1_b, p2_a, p3_a])
        db.flush()

        m_alg = AsignaturaORM(carrera_id=ti.id, nivel=1, codigo="TI-101", nombre="Fundamentos de Programación", horas_semanales=6, requiere_laboratorio=True)
        m_mat = AsignaturaORM(carrera_id=ti.id, nivel=1, codigo="TI-102", nombre="Matemática Discreta", horas_semanales=4, requiere_laboratorio=False)
        m_est = AsignaturaORM(carrera_id=ti.id, nivel=2, codigo="TI-201", nombre="Estructura de Datos", horas_semanales=6, requiere_laboratorio=True)
        m_red = AsignaturaORM(carrera_id=ti.id, nivel=2, codigo="TI-202", nombre="Fundamentos de Redes", horas_semanales=4, requiere_laboratorio=True)
        m_poo = AsignaturaORM(carrera_id=ti.id, nivel=3, codigo="TI-301", nombre="Programación Orientada a Objetos", horas_semanales=6, requiere_laboratorio=True)
        m_bd = AsignaturaORM(carrera_id=ti.id, nivel=3, codigo="TI-302", nombre="Análisis y Diseño de Base de Datos", horas_semanales=4, requiere_laboratorio=True)
        db.add_all([m_alg, m_mat, m_est, m_red, m_poo, m_bd])
        db.flush()

        bloques_manana = [("07:00", "09:00"), ("09:00", "11:00"), ("11:00", "13:00")]
        bloques_tarde = [("13:00", "15:00"), ("15:00", "17:00"), ("17:00", "19:00")]
        franjas_creadas = []
        for dia in range(1, 6):
            for ini, fin in bloques_manana:
                f = FranjaHorariaORM(periodo_id=p_activo.id, jornada="MATUTINA", dia_semana=dia, hora_inicio=ini, hora_fin=fin, duracion_horas=2)
                db.add(f)
                franjas_creadas.append(f)
            for ini, fin in bloques_tarde:
                f = FranjaHorariaORM(periodo_id=p_activo.id, jornada="VESPERTINA", dia_semana=dia, hora_inicio=ini, hora_fin=fin, duracion_horas=2)
                db.add(f)
                franjas_creadas.append(f)
        db.flush()

        lunes_primera = next(f for f in franjas_creadas if f.dia_semana == 1 and f.hora_inicio == "07:00")
        db.add(
            DocenteDisponibilidadORM(
                periodo_id=p_activo.id,
                docente_id=doc1.id,
                franja_id=lunes_primera.id,
                disponible=False,
                motivo="Reunión de Comisión Académica",
            )
        )

        asignaciones = [
            AsignacionAcademicaORM(periodo_id=p_activo.id, paralelo_id=p1_a.id, asignatura_id=m_alg.id, docente_id=doc1.id),
            AsignacionAcademicaORM(periodo_id=p_activo.id, paralelo_id=p1_a.id, asignatura_id=m_mat.id, docente_id=doc2.id),
            AsignacionAcademicaORM(periodo_id=p_activo.id, paralelo_id=p1_b.id, asignatura_id=m_alg.id, docente_id=doc1.id),
            AsignacionAcademicaORM(periodo_id=p_activo.id, paralelo_id=p1_b.id, asignatura_id=m_mat.id, docente_id=doc2.id),
            AsignacionAcademicaORM(periodo_id=p_activo.id, paralelo_id=p2_a.id, asignatura_id=m_est.id, docente_id=doc4.id),
            AsignacionAcademicaORM(periodo_id=p_activo.id, paralelo_id=p2_a.id, asignatura_id=m_red.id, docente_id=doc2.id),
            AsignacionAcademicaORM(periodo_id=p_activo.id, paralelo_id=p3_a.id, asignatura_id=m_poo.id, docente_id=doc1.id),
            AsignacionAcademicaORM(periodo_id=p_activo.id, paralelo_id=p3_a.id, asignatura_id=m_bd.id, docente_id=doc3.id),
        ]
        db.add_all(asignaciones)
        db.commit()
    finally:
        db.close()
