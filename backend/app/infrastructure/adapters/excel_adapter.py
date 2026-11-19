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
    relacional de SIGHA, genera plantillas estandarizadas y exporta reportes
    listos para el sistema institucional (SICSE).
    """

    @staticmethod
    def generar_plantilla_excel() -> BytesIO:
        wb = openpyxl.Workbook()
        header_fill = PatternFill(start_color="0F172A", end_color="0F172A", fill_type="solid")
        header_font = Font(color="FFFFFF", bold=True)

        # Hoja 1: Docentes
        ws_doc = wb.active
        ws_doc.title = "Docentes"
        ws_doc.append(["cedula", "nombres", "correo", "titulo", "max_horas_docencia"])
        ws_doc.append(["1315550001", "Ing. María Fernanda López", "mlopez@uleam.edu.ec", "Mgtr. en Sistemas", 20])

        # Hoja 2: Espacios
        ws_esp = wb.create_sheet("Espacios")
        ws_esp.append(["codigo", "tipo", "capacidad"])
        ws_esp.append(["Lab-301", "LABORATORIO", 35])
        ws_esp.append(["Aula-205", "AULA", 45])

        # Hoja 3: Paralelos
        ws_par = wb.create_sheet("Paralelos")
        ws_par.append(["nivel", "codigo", "jornada", "num_estudiantes"])
        ws_par.append([2, "A", "MATUTINA", 32])

        # Hoja 4: Asignaturas_y_Carga
        ws_asig = wb.create_sheet("Asignaturas_y_Carga")
        ws_asig.append([
            "nivel",
            "paralelo_codigo",
            "codigo_materia",
            "nombre_materia",
            "horas_semanales",
            "requiere_laboratorio",
            "cedula_docente",
        ])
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
                if not db.query(UsuarioORM).filter(UsuarioORM.cedula == cedula).first():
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
                if not db.query(EspacioFisicoORM).filter(EspacioFisicoORM.codigo == codigo).first():
                    db.add(
                        EspacioFisicoORM(
                            codigo=codigo, tipo=tipo, capacidad=capacidad, tiene_proyector=True
                        )
                    )
                    creados += 1
            db.flush()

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

    @staticmethod
    def exportar_horarios_excel(periodo_codigo: str, bloques: list) -> BytesIO:
        wb = openpyxl.Workbook()
        header_fill = PatternFill(start_color="0F172A", end_color="0F172A", fill_type="solid")
        header_font = Font(color="FFFFFF", bold=True)
        dias_txt = {1: "Lunes", 2: "Martes", 3: "Miércoles", 4: "Jueves", 5: "Viernes"}

        ws_sicse = wb.active
        ws_sicse.title = "Formato_SICSE"
        ws_sicse.append([
            "Periodo", "Nivel", "Paralelo", "Jornada", "Código Materia",
            "Asignatura", "Docente", "Cédula", "Día", "Hora Inicio",
            "Hora Fin", "Espacio Físico", "Tipo Espacio", "Fijado Manual",
        ])

        horas_por_docente = {}
        uso_espacios = {}

        for b in bloques:
            dia_nom = dias_txt.get(b.franja.dia_semana, str(b.franja.dia_semana))
            esp_cod = b.espacio.codigo if b.espacio else "VIRTUAL"
            esp_tipo = b.espacio.tipo if b.espacio else "VIRTUAL"
            ws_sicse.append([
                periodo_codigo,
                b.asignacion.paralelo.nivel,
                b.asignacion.paralelo.codigo,
                getattr(b.franja.jornada, "value", str(b.franja.jornada)),
                b.asignacion.asignatura.codigo,
                b.asignacion.asignatura.nombre,
                b.asignacion.docente.nombres,
                b.asignacion.docente.cedula,
                dia_nom,
                b.franja.hora_inicio,
                b.franja.hora_fin,
                esp_cod,
                esp_tipo,
                "SI" if b.fijado_manualmente else "NO",
            ])

            doc_key = (
                b.asignacion.docente.cedula,
                b.asignacion.docente.nombres,
                b.asignacion.docente.max_horas_docencia,
            )
            horas_por_docente[doc_key] = horas_por_docente.get(doc_key, 0) + b.franja.duracion_horas
            uso_espacios[esp_cod] = uso_espacios.get(esp_cod, 0) + b.franja.duracion_horas

        ws_doc = wb.create_sheet("Resumen_Docentes")
        ws_doc.append(["Cédula", "Docente", "Horas Clase Asignadas", "Tope Permitido", "Estado"])
        for (ced, nom, tope), hrs in horas_por_docente.items():
            estado = "OK" if hrs <= tope else "EXCEDIDO"
            ws_doc.append([ced, nom, hrs, tope, estado])

        ws_esp = wb.create_sheet("Ocupacion_Espacios")
        ws_esp.append(["Espacio Físico", "Horas Ocupadas/Semana"])
        for cod, hrs in uso_espacios.items():
            ws_esp.append([cod, hrs])

        for ws in [ws_sicse, ws_doc, ws_esp]:
            for cell in ws[1]:
                cell.fill = header_fill
                cell.font = header_font
            for col in ws.columns:
                ws.column_dimensions[col[0].column_letter].width = 22

        stream = BytesIO()
        wb.save(stream)
        stream.seek(0)
        return stream
