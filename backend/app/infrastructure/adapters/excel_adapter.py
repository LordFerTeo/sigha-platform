from io import BytesIO
from typing import Dict, List, Optional, Tuple
import openpyxl
from fastapi import HTTPException
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from sqlalchemy.orm import Session

from app.infrastructure.database.orm_models import (
    AsignacionAcademicaORM,
    AsignaturaORM,
    CarreraORM,
    EspacioFisicoORM,
    ParaleloORM,
    PeriodoORM,
    UsuarioORM,
)
from app.infrastructure.security import (
    generar_clave_temporal,
    hash_password,
    validar_cedula_ecuatoriana,
    validar_correo,
)


class ExcelSighaAdapter:
    """
    Patrón Estructural ADAPTER:
    Traduce hojas de cálculo Excel administrativas (.xlsx) hacia el modelo
    relacional de SIGHA con validación por fila, genera plantillas estandarizadas
    y exporta reportes White-Label listos para el sistema institucional (SICSE).
    """

    @staticmethod
    def generar_plantilla_excel() -> BytesIO:
        wb = openpyxl.Workbook()
        header_fill = PatternFill(start_color="0F172A", end_color="0F172A", fill_type="solid")
        header_font = Font(color="FFFFFF", bold=True)

        # Hoja 1: Docentes (cédula válida Módulo 10 y correo neutro)
        ws_doc = wb.active
        ws_doc.title = "Docentes"
        ws_doc.append(["cedula", "nombres", "correo", "titulo", "max_horas_docencia"])
        ws_doc.append([
            "1315550002",
            "Ing. María Fernanda López",
            "mlopez@institucion.edu.ec",
            "Mgtr. en Sistemas",
            20,
        ])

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
        ws_asig.append([2, "A", "TI-201", "Estructura de Datos", 6, "SI", "1315550002"])

        for ws in [ws_doc, ws_esp, ws_par, ws_asig]:
            for cell in ws[1]:
                cell.fill = header_fill
                cell.font = header_font
            for col in ws.columns:
                ws.column_dimensions[col[0].column_letter].width = 25

        stream = BytesIO()
        wb.save(stream)
        stream.seek(0)
        return stream

    @staticmethod
    def importar_desde_excel(
        contenido_bytes: bytes,
        periodo_id: int,
        db: Session,
        carrera_id: Optional[int] = None,
    ) -> Tuple[int, int, List[str]]:
        wb = openpyxl.load_workbook(BytesIO(contenido_bytes), data_only=True)
        periodo = db.query(PeriodoORM).filter(PeriodoORM.id == periodo_id).first()
        if not periodo:
            raise ValueError("Periodo académico no encontrado.")

        inst_id = periodo.institucion_id
        if carrera_id is not None:
            carrera = (
                db.query(CarreraORM)
                .filter(CarreraORM.id == carrera_id, CarreraORM.institucion_id == inst_id)
                .first()
            )
            if not carrera:
                raise ValueError("La carrera destino seleccionada no existe en tu institución.")
        else:
            carrera = db.query(CarreraORM).filter(CarreraORM.institucion_id == inst_id).first()
            if not carrera:
                carrera = CarreraORM(institucion_id=inst_id, codigo=f"GEN-{inst_id}", nombre="Carrera General")
                db.add(carrera)
                db.flush()
        carrera_id = carrera.id

        creados = 0
        asignaciones_creadas = 0
        advertencias: List[str] = []

        if "Docentes" in wb.sheetnames:
            ws = wb["Docentes"]
            for idx, row in enumerate(ws.iter_rows(min_row=2, values_only=True), start=2):
                if not row or not row[0]:
                    continue
                try:
                    cedula = validar_cedula_ecuatoriana(str(row[0]).strip())
                    nombres = str(row[1] or "").strip()
                    if len(nombres) < 5:
                        raise ValueError("Nombre demasiado corto.")
                    correo = validar_correo(str(row[2] or "").strip())
                    titulo = str(row[3] or "Ing.").strip()
                    max_h = int(row[4] or 20)
                    if max_h < 1 or max_h > 40:
                        raise ValueError("Tope de horas fuera de rango (1–40).")
                except (HTTPException, ValueError) as exc:
                    detalle = exc.detail if isinstance(exc, HTTPException) else str(exc)
                    advertencias.append(f"Docentes fila {idx}: omitida ({detalle})")
                    continue

                existe = (
                    db.query(UsuarioORM)
                    .filter((UsuarioORM.cedula == cedula) | (UsuarioORM.correo.ilike(correo)))
                    .first()
                )
                if not existe:
                    clave_temp = generar_clave_temporal(cedula)
                    db.add(
                        UsuarioORM(
                            institucion_id=inst_id,
                            cedula=cedula,
                            nombres=nombres,
                            correo=correo,
                            password_hash=hash_password(clave_temp),
                            rol="DOCENTE",
                            titulo=titulo,
                            horas_contrato=40,
                            max_horas_docencia=max_h,
                            carrera_id=carrera_id,
                            debe_cambiar_clave=True,
                            activo=True,
                        )
                    )
                    creados += 1
            db.flush()

        if "Espacios" in wb.sheetnames:
            ws = wb["Espacios"]
            for idx, row in enumerate(ws.iter_rows(min_row=2, values_only=True), start=2):
                if not row or not row[0]:
                    continue
                codigo = str(row[0]).strip()
                tipo = str(row[1] or "AULA").strip().upper()
                capacidad = int(row[2] or 35)
                if tipo not in ("AULA", "LABORATORIO"):
                    tipo = "AULA"
                if capacidad < 5 or capacidad > 200:
                    advertencias.append(f"Espacios fila {idx} ({codigo}): capacidad ajustada a 35.")
                    capacidad = 35
                if not db.query(EspacioFisicoORM).filter(EspacioFisicoORM.codigo.ilike(codigo)).first():
                    db.add(
                        EspacioFisicoORM(
                            institucion_id=inst_id,
                            codigo=codigo,
                            tipo=tipo,
                            capacidad=capacidad,
                            tiene_proyector=True,
                        )
                    )
                    creados += 1
            db.flush()

        if "Paralelos" in wb.sheetnames:
            ws = wb["Paralelos"]
            for idx, row in enumerate(ws.iter_rows(min_row=2, values_only=True), start=2):
                if not row or row[0] is None:
                    continue
                nivel = int(row[0])
                codigo = str(row[1] or "A").strip().upper()
                jornada = str(row[2] or "MATUTINA").strip().upper()
                est = int(row[3] or 30)
                if jornada not in ("MATUTINA", "VESPERTINA"):
                    jornada = "MATUTINA"
                existe = (
                    db.query(ParaleloORM)
                    .filter(
                        ParaleloORM.periodo_id == periodo_id,
                        ParaleloORM.carrera_id == carrera_id,
                        ParaleloORM.nivel == nivel,
                        ParaleloORM.codigo == codigo,
                        ParaleloORM.jornada == jornada,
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
            for idx, row in enumerate(ws.iter_rows(min_row=2, values_only=True), start=2):
                if not row or row[0] is None:
                    continue
                nivel = int(row[0])
                par_cod = str(row[1] or "A").strip().upper()
                mat_cod = str(row[2] or "").strip().upper()
                mat_nom = str(row[3] or "").strip()
                horas_sem = int(row[4] or 4)
                req_lab = str(row[5] or "").strip().upper() in ("SI", "SÍ", "TRUE", "1")
                ced_doc = str(row[6] or "").strip()

                if not mat_cod or not mat_nom:
                    advertencias.append(f"Asignaturas fila {idx}: código o nombre vacío.")
                    continue

                asig = (
                    db.query(AsignaturaORM)
                    .filter(AsignaturaORM.carrera_id == carrera_id, AsignaturaORM.codigo == mat_cod)
                    .first()
                )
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
                        ParaleloORM.carrera_id == carrera_id,
                        ParaleloORM.nivel == nivel,
                        ParaleloORM.codigo == par_cod,
                    )
                    .first()
                )
                docente = (
                    db.query(UsuarioORM)
                    .filter(UsuarioORM.institucion_id == inst_id, UsuarioORM.cedula == ced_doc)
                    .first()
                )

                if not paralelo or not docente:
                    advertencias.append(
                        f"Asignaturas fila {idx} ({mat_cod}): paralelo o docente ({ced_doc}) no encontrado."
                    )
                    continue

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
                    cargas_doc = (
                        db.query(AsignacionAcademicaORM)
                        .filter(
                            AsignacionAcademicaORM.periodo_id == periodo_id,
                            AsignacionAcademicaORM.docente_id == docente.id,
                        )
                        .all()
                    )
                    hrs_actuales = sum(c.asignatura.horas_semanales for c in cargas_doc if c.asignatura)
                    if hrs_actuales + asig.horas_semanales > docente.max_horas_docencia:
                        advertencias.append(
                            f"Asignaturas fila {idx} ({mat_cod}): excede tope de {docente.nombres} ({hrs_actuales}+{asig.horas_semanales}h > {docente.max_horas_docencia}h)."
                        )
                        continue
                    db.add(
                        AsignacionAcademicaORM(
                            periodo_id=periodo_id,
                            paralelo_id=paralelo.id,
                            asignatura_id=asig.id,
                            docente_id=docente.id,
                        )
                    )
                    db.flush()
                    asignaciones_creadas += 1

        db.commit()
        return creados, asignaciones_creadas, advertencias

    @staticmethod
    def exportar_horarios_excel(
        periodo_codigo: str,
        bloques: list,
        institucion_nombre: str = "SIGHA Platform",
        institucion_siglas: str = "SIGHA",
        color_primario: str = "#0F172A",
    ) -> BytesIO:
        wb = openpyxl.Workbook()
        hex_color = color_primario.lstrip("#").upper()
        if len(hex_color) != 6:
            hex_color = "0F172A"

        banner_fill = PatternFill(start_color=hex_color, end_color=hex_color, fill_type="solid")
        banner_font = Font(color="FFFFFF", bold=True, size=12)
        header_fill = PatternFill(start_color="0F172A", end_color="0F172A", fill_type="solid")
        header_font = Font(color="FFFFFF", bold=True)
        dias_txt = {1: "Lunes", 2: "Martes", 3: "Miércoles", 4: "Jueves", 5: "Viernes"}

        ws_sicse = wb.active
        ws_sicse.title = "Formato_SICSE"
        ws_sicse.append([f"{institucion_nombre} ({institucion_siglas}) — Distributivo Oficial Periodo {periodo_codigo}"])
        ws_sicse.merge_cells("A1:N1")
        ws_sicse["A1"].fill = banner_fill
        ws_sicse["A1"].font = banner_font
        ws_sicse["A1"].alignment = Alignment(horizontal="left", vertical="center")
        ws_sicse.row_dimensions[1].height = 26

        ws_sicse.append([
            "Periodo", "Nivel", "Paralelo", "Jornada", "Código Materia",
            "Asignatura", "Docente", "Cédula", "Día", "Hora Inicio",
            "Hora Fin", "Espacio Físico", "Tipo Espacio", "Fijado Manual",
        ])

        horas_por_docente: Dict[tuple, int] = {}
        uso_espacios: Dict[str, int] = {}

        for b in bloques:
            dia_nom = dias_txt.get(b.franja.dia_semana, str(b.franja.dia_semana))
            esp_cod = b.espacio.codigo if b.espacio else "VIRTUAL"
            esp_tipo = getattr(b.espacio.tipo, "value", str(b.espacio.tipo)) if b.espacio else "VIRTUAL"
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
        ws_doc.append([f"{institucion_siglas} — Auditoría de Carga Horaria Docente ({periodo_codigo})"])
        ws_doc.merge_cells("A1:E1")
        ws_doc["A1"].fill = banner_fill
        ws_doc["A1"].font = banner_font
        ws_doc.row_dimensions[1].height = 24
        ws_doc.append(["Cédula", "Docente", "Horas Clase Asignadas", "Tope Permitido", "Estado"])
        for (ced, nom, tope), hrs in horas_por_docente.items():
            estado = "OK" if hrs <= tope else "EXCEDIDO"
            ws_doc.append([ced, nom, hrs, tope, estado])

        ws_esp = wb.create_sheet("Ocupacion_Espacios")
        ws_esp.append([f"{institucion_siglas} — Ocupación Semanal de Aulas y Laboratorios ({periodo_codigo})"])
        ws_esp.merge_cells("A1:B1")
        ws_esp["A1"].fill = banner_fill
        ws_esp["A1"].font = banner_font
        ws_esp.row_dimensions[1].height = 24
        ws_esp.append(["Espacio Físico", "Horas Ocupadas/Semana"])
        for cod, hrs in uso_espacios.items():
            ws_esp.append([cod, hrs])

        thin_side = Side(style="thin", color="CBD5E1")
        cell_border = Border(left=thin_side, right=thin_side, top=thin_side, bottom=thin_side)
        zebra_fill = PatternFill(start_color="F8FAFC", end_color="F8FAFC", fill_type="solid")
        ok_fill = PatternFill(start_color="DCFCE7", end_color="DCFCE7", fill_type="solid")
        ok_font = Font(color="166534", bold=True)
        err_fill = PatternFill(start_color="FEE2E2", end_color="FEE2E2", fill_type="solid")
        err_font = Font(color="991B1B", bold=True)

        for ws in [ws_sicse, ws_doc, ws_esp]:
            ws.freeze_panes = "A3"
            max_col_letter = openpyxl.utils.get_column_letter(ws.max_column)
            ws.auto_filter.ref = f"A2:{max_col_letter}{max(2, ws.max_row)}"

            for cell in ws[2]:
                cell.fill = header_fill
                cell.font = header_font
                cell.alignment = Alignment(horizontal="center", vertical="center")
                cell.border = cell_border
            ws.row_dimensions[2].height = 22

            for r_idx in range(3, ws.max_row + 1):
                for c_idx in range(1, ws.max_column + 1):
                    cell = ws.cell(row=r_idx, column=c_idx)
                    cell.border = cell_border
                    if r_idx % 2 == 0:
                        cell.fill = zebra_fill
                    if ws.title == "Resumen_Docentes" and c_idx == 5:
                        cell.alignment = Alignment(horizontal="center", vertical="center")
                        if cell.value == "OK":
                            cell.fill = ok_fill
                            cell.font = ok_font
                        elif cell.value == "EXCEDIDO":
                            cell.fill = err_fill
                            cell.font = err_font
                    elif isinstance(cell.value, (int, float)) or str(cell.value or "") in ("A", "B", "C", "SI", "NO"):
                        cell.alignment = Alignment(horizontal="center", vertical="center")

            for col_idx in range(1, ws.max_column + 1):
                col_letter = openpyxl.utils.get_column_letter(col_idx)
                max_len = 0
                for r_idx in range(2, ws.max_row + 1):
                    val = ws.cell(row=r_idx, column=col_idx).value
                    max_len = max(max_len, len(str(val or "")))
                ws.column_dimensions[col_letter].width = min(max(max_len + 5, 13), 44)

        stream = BytesIO()
        wb.save(stream)
        stream.seek(0)
        return stream
