from typing import List, Optional
from sqlalchemy.orm import Session
from app.domain.entities.enums import EstadoPeriodo, Jornada, ModalidadAsignatura, TipoEspacio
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
    EspacioFisicoORM,
    FranjaHorariaORM,
    PeriodoORM,
)


class RepositorioHorariosSQL(IRepositorioHorarios):
    def __init__(self, db: Session):
        self.db = db

    def _map_docente(self, u) -> Docente:
        return Docente(
            id=u.id,
            cedula=u.cedula,
            nombres=u.nombres,
            correo=u.correo,
            titulo=u.titulo or "Ing.",
            horas_contrato=u.horas_contrato,
            max_horas_docencia=u.max_horas_docencia,
            carreras_asignadas=[u.carrera_id] if u.carrera_id else [],
        )

    def _map_paralelo(self, p) -> Paralelo:
        return Paralelo(
            id=p.id,
            carrera_id=p.carrera_id,
            periodo_id=p.periodo_id,
            nivel=p.nivel,
            codigo=p.codigo,
            jornada=Jornada(p.jornada),
            num_estudiantes=p.num_estudiantes,
        )

    def _map_asignatura(self, a) -> Asignatura:
        return Asignatura(
            id=a.id,
            carrera_id=a.carrera_id,
            nivel=a.nivel,
            codigo=a.codigo,
            nombre=a.nombre,
            horas_semanales=a.horas_semanales,
            requiere_laboratorio=a.requiere_laboratorio,
            modalidad=ModalidadAsignatura(a.modalidad),
            duracion_bloque=a.duracion_bloque,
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

    def map_asignacion(self, a: AsignacionAcademicaORM) -> AsignacionAcademica:
        return AsignacionAcademica(
            id=a.id,
            periodo_id=a.periodo_id,
            paralelo=self._map_paralelo(a.paralelo),
            asignatura=self._map_asignatura(a.asignatura),
            docente=self._map_docente(a.docente),
        )

    def obtener_periodo(self, periodo_id: int) -> Optional[PeriodoAcademico]:
        p = self.db.query(PeriodoORM).filter(PeriodoORM.id == periodo_id).first()
        if not p:
            return None
        return PeriodoAcademico(id=p.id, codigo=p.codigo, estado=EstadoPeriodo(p.estado))

    def listar_bloques_periodo(self, periodo_id: int) -> List[BloqueHorario]:
        filas = self.db.query(BloqueHorarioORM).filter(BloqueHorarioORM.periodo_id == periodo_id).all()
        resultado = []
        for f in filas:
            resultado.append(
                BloqueHorario(
                    id=f.id,
                    periodo_id=f.periodo_id,
                    asignacion=self.map_asignacion(f.asignacion),
                    franja=self._map_franja(f.franja),
                    espacio=self._map_espacio(f.espacio),
                    fijado_manualmente=f.fijado_manualmente,
                )
            )
        return resultado

    def guardar_bloques(self, bloques: List[BloqueHorario]) -> List[BloqueHorario]:
        registros = []
        for b in bloques:
            orm = BloqueHorarioORM(
                periodo_id=b.periodo_id,
                asignacion_id=b.asignacion.id,
                docente_id=b.asignacion.docente.id,
                paralelo_id=b.asignacion.paralelo.id,
                espacio_id=b.espacio.id if b.espacio else None,
                franja_id=b.franja.id,
                fijado_manualmente=b.fijado_manualmente,
            )
            self.db.add(orm)
            registros.append((b, orm))
        self.db.commit()
        for b, orm in registros:
            self.db.refresh(orm)
            b.id = orm.id
        return bloques

    def eliminar_no_fijados(self, periodo_id: int, nivel: Optional[int] = None) -> None:
        filas = (
            self.db.query(BloqueHorarioORM)
            .filter(
                BloqueHorarioORM.periodo_id == periodo_id,
                BloqueHorarioORM.fijado_manualmente == False,
            )
            .all()
        )
        for f in filas:
            if nivel is None or f.asignacion.paralelo.nivel == nivel:
                self.db.delete(f)
        self.db.commit()

    def listar_asignaciones(self, periodo_id: int) -> List[AsignacionAcademica]:
        filas = (
            self.db.query(AsignacionAcademicaORM)
            .filter(AsignacionAcademicaORM.periodo_id == periodo_id)
            .all()
        )
        return [self.map_asignacion(f) for f in filas]

    def listar_franjas(self, periodo_id: int) -> List[FranjaHoraria]:
        filas = self.db.query(FranjaHorariaORM).filter(FranjaHorariaORM.periodo_id == periodo_id).all()
        return [self._map_franja(f) for f in filas]

    def listar_espacios(self) -> List[EspacioFisico]:
        filas = self.db.query(EspacioFisicoORM).all()
        return [self._map_espacio(e) for e in filas]
