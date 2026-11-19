from typing import List, Optional, Set, Tuple
from app.domain.entities.enums import ModalidadAsignatura, TipoEspacio
from app.domain.entities.modelos import BloqueHorario, PeriodoAcademico
from app.domain.interfaces.contratos import ValidadorHorario


class ContextoValidacion:
    def __init__(
        self,
        periodo: PeriodoAcademico,
        nuevo_bloque: BloqueHorario,
        bloques_existentes: List[BloqueHorario],
        indisponibilidades: Optional[Set[Tuple[int, int]]] = None,
    ):
        self.periodo = periodo
        self.nuevo_bloque = nuevo_bloque
        self.bloques_existentes = bloques_existentes
        self.indisponibilidades = indisponibilidades or set()


class ValidadorPeriodoActivo(ValidadorHorario):
    def validar(self, ctx: ContextoValidacion) -> None:
        if not ctx.periodo.permite_edicion():
            raise ValueError(
                f"Operación bloqueada: El periodo '{ctx.periodo.codigo}' está {ctx.periodo.estado.value}."
            )
        super().validar(ctx)


class ValidadorDisponibilidadDocente(ValidadorHorario):
    def validar(self, ctx: ContextoValidacion) -> None:
        doc = ctx.nuevo_bloque.asignacion.docente
        franja = ctx.nuevo_bloque.franja
        if (doc.id, franja.id) in ctx.indisponibilidades:
            raise ValueError(
                f"Disponibilidad docente: {doc.nombres} tiene marcada esta franja como NO DISPONIBLE."
            )
        super().validar(ctx)


class ValidadorJornadaParalelo(ValidadorHorario):
    def validar(self, ctx: ContextoValidacion) -> None:
        paralelo = ctx.nuevo_bloque.asignacion.paralelo
        franja = ctx.nuevo_bloque.franja
        if paralelo.jornada != franja.jornada:
            raise ValueError(
                f"Incompatibilidad de jornada: El paralelo {paralelo.nivel}-{paralelo.codigo} es "
                f"{paralelo.jornada.value} y la franja pertenece a {franja.jornada.value}."
            )
        super().validar(ctx)


class ValidadorEspacioYAforo(ValidadorHorario):
    def validar(self, ctx: ContextoValidacion) -> None:
        asig = ctx.nuevo_bloque.asignacion.asignatura
        paralelo = ctx.nuevo_bloque.asignacion.paralelo
        espacio = ctx.nuevo_bloque.espacio

        if asig.modalidad == ModalidadAsignatura.VIRTUAL:
            super().validar(ctx)
            return

        if espacio is None:
            raise ValueError(f"La asignatura '{asig.nombre}' es presencial y requiere un espacio físico.")

        if asig.requiere_laboratorio and espacio.tipo != TipoEspacio.LABORATORIO:
            raise ValueError(
                f"Tipo de espacio inválido: '{asig.nombre}' requiere LABORATORIO, pero '{espacio.codigo}' es AULA."
            )

        if espacio.capacidad < paralelo.num_estudiantes:
            raise ValueError(
                f"Aforo insuficiente: '{espacio.codigo}' soporta {espacio.capacidad} estudiantes y el paralelo tiene {paralelo.num_estudiantes}."
            )
        super().validar(ctx)


class ValidadorCargaDocente(ValidadorHorario):
    def validar(self, ctx: ContextoValidacion) -> None:
        docente = ctx.nuevo_bloque.asignacion.docente
        horas_actuales = sum(
            b.franja.duracion_horas
            for b in ctx.bloques_existentes
            if b.asignacion.docente.id == docente.id
        )
        horas_nuevas = horas_actuales + ctx.nuevo_bloque.franja.duracion_horas
        if horas_nuevas > docente.max_horas_docencia:
            raise ValueError(
                f"Tope docente excedido: {docente.nombres} alcanzaría {horas_nuevas}h/sem (máximo permitido: {docente.max_horas_docencia}h)."
            )
        super().validar(ctx)


class ValidadorCruces(ValidadorHorario):
    def validar(self, ctx: ContextoValidacion) -> None:
        nb = ctx.nuevo_bloque
        for ex in ctx.bloques_existentes:
            if ex.franja.id != nb.franja.id:
                continue
            if ex.asignacion.docente.id == nb.asignacion.docente.id:
                raise ValueError(
                    f"Cruce de docente: {nb.asignacion.docente.nombres} ya dicta '{ex.asignacion.asignatura.nombre}' en esa franja."
                )
            if ex.asignacion.paralelo.id == nb.asignacion.paralelo.id:
                raise ValueError(
                    f"Cruce de paralelo: El paralelo {nb.asignacion.paralelo.nivel}-{nb.asignacion.paralelo.codigo} ya tiene clase a esa hora."
                )
            if nb.espacio and ex.espacio and ex.espacio.id == nb.espacio.id:
                raise ValueError(
                    f"Cruce de espacio físico: '{nb.espacio.codigo}' ya está ocupado por '{ex.asignacion.asignatura.nombre}'."
                )
        super().validar(ctx)


def construir_cadena_validacion() -> ValidadorHorario:
    v1 = ValidadorPeriodoActivo()
    v2 = ValidadorDisponibilidadDocente()
    v3 = ValidadorJornadaParalelo()
    v4 = ValidadorEspacioYAforo()
    v5 = ValidadorCargaDocente()
    v6 = ValidadorCruces()
    v1.encadenar(v2).encadenar(v3).encadenar(v4).encadenar(v5).encadenar(v6)
    return v1