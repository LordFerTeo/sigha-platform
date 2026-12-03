from typing import List, Optional, Set, Tuple
from sqlalchemy.orm import Session

from app.domain.entities.enums import (
    EstadoPeriodo,
    Jornada,
    ModalidadAsignatura,
    RolUsuario,
    TipoEspacio,
)
from app.domain.entities.modelos import (
    AsignacionAcademica,
    Asignatura,
    BloqueHorario,
    Docente,
    EspacioFisico,
    FranjaHoraria,
    Paralelo,
    PeriodoAcademico,
)
from app.domain.interfaces.contratos import IRepositorioHorarios
from app.infrastructure.database.orm_models import (
    AsignacionAcademicaORM,
    BloqueHorarioORM,
    DocenteDisponibilidadORM,
    EspacioFisicoORM,
    FranjaHorariaORM,
    ParaleloORM,
    PeriodoORM,
)


class RepositorioHorariosSQL(IRepositorioHorarios):
    def __init__(self, db: Session):
        self.db = db

    def obtener_periodo(self, periodo_id: int) -> Optional[PeriodoAcademico]:
        p = self.db.query(PeriodoORM).filter(PeriodoORM.id == periodo_id).first()
        if not p:
            return None
        return PeriodoAcademico(id=p.id, codigo=p.codigo, estado=EstadoPeriodo(p.estado))

    def _map_paralelo(self, p: ParaleloORM) -> Paralelo:
        return Paralelo(
            id=p.id,
            carrera_id=p.carrera_id,
            periodo_id=p.periodo_id,
            nivel=p.nivel,
            codigo=p.codigo,
            jornada=Jornada(p.jornada),
            num_estudiantes=p.num_estudiantes,
        )

    def _map_franja(self, f: FranjaHorariaORM) -> FranjaHoraria:
        return FranjaHoraria(
            id=f.id,
            periodo_id=f.periodo_id,
            jornada=Jornada(f.jornada),
            dia_semana=f.dia_semana,
            hora_inicio=f.hora_inicio,
            hora_fin=f.hora_fin,
            duracion_horas=f.duracion_horas,
        )

    def _map_espacio(self, e: Optional[EspacioFisicoORM]) -> Optional[EspacioFisico]:
        if not e:
            return None
        return EspacioFisico(
            id=e.id,
            codigo=e.codigo,
            tipo=TipoEspacio(e.tipo),
            capacidad=e.capacidad,
            tiene_proyector=e.tiene_proyector,
        )

    def map_asignacion(self, a: AsignacionAcademicaORM) -> AsignacionAcademica:
        docente = Docente(
            id=a.docente.id,
            cedula=a.docente.cedula,
            nombres=a.docente.nombres,
            correo=a.docente.correo,
            rol=RolUsuario(a.docente.rol),
            titulo=a.docente.titulo or "Ing.",
            horas_contrato=a.docente.horas_contrato or 40,
            max_horas_docencia=a.docente.max_horas_docencia or 20,
        )
        asignatura = Asignatura(
            id=a.asignatura.id,
            carrera_id=a.asignatura.carrera_id,
            nivel=a.asignatura.nivel,
            codigo=a.asignatura.codigo,
            nombre=a.asignatura.nombre,
            horas_semanales=a.asignatura.horas_semanales,
            requiere_laboratorio=a.asignatura.requiere_laboratorio,
            modalidad=ModalidadAsignatura(a.asignatura.modalidad or "PRESENCIAL"),
            duracion_bloque=a.asignatura.duracion_bloque or 2,
        )
        return AsignacionAcademica(
            id=a.id,
            periodo_id=a.periodo_id,
            paralelo=self._map_paralelo(a.paralelo),
            asignatura=asignatura,
            docente=docente,
        )

    def listar_asignaciones(self, periodo_id: int) -> List[AsignacionAcademica]:
        rows = (
            self.db.query(AsignacionAcademicaORM)
            .filter(AsignacionAcademicaORM.periodo_id == periodo_id)
            .all()
        )
        return [self.map_asignacion(r) for r in rows]

    def listar_franjas(self, periodo_id: int) -> List[FranjaHoraria]:
        rows = (
            self.db.query(FranjaHorariaORM)
            .filter(FranjaHorariaORM.periodo_id == periodo_id)
            .all()
        )
        return [self._map_franja(r) for r in rows]

    def listar_espacios(self, institucion_id: Optional[int] = None) -> List[EspacioFisico]:
        query = self.db.query(EspacioFisicoORM)
        if institucion_id is not None:
            query = query.filter(EspacioFisicoORM.institucion_id == institucion_id)
        return [self._map_espacio(e) for e in query.all()]

    def obtener_institucion_id_periodo(self, periodo_id: int) -> Optional[int]:
        p = self.db.query(PeriodoORM).filter(PeriodoORM.id == periodo_id).first()
        return p.institucion_id if p else None

    def listar_indisponibilidades(self, periodo_id: int) -> Set[Tuple[int, int]]:
        rows = (
            self.db.query(DocenteDisponibilidadORM)
            .filter(
                DocenteDisponibilidadORM.periodo_id == periodo_id,
                DocenteDisponibilidadORM.disponible == False,  # noqa: E712
            )
            .all()
        )
        return {(r.docente_id, r.franja_id) for r in rows}

    def listar_bloques_periodo(self, periodo_id: int) -> List[BloqueHorario]:
        rows = (
            self.db.query(BloqueHorarioORM)
            .filter(BloqueHorarioORM.periodo_id == periodo_id)
            .all()
        )
        return [
            BloqueHorario(
                id=b.id,
                periodo_id=b.periodo_id,
                asignacion=self.map_asignacion(b.asignacion),
                franja=self._map_franja(b.franja),
                espacio=self._map_espacio(b.espacio),
                fijado_manualmente=b.fijado_manualmente,
            )
            for b in rows
        ]

    def guardar_bloque(self, bloque: BloqueHorario) -> BloqueHorario:
        orm_obj = BloqueHorarioORM(
            periodo_id=bloque.periodo_id,
            asignacion_id=bloque.asignacion.id,
            docente_id=bloque.asignacion.docente.id,
            paralelo_id=bloque.asignacion.paralelo.id,
            espacio_id=bloque.espacio.id if bloque.espacio else None,
            franja_id=bloque.franja.id,
            fijado_manualmente=bloque.fijado_manualmente,
        )
        self.db.add(orm_obj)
        self.db.commit()
        self.db.refresh(orm_obj)
        bloque.id = orm_obj.id
        return bloque

    def eliminar_bloques_no_fijos(self, periodo_id: int, nivel: Optional[int] = None) -> None:
        bloques = (
            self.db.query(BloqueHorarioORM)
            .filter(
                BloqueHorarioORM.periodo_id == periodo_id,
                BloqueHorarioORM.fijado_manualmente == False,  # noqa: E712
            )
            .all()
        )
        for b in bloques:
            if nivel is None or b.asignacion.paralelo.nivel == nivel:
                self.db.delete(b)
        self.db.commit()