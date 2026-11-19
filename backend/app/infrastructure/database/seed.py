from app.infrastructure.database.conexion import Base, SessionLocal, engine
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


def poblar_datos_iniciales():
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        if db.query(InstitucionORM).first():
            return

        # 1. Institución / Facultad (Soporte Multi-Tenant)
        inst = InstitucionORM(
            siglas="ULEAM-FCVT",
            nombre="Universidad Laica Eloy Alfaro de Manabí - Facultad de Ciencias de la Vida y Tecnologías",
        )
        db.add(inst)
        db.flush()

        # 2. Periodos Académicos (ACTIVO, PLANIFICACION y CERRADO)
        p_activo = PeriodoORM(institucion_id=inst.id, codigo="2026-2", estado="ACTIVO")
        p_plan = PeriodoORM(institucion_id=inst.id, codigo="2027-1", estado="PLANIFICACION")
        p_cerrado = PeriodoORM(institucion_id=inst.id, codigo="2026-1", estado="CERRADO")
        db.add_all([p_activo, p_plan, p_cerrado])
        db.flush()

        # 3. Carreras (Multi-Carrera real)
        ti = CarreraORM(institucion_id=inst.id, codigo="TI", nombre="Tecnologías de la Información")
        sw = CarreraORM(institucion_id=inst.id, codigo="SW", nombre="Ingeniería de Software")
        db.add_all([ti, sw])
        db.flush()

        # 4. Usuarios (Admin, Coordinador Multi-Carrera y Docentes)
        admin = UsuarioORM(
            institucion_id=inst.id, cedula="1300000001", nombres="Ing. Admin Decanato",
            correo="admin@uleam.edu.ec", password_hash="admin123", rol="ADMIN"
        )
        coord = UsuarioORM(
            institucion_id=inst.id, cedula="1300000002", nombres="Ing. Roberto Coordinador",
            correo="coord.ti@uleam.edu.ec", password_hash="coord123", rol="COORDINADOR", carrera_id=ti.id
        )
        doc1 = UsuarioORM(
            institucion_id=inst.id, cedula="1310000001", nombres="Ing. Carlos Mendoza",
            correo="cmendoza@uleam.edu.ec", password_hash="doc123", rol="DOCENTE",
            titulo="Mgtr. en Ingeniería de Software", horas_contrato=40, max_horas_docencia=20, carrera_id=ti.id
        )
        doc2 = UsuarioORM(
            institucion_id=inst.id, cedula="1310000002", nombres="Ing. Patricia Zambrano",
            correo="pzambrano@uleam.edu.ec", password_hash="doc123", rol="DOCENTE",
            titulo="Mgtr. en Redes y Telecomunicaciones", horas_contrato=40, max_horas_docencia=20, carrera_id=ti.id
        )
        doc3 = UsuarioORM(
            institucion_id=inst.id, cedula="1310000003", nombres="Ing. Andrés Cevallos",
            correo="acevallos@uleam.edu.ec", password_hash="doc123", rol="DOCENTE",
            titulo="Mgtr. en Base de Datos", horas_contrato=40, max_horas_docencia=20, carrera_id=ti.id
        )
        doc4 = UsuarioORM(
            institucion_id=inst.id, cedula="1310000004", nombres="Ing. Gabriela Loor",
            correo="gloor@uleam.edu.ec", password_hash="doc123", rol="DOCENTE",
            titulo="Mgtr. en Ciberseguridad", horas_contrato=40, max_horas_docencia=16, carrera_id=ti.id
        )
        db.add_all([admin, coord, doc1, doc2, doc3, doc4])
        db.flush()

        # Asignación N:M de carreras al coordinador
        db.add_all([
            CoordinadorCarreraORM(usuario_id=coord.id, carrera_id=ti.id),
            CoordinadorCarreraORM(usuario_id=coord.id, carrera_id=sw.id),
        ])

        # 5. Espacios Físicos (Aulas vs Laboratorios)
        espacios = [
            EspacioFisicoORM(institucion_id=inst.id, codigo="Lab-201", tipo="LABORATORIO", capacidad=35, recursos="35 PCs Core i7, Proyector"),
            EspacioFisicoORM(institucion_id=inst.id, codigo="Lab-202", tipo="LABORATORIO", capacidad=35, recursos="35 PCs, Switch Cisco"),
            EspacioFisicoORM(institucion_id=inst.id, codigo="Lab-203", tipo="LABORATORIO", capacidad=32, recursos="32 PCs Linux/Windows"),
            EspacioFisicoORM(institucion_id=inst.id, codigo="Aula-101", tipo="AULA", capacidad=45, recursos="Proyector, Pizarra Acrílica"),
            EspacioFisicoORM(institucion_id=inst.id, codigo="Aula-102", tipo="AULA", capacidad=45, recursos="Proyector, Pizarra Acrílica"),
            EspacioFisicoORM(institucion_id=inst.id, codigo="Aula-103", tipo="AULA", capacidad=40, recursos="Proyector"),
        ]
        db.add_all(espacios)
        db.flush()

        # 6. Paralelos por Nivel y Jornada
        p1_a = ParaleloORM(carrera_id=ti.id, periodo_id=p_activo.id, nivel=1, codigo="A", jornada="MATUTINA", num_estudiantes=32)
        p1_b = ParaleloORM(carrera_id=ti.id, periodo_id=p_activo.id, nivel=1, codigo="B", jornada="VESPERTINA", num_estudiantes=30)
        p2_a = ParaleloORM(carrera_id=ti.id, periodo_id=p_activo.id, nivel=2, codigo="A", jornada="MATUTINA", num_estudiantes=30)
        p3_a = ParaleloORM(carrera_id=ti.id, periodo_id=p_activo.id, nivel=3, codigo="A", jornada="MATUTINA", num_estudiantes=28)
        db.add_all([p1_a, p1_b, p2_a, p3_a])
        db.flush()

        # 7. Asignaturas
        m_alg = AsignaturaORM(carrera_id=ti.id, nivel=1, codigo="TI-101", nombre="Fundamentos de Programación", horas_semanales=6, requiere_laboratorio=True)
        m_mat = AsignaturaORM(carrera_id=ti.id, nivel=1, codigo="TI-102", nombre="Matemática Discreta", horas_semanales=4, requiere_laboratorio=False)
        m_est = AsignaturaORM(carrera_id=ti.id, nivel=2, codigo="TI-201", nombre="Estructura de Datos", horas_semanales=6, requiere_laboratorio=True)
        m_red = AsignaturaORM(carrera_id=ti.id, nivel=2, codigo="TI-202", nombre="Fundamentos de Redes", horas_semanales=4, requiere_laboratorio=True)
        m_poo = AsignaturaORM(carrera_id=ti.id, nivel=3, codigo="TI-301", nombre="Programación Orientada a Objetos", horas_semanales=6, requiere_laboratorio=True)
        m_bd = AsignaturaORM(carrera_id=ti.id, nivel=3, codigo="TI-302", nombre="Análisis y Diseño de Base de Datos", horas_semanales=4, requiere_laboratorio=True)
        db.add_all([m_alg, m_mat, m_est, m_red, m_poo, m_bd])
        db.flush()

        # 8. Franjas Horarias (Lunes a Viernes, bloques de 2h en Matutina y Vespertina)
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

        # Bloqueo de disponibilidad de ejemplo: Ing. Carlos Mendoza no puede Lunes 07:00-09:00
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

        # 9. Asignaciones Académicas (respetando tope <= 20h por docente)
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