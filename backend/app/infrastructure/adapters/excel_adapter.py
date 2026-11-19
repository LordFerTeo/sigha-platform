from io import BytesIO
from typing import Tuple
import openpyxl
from openpyxl.styles import Font, PatternFill
from sqlalchemy.orm import Session

from app.infrastructure.database.orm_models import (
    AsignacionAcademicaORM,
    AsignaturaORM,
    CarreraORM,
    EspacioFisicoORM,
    ParaleloORM,
    UsuarioORM,
)


class ExcelSighaAdapter:
    """
    Patrón Estructural ADAPTER:
    Traduce hojas de cálculo Excel administrativas (.xlsx) hacia el modelo
    relacional de SIGHA y genera plantillas estandarizadas para el coordinador.
    """

    @staticmethod
    def generar_plantilla_excel() -> BytesIO:
        wb = openpyxl.Workbook()
        header_fill = PatternFill(start_color="0F172A", end_color="0F172A", fill_type="solid")
        header_font = Font(color="FFFFFF", bold=True)

        # Hoja 1: Docentes
        ws_doc = wb.active
        ws_doc.title = "Docentes"
        headers_doc = ["cedula", "nombres", "correo", "titulo", "max_horas_docencia"]
        ws_doc.append(headers_doc)
        ws_doc.append(["1315550001", "Ing. María Fernanda López", "mlopez@uleam.edu.ec", "Mgtr. en Sistemas", 20])

        # Hoja 2: Espacios
        ws_esp = wb.create_sheet("Espacios")
        headers_esp = ["codigo", "tipo", "capacidad"]
        ws_esp.append(headers_esp)
        ws_esp.append(["Lab-301", "LABORATORIO", 35])
        ws_esp.append(["Aula-205", "AULA", 45])

        # Hoja 3: Paralelos
        ws_par = wb.create_sheet("Paralelos")
        headers_par = ["nivel", "codigo", "jornada", "num_estudiantes"]
        ws_par.append(headers_par)
        ws_par.append([2, "A", "MATUTINA", 32])

        # Hoja 4: Asignaturas_y_Carga
        ws_asig = wb.create_sheet("Asignaturas_y_Carga")
        headers_asig = [
            "nivel",
            "paralelo_codigo",
            "codigo_materia",
            "nombre_materia",
            "horas_semanales",
            "requiere_laboratorio",
            "cedula_docente",
        ]
        ws_asig.append(headers_asig)
        ws_asig.append([2, "A", "TI-201", "Estructura de Datos", 6, "SI", "1315550001"])

        for ws in [ws_doc, ws_esp, ws_par, ws_asig]:
            for cell in ws[1]:
                cell.fill = header_fill
                cell.font = header_font
            for col in ws.columns:
                ws.column_dimensions[col[0].column_letter].width = 24

        stream = BytesIO()
        wb.save(stream)
        stream.seek(0)
        return stream

    @staticmethod
    def importar_desde_excel(contenido_bytes: bytes, periodo_id: int, db: Session) -> Tuple[int, int]:
        wb = openpyxl.load_workbook(BytesIO(contenido_bytes), data_only=True)
        carrera = db.query(CarreraORM).first()
        carrera_id = carrera.id if carrera else 1
        creados = 0
        asignaciones_creadas = 0

        # 1. Importar Docentes
        if "Docentes" in wb.sheetnames:
            ws = wb["Docentes"]
            for row in ws.iter_rows(min_row=2, values_only=True):
                if not row or not row[0]:
                    continue
                cedula, nombres, correo, titulo, max_h = (
                    str(row[0]).strip(),
                    str(row[1]).strip(),
                    str(row[2]).strip(),
                    str(row[3] or "Ing.").strip(),
                    int(row[4] or 20),
                )
                existe = db.query(UsuarioORM).filter(UsuarioORM.cedula == cedula).first()
                if not existe:
                    db.add(
                        UsuarioORM(
                            cedula=cedula,
                            nombres=nombres,
                            correo=correo,
                            password_hash="doc123",
                            rol="DOCENTE",
                            titulo=titulo,
                            horas_contrato=40,
                            max_horas_docencia=max_h,
                            carrera_id=carrera_id,
                        )
                    )
                    creados += 1
            db.flush()

        # 2. Importar Espacios Físicos
        if "Espacios" in wb.sheetnames:
            ws = wb["Espacios"]
            for row in ws.iter_rows(min_row=2, values_only=True):
                if not row or not row[0]:
                    continue
                codigo, tipo, capacidad = (
                    str(row[0]).strip(),
                    str(row[1]).strip().upper(),
                    int(row[2] or 35),
                )
                if tipo not in ("AULA", "LABORATORIO"):
                    tipo = "AULA"
                existe = db.query(EspacioFisicoORM).filter(EspacioFisicoORM.codigo == codigo).first()
                if not existe:
                    db.add(
                        EspacioFisicoORM(
                            codigo=codigo, tipo=tipo, capacidad=capacidad, tiene_proyector=True
                        )
                    )
                    creados += 1
            db.flush()

        # 3. Importar Paralelos
        if "Paralelos" in wb.sheetnames:
            ws = wb["Paralelos"]
            for row in ws.iter_rows(min_row=2, values_only=True):
                if not row or row[0] is None:
                    continue
                nivel, codigo, jornada, est = (
                    int(row[0]),
                    str(row[1]).strip().upper(),
                    str(row[2]).strip().upper(),
                    int(row[3] or 30),
                )
                existe = (
                    db.query(ParaleloORM)
                    .filter(
                        ParaleloORM.periodo_id == periodo_id,
                        ParaleloORM.nivel == nivel,
                        ParaleloORM.codigo == codigo,
                    )
                    .first()
                )
                if not existe:
                    db.add(
                        ParaleloORM(
                            carrera_id=carrera_id,
                            periodo_id=periodo_id,
                            nivel=nivel,
                            codigo=codigo,
                            jornada=jornada,
                            num_estudiantes=est,
                        )
                    )
                    creados += 1
            db.flush()

        # 4. Importar Asignaturas y Asignaciones Académicas
        if "Asignaturas_y_Carga" in wb.sheetnames:
            ws = wb["Asignaturas_y_Carga"]
            for row in ws.iter_rows(min_row=2, values_only=True):
                if not row or row[0] is None:
                    continue
                nivel = int(row[0])
                par_cod = str(row[1]).strip().upper()
                mat_cod = str(row[2]).strip().upper()
                mat_nom = str(row[3]).strip()
                horas_sem = int(row[4] or 4)
                req_lab = str(row[5]).strip().upper() in ("SI", "SÍ", "TRUE", "1")
                ced_doc = str(row[6]).strip()

                asig = db.query(AsignaturaORM).filter(AsignaturaORM.codigo == mat_cod).first()
                if not asig:
                    asig = AsignaturaORM(
                        carrera_id=carrera_id,
                        nivel=nivel,
                        codigo=mat_cod,
                        nombre=mat_nom,
                        horas_semanales=horas_sem,
                        requiere_laboratorio=req_lab,
                    )
                    db.add(asig)
                    db.flush()
                    creados += 1

                paralelo = (
                    db.query(ParaleloORM)
                    .filter(
                        ParaleloORM.periodo_id == periodo_id,
                        ParaleloORM.nivel == nivel,
                        ParaleloORM.codigo == par_cod,
                    )
                    .first()
                )
                docente = db.query(UsuarioORM).filter(UsuarioORM.cedula == ced_doc).first()

                if paralelo and docente:
                    existe_carga = (
                        db.query(AsignacionAcademicaORM)
                        .filter(
                            AsignacionAcademicaORM.periodo_id == periodo_id,
                            AsignacionAcademicaORM.paralelo_id == paralelo.id,
                            AsignacionAcademicaORM.asignatura_id == asig.id,
                        )
                        .first()
                    )
                    if not existe_carga:
                        db.add(
                            AsignacionAcademicaORM(
                                periodo_id=periodo_id,
                                paralelo_id=paralelo.id,
                                asignatura_id=asig.id,
                                docente_id=docente.id,
                            )
                        )
                        asignaciones_creadas += 1

        db.commit()
        return creados, asignaciones_creadas