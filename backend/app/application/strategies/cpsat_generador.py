from typing import Dict, List, Optional, Tuple
from ortools.sat.python import cp_model
from app.domain.entities.enums import ModalidadAsignatura
from app.domain.entities.modelos import (
    AsignacionAcademica,
    BloqueHorario,
    EspacioFisico,
    FranjaHoraria,
    PeriodoAcademico,
)
from app.domain.interfaces.contratos import IGeneradorHorariosStrategy


class CPSATGeneradorStrategy(IGeneradorHorariosStrategy):
    """
    Motor matemático de satisfacción de restricciones (CP-SAT).
    Garantiza 0 cruces de docente, espacio y paralelo, respeta jornadas,
    laboratorios, topes de horas docentes y bloques ya ocupados por otros niveles.
    """

    def generar(
        self,
        periodo: PeriodoAcademico,
        asignaciones_pendientes: List[AsignacionAcademica],
        bloques_ocupados: List[BloqueHorario],
        franjas_disponibles: List[FranjaHoraria],
        espacios_disponibles: List[EspacioFisico],
    ) -> List[BloqueHorario]:
        if not periodo.permite_edicion():
            raise ValueError(f"Periodo {periodo.codigo} cerrado; no se pueden generar horarios.")

        if not asignaciones_pendientes:
            return []

        model = cp_model.CpModel()

        # Indexar ocupaciones previas (ej. niveles ya generados o bloques fijados)
        docente_ocupado = {(b.asignacion.docente.id, b.franja.id) for b in bloques_ocupados}
        paralelo_ocupado = {(b.asignacion.paralelo.id, b.franja.id) for b in bloques_ocupados}
        espacio_ocupado = {
            (b.espacio.id, b.franja.id) for b in bloques_ocupados if b.espacio is not None
        }

        # Variables booleanas x[(asig_idx, franja_id, espacio_id)]
        # espacio_id = -1 representa aula virtual
        variables: Dict[Tuple[int, int, int], cp_model.IntVar] = {}

        for a_idx, asig in enumerate(asignaciones_pendientes):
            es_virtual = asig.asignatura.modalidad == ModalidadAsignatura.VIRTUAL
            espacios_validos: List[Optional[EspacioFisico]] = (
                [None]
                if es_virtual
                else [
                    e
                    for e in espacios_disponibles
                    if e.soporta_grupo(
                        asig.paralelo.num_estudiantes,
                        asig.asignatura.requiere_laboratorio,
                    )
                ]
            )

            if not espacios_validos:
                raise ValueError(
                    f"Sin espacios físicos compatibles para '{asig.asignatura.nombre}' "
                    f"(Paralelo {asig.paralelo.nivel}-{asig.paralelo.codigo}, "
                    f"Lab={asig.asignatura.requiere_laboratorio})."
                )

            franjas_validas = [
                f for f in franjas_disponibles if f.jornada == asig.paralelo.jornada
            ]

            for f in franjas_validas:
                if (asig.docente.id, f.id) in docente_ocupado:
                    continue
                if (asig.paralelo.id, f.id) in paralelo_ocupado:
                    continue

                for esp in espacios_validos:
                    esp_id = -1 if esp is None else esp.id
                    if esp is not None and (esp.id, f.id) in espacio_ocupado:
                        continue

                    var = model.NewBoolVar(f"x_a{a_idx}_f{f.id}_e{esp_id}")
                    variables[(a_idx, f.id, esp_id)] = var

        # 1. Cada asignación debe cubrir exactamente sus bloques semanales requeridos
        for a_idx, asig in enumerate(asignaciones_pendientes):
            bloques_requeridos = max(
                1, asig.asignatura.horas_semanales // asig.asignatura.duracion_bloque
            )
            vars_asig = [
                v for (ai, _, _), v in variables.items() if ai == a_idx
            ]
            if len(vars_asig) < bloques_requeridos:
                raise ValueError(
                    f"No hay suficientes franjas libres para '{asig.asignatura.nombre}' "
                    f"en Paralelo {asig.paralelo.nivel}-{asig.paralelo.codigo}."
                )
            model.Add(sum(vars_asig) == bloques_requeridos)

            # Evitar repetir la misma materia dos veces el mismo día si requiere <= 5 sesiones
            if bloques_requeridos <= 5:
                dias = {f.dia_semana for f in franjas_disponibles}
                franjas_por_dia = {
                    d: {f.id for f in franjas_disponibles if f.dia_semana == d}
                    for d in dias
                }
                for d, f_ids in franjas_por_dia.items():
                    vars_dia = [
                        v
                        for (ai, fid, _), v in variables.items()
                        if ai == a_idx and fid in f_ids
                    ]
                    if vars_dia:
                        model.Add(sum(vars_dia) <= 1)

        # 2. Cero cruces de Docente por franja
        docentes_ids = {a.docente.id for a in asignaciones_pendientes}
        franjas_ids = {f.id for f in franjas_disponibles}
        for d_id in docentes_ids:
            for f_id in franjas_ids:
                vars_df = [
                    v
                    for (ai, fid, _), v in variables.items()
                    if fid == f_id and asignaciones_pendientes[ai].docente.id == d_id
                ]
                if len(vars_df) > 1:
                    model.Add(sum(vars_df) <= 1)

        # 3. Cero cruces de Paralelo por franja
        paralelos_ids = {a.paralelo.id for a in asignaciones_pendientes}
        for p_id in paralelos_ids:
            for f_id in franjas_ids:
                vars_pf = [
                    v
                    for (ai, fid, _), v in variables.items()
                    if fid == f_id and asignaciones_pendientes[ai].paralelo.id == p_id
                ]
                if len(vars_pf) > 1:
                    model.Add(sum(vars_pf) <= 1)

        # 4. Cero cruces de Espacio Físico por franja
        espacios_ids = {e.id for e in espacios_disponibles if e.id is not None}
        for e_id in espacios_ids:
            for f_id in franjas_ids:
                vars_ef = [
                    v
                    for (_, fid, eid), v in variables.items()
                    if fid == f_id and eid == e_id
                ]
                if len(vars_ef) > 1:
                    model.Add(sum(vars_ef) <= 1)

        # 5. Respetar tope máximo de horas de docencia por profesor
        for d_id in docentes_ids:
            docente_obj = next(
                a.docente for a in asignaciones_pendientes if a.docente.id == d_id
            )
            horas_previas = sum(
                b.franja.duracion_horas
                for b in bloques_ocupados
                if b.asignacion.docente.id == d_id
            )
            franja_dur = {f.id: f.duracion_horas for f in franjas_disponibles}
            vars_doc = [
                v * franja_dur[fid]
                for (ai, fid, _), v in variables.items()
                if asignaciones_pendientes[ai].docente.id == d_id
            ]
            if vars_doc:
                model.Add(horas_previas + sum(vars_doc) <= docente_obj.max_horas_docencia)

        # Resolver modelo
        solver = cp_model.CpSolver()
        solver.parameters.max_time_in_seconds = 10.0
        status = solver.Solve(model)

        if status not in (cp_model.OPTIMAL, cp_model.FEASIBLE):
            raise ValueError(
                "No existe combinación matemática sin cruces con las restricciones actuales. "
                "Revise disponibilidad de laboratorios o tope de horas docentes."
            )

        # Construir objetos BloqueHorario resultantes
        franja_map = {f.id: f for f in franjas_disponibles}
        espacio_map = {e.id: e for e in espacios_disponibles if e.id is not None}
        nuevos_bloques: List[BloqueHorario] = []

        for (a_idx, f_id, e_id), var in variables.items():
            if solver.Value(var) == 1:
                nuevos_bloques.append(
                    BloqueHorario(
                        id=None,
                        periodo_id=periodo.id,
                        asignacion=asignaciones_pendientes[a_idx],
                        franja=franja_map[f_id],
                        espacio=None if e_id == -1 else espacio_map[e_id],
                        fijado_manualmente=False,
                    )
                )

        return nuevos_bloques
