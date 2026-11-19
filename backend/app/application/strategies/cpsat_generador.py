from collections import defaultdict
from typing import Dict, List, Optional, Set, Tuple
from ortools.sat.python import cp_model

from app.domain.entities.enums import ModalidadAsignatura, TipoEspacio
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
    Patrón STRATEGY (Motor Matemático Google OR-Tools CP-SAT):
    - Restricciones duras: cero cruces (docente, paralelo, espacio), jornada,
      laboratorios/aforo, tope real de horas docentes (20h), disponibilidad docente
      y respeto de bloques fijados o de otros niveles.
    - Restricciones blandas: distribuye sesiones de una misma asignatura en días
      distintos (evita bloques de 4-6h seguidas el mismo día).
    - Diagnóstico accionable previo en caso de imposibilidad matemática.
    """

    def _diagnosticar_viabilidad(
        self,
        asignaciones: List[AsignacionAcademica],
        franjas: List[FranjaHoraria],
        espacios: List[EspacioFisico],
        bloques_fijos: List[BloqueHorario],
        indisponibilidades: Set[Tuple[int, int]],
    ) -> None:
        # 1. Validar tope de horas por docente (fijas + nuevas)
        horas_docente: Dict[int, int] = defaultdict(int)
        docente_ref = {}
        for bf in bloques_fijos:
            horas_docente[bf.asignacion.docente.id] += bf.franja.duracion_horas
            docente_ref[bf.asignacion.docente.id] = bf.asignacion.docente

        for asig in asignaciones:
            fijas_esta = sum(bf.franja.duracion_horas for bf in bloques_fijos if bf.asignacion.id == asig.id)
            faltantes = max(0, asig.asignatura.horas_semanales - fijas_esta)
            horas_docente[asig.docente.id] += faltantes
            docente_ref[asig.docente.id] = asig.docente

        for doc_id, total_h in horas_docente.items():
            doc = docente_ref[doc_id]
            if total_h > doc.max_horas_docencia:
                raise ValueError(
                    f"Cuello de botella docente: {doc.nombres} tiene {total_h}h semanales asignadas, "
                    f"pero su tope permitido de docencia es {doc.max_horas_docencia}h."
                )

        # 2. Validar existencia de laboratorios/aulas con aforo suficiente
        labs = [e for e in espacios if e.tipo == TipoEspacio.LABORATORIO]
        for asig in asignaciones:
            if asig.asignatura.modalidad == ModalidadAsignatura.VIRTUAL:
                continue
            compatibles = [
                e for e in espacios
                if e.capacidad >= asig.paralelo.num_estudiantes
                and (not asig.asignatura.requiere_laboratorio or e.tipo == TipoEspacio.LABORATORIO)
            ]
            if not compatibles:
                tipo_req = "LABORATORIO" if asig.asignatura.requiere_laboratorio else "AULA"
                raise ValueError(
                    f"Cuello de botella de infraestructura: '{asig.asignatura.nombre}' "
                    f"(Nivel {asig.paralelo.nivel}-{asig.paralelo.codigo}, {asig.paralelo.num_estudiantes} est.) "
                    f"requiere {tipo_req} y no existe ningún espacio con capacidad suficiente."
                )

        # 3. Validar capacidad global de horas de laboratorio
        horas_lab_req = sum(
            max(0, a.asignatura.horas_semanales - sum(bf.franja.duracion_horas for bf in bloques_fijos if bf.asignacion.id == a.id))
            for a in asignaciones
            if a.asignatura.requiere_laboratorio and a.asignatura.modalidad != ModalidadAsignatura.VIRTUAL
        )
        capacidad_lab_total = len(labs) * sum(f.duracion_horas for f in franjas)
        if horas_lab_req > capacidad_lab_total:
            raise ValueError(
                f"Cuello de botella de laboratorios: se requieren {horas_lab_req}h de laboratorio, "
                f"pero los {len(labs)} laboratorios disponibles solo cubren {capacidad_lab_total}h."
            )

    def generar(
        self,
        periodo: PeriodoAcademico,
        asignaciones: List[AsignacionAcademica],
        franjas: List[FranjaHoraria],
        espacios: List[EspacioFisico],
        bloques_fijos: List[BloqueHorario],
        indisponibilidades: Optional[Set[Tuple[int, int]]] = None,
    ) -> List[BloqueHorario]:
        indisp = indisponibilidades or set()
        self._diagnosticar_viabilidad(asignaciones, franjas, espacios, bloques_fijos, indisp)

        model = cp_model.CpModel()
        x = {}  # (asig_id, franja_id, espacio_id_o_0) -> BoolVar

        ocupado_docente = {(b.asignacion.docente.id, b.franja.id) for b in bloques_fijos}
        ocupado_paralelo = {(b.asignacion.paralelo.id, b.franja.id) for b in bloques_fijos}
        ocupado_espacio = {(b.espacio.id, b.franja.id) for b in bloques_fijos if b.espacio}

        fijas_por_asig = defaultdict(int)
        for b in bloques_fijos:
            fijas_por_asig[b.asignacion.id] += 1

        espacio_por_id = {e.id: e for e in espacios}
        franja_por_id = {f.id: f for f in franjas}
        asig_por_id = {a.id: a for a in asignaciones}

        # 1. Crear variables solo para combinaciones válidas
        for a in asignaciones:
            es_virtual = a.asignatura.modalidad == ModalidadAsignatura.VIRTUAL
            espacios_validos = [None] if es_virtual else [
                e for e in espacios
                if e.capacidad >= a.paralelo.num_estudiantes
                and (not a.asignatura.requiere_laboratorio or e.tipo == TipoEspacio.LABORATORIO)
            ]
            franjas_validas = [f for f in franjas if f.jornada == a.paralelo.jornada]

            for f in franjas_validas:
                if (a.docente.id, f.id) in ocupado_docente:
                    continue
                if (a.docente.id, f.id) in indisp:
                    continue
                if (a.paralelo.id, f.id) in ocupado_paralelo:
                    continue
                for e in espacios_validos:
                    eid = e.id if e else 0
                    if e and (e.id, f.id) in ocupado_espacio:
                        continue
                    x[(a.id, f.id, eid)] = model.NewBoolVar(f"x_{a.id}_{f.id}_{eid}")

        # 2. Cubrir exactamente las horas semanales faltantes de cada asignación
        for a in asignaciones:
            bloques_necesarios = (a.asignatura.horas_semanales // a.asignatura.duracion_bloque) - fijas_por_asig[a.id]
            if bloques_necesarios <= 0:
                continue
            vars_asig = [var for (aid, _, _), var in x.items() if aid == a.id]
            if len(vars_asig) < bloques_necesarios:
                raise ValueError(
                    f"Sin franjas suficientes para '{a.asignatura.nombre}' (Nivel {a.paralelo.nivel}-{a.paralelo.codigo}) "
                    f"con {a.docente.nombres}. Revisa su disponibilidad horaria o jornada {a.paralelo.jornada.value}."
                )
            model.Add(sum(vars_asig) == bloques_necesarios)

        # 3. Cero cruces por Docente, Paralelo y Espacio en la misma franja
        por_doc_franja = defaultdict(list)
        por_par_franja = defaultdict(list)
        por_esp_franja = defaultdict(list)
        por_asig_dia = defaultdict(list)

        for (aid, fid, eid), var in x.items():
            a = asig_por_id[aid]
            f = franja_por_id[fid]
            por_doc_franja[(a.docente.id, fid)].append(var)
            por_par_franja[(a.paralelo.id, fid)].append(var)
            if eid != 0:
                por_esp_franja[(eid, fid)].append(var)
            por_asig_dia[(aid, f.dia_semana)].append(var)

        for vars_grupo in por_doc_franja.values():
            model.Add(sum(vars_grupo) <= 1)
        for vars_grupo in por_par_franja.values():
            model.Add(sum(vars_grupo) <= 1)
        for vars_grupo in por_esp_franja.values():
            model.Add(sum(vars_grupo) <= 1)

        # 4. Restricción blanda de calidad: evitar repetir la misma materia el mismo día
        penalizaciones = []
        for (aid, dia), vars_dia in por_asig_dia.items():
            if len(vars_dia) > 1:
                exceso = model.NewIntVar(0, len(vars_dia), f"pen_{aid}_{dia}")
                model.Add(exceso >= sum(vars_dia) - 1)
                penalizaciones.append(exceso)

        if penalizaciones:
            model.Minimize(sum(penalizaciones))

        # 5. Resolver con CP-SAT
        solver = cp_model.CpSolver()
        solver.parameters.max_time_in_seconds = 10.0
        status = solver.Solve(model)

        if status not in (cp_model.OPTIMAL, cp_model.FEASIBLE):
            raise ValueError(
                "No existe combinación sin cruces con las restricciones actuales. "
                "Revisa si algún docente tiene demasiadas franjas bloqueadas o faltan laboratorios en esa jornada."
            )

        nuevos_bloques: List[BloqueHorario] = []
        for (aid, fid, eid), var in x.items():
            if solver.Value(var) == 1:
                nuevos_bloques.append(
                    BloqueHorario(
                        id=None,
                        periodo_id=periodo.id,
                        asignacion=asig_por_id[aid],
                        franja=franja_por_id[fid],
                        espacio=espacio_por_id[eid] if eid != 0 else None,
                        fijado_manualmente=False,
                    )
                )
        return nuevos_bloques