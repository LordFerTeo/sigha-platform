from app.infrastructure.database.conexion import Base, SessionLocal, engine
from app.infrastructure.database.orm_models import (
    AsignacionAcademicaORM,
    AsignaturaORM,
    CarreraORM,
    EspacioFisicoORM,
    FranjaHorariaORM,
    ParaleloORM,
    PeriodoORM,
    UsuarioORM,
)


def poblar_datos_iniciales():
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        if db.query(PeriodoORM).first():
            return

        # 1. Periodos (Uno ACTIVO y otro CERRADO para demostrar validaciones)
        p_activo = PeriodoORM(codigo="2026-2", estado="ACTIVO")
        p_cerrado = PeriodoORM(codigo="2026-1", estado="CERRADO")
        db.add_all([p_activo, p_cerrado])
        db.flush()

        # 2. Carrera
        ti = CarreraORM(codigo="TI", nombre="Tecnologías de la Información")
        db.add(ti)
        db.flush()

        # 3. Usuarios (Admin, Coordinador y Docentes con tope de 20h reales)
        admin = UsuarioORM(
            cedula="1300000001", nombres="Admin General", correo="admin@uleam.edu.ec",
            password_hash="admin123", rol="ADMIN"
        )
        coord = UsuarioORM(
            cedula="1300000002", nombres="Ing. Roberto Coordinador", correo="coord.ti@uleam.edu.ec",
            password_hash="coord123", rol="COORDINADOR", carrera_id=ti.id
        )
        doc1 = UsuarioORM(
            cedula="1310000001", nombres="Ing. Carlos Mendoza", correo="cmendoza@uleam.edu.ec",
            password_hash="doc123", rol="DOCENTE", titulo="Mgtr. en Ingeniería de Software",
            horas_contrato=40, max_horas_docencia=20, carrera_id=ti.id
        )
        doc2 = UsuarioORM(
            cedula="1310000002", nombres="Ing. Patricia Zambrano", correo="pzambrano@uleam.edu.ec",
            password_hash="doc123", rol="DOCENTE", titulo="Mgtr. en Redes y Telecomunicaciones",
            horas_contrato=40, max_horas_docencia=20, carrera_id=ti.id
        )
        doc3 = UsuarioORM(
            cedula="1310000003", nombres="Ing. Andrés Cevallos", correo="acevallos@uleam.edu.ec",
            password_hash="doc123", rol="DOCENTE", titulo="Mgtr. en Base de Datos",
            horas_contrato=40, max_horas_docencia=20, carrera_id=ti.id
        )
        db.add_all([admin, coord, doc1, doc2, doc3])
        db.flush()

        # 4. Espacios Físicos (Aulas vs Laboratorios)
        espacios = [
            EspacioFisicoORM(codigo="Lab-201", tipo="LABORATORIO", capacidad=35, tiene_proyector=True),
            EspacioFisicoORM(codigo="Lab-202", tipo="LABORATORIO", capacidad=35, tiene_proyector=True),
            EspacioFisicoORM(codigo="Aula-101", tipo="AULA", capacidad=40, tiene_proyector=True),
            EspacioFisicoORM(codigo="Aula-102", tipo="AULA", capacidad=40, tiene_proyector=True),
        ]
        db.add_all(espacios)
        db.flush()

        # 5. Paralelos por Nivel y Jornada
        p1_a = ParaleloORM(carrera_id=ti.id, periodo_id=p_activo.id, nivel=1, codigo="A", jornada="MATUTINA", num_estudiantes=32)
        p1_b = ParaleloORM(carrera_id=ti.id, periodo_id=p_activo.id, nivel=1, codigo="B", jornada="VESPERTINA", num_estudiantes=30)
        p3_a = ParaleloORM(carrera_id=ti.id, periodo_id=p_activo.id, nivel=3, codigo="A", jornada="MATUTINA", num_estudiantes=28)
        db.add_all([p1_a, p1_b, p3_a])
        db.flush()

        # 6. Asignaturas
        m_alg = AsignaturaORM(carrera_id=ti.id, nivel=1, codigo="TI-101", nombre="Fundamentos de Programación", horas_semanales=6, requiere_laboratorio=True)
        m_mat = AsignaturaORM(carrera_id=ti.id, nivel=1, codigo="TI-102", nombre="Matemática Discreta", horas_semanales=4, requiere_laboratorio=False)
        m_poo = AsignaturaORM(carrera_id=ti.id, nivel=3, codigo="TI-301", nombre="Programación Orientada a Objetos", horas_semanales=6, requiere_laboratorio=True)
        m_bd = AsignaturaORM(carrera_id=ti.id, nivel=3, codigo="TI-302", nombre="Análisis y Diseño de Base de Datos", horas_semanales=4, requiere_laboratorio=True)
        db.add_all([m_alg, m_mat, m_poo, m_bd])
        db.flush()

        # 7. Franjas Horarias (Lunes a Viernes, bloques de 2h en Matutina y Vespertina)
        bloques_manana = [("07:00", "09:00"), ("09:00", "11:00"), ("11:00", "13:00")]
        bloques_tarde = [("13:00", "15:00"), ("15:00", "17:00"), ("17:00", "19:00")]
        for dia in range(1, 6):
            for ini, fin in bloques_manana:
                db.add(FranjaHorariaORM(periodo_id=p_activo.id, jornada="MATUTINA", dia_semana=dia, hora_inicio=ini, hora_fin=fin, duracion_horas=2))
            for ini, fin in bloques_tarde:
                db.add(FranjaHorariaORM(periodo_id=p_activo.id, jornada="VESPERTINA", dia_semana=dia, hora_inicio=ini, hora_fin=fin, duracion_horas=2))
        db.flush()

        # 8. Asignaciones Académicas
        asignaciones = [
            AsignacionAcademicaORM(periodo_id=p_activo.id, paralelo_id=p1_a.id, asignatura_id=m_alg.id, docente_id=doc1.id),
            AsignacionAcademicaORM(periodo_id=p_activo.id, paralelo_id=p1_a.id, asignatura_id=m_mat.id, docente_id=doc2.id),
            AsignacionAcademicaORM(periodo_id=p_activo.id, paralelo_id=p1_b.id, asignatura_id=m_alg.id, docente_id=doc1.id),
            AsignacionAcademicaORM(periodo_id=p_activo.id, paralelo_id=p1_b.id, asignatura_id=m_mat.id, docente_id=doc2.id),
            AsignacionAcademicaORM(periodo_id=p_activo.id, paralelo_id=p3_a.id, asignatura_id=m_poo.id, docente_id=doc1.id),
            AsignacionAcademicaORM(periodo_id=p_activo.id, paralelo_id=p3_a.id, asignatura_id=m_bd.id, docente_id=doc3.id),
        ]
        db.add_all(asignaciones)
        db.commit()
    finally:
        db.close()
