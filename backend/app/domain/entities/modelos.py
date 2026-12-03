from functools import singledispatchmethod
from typing import Optional
from app.domain.entities.enums import (
    EstadoPeriodo,
    Jornada,
    ModalidadAsignatura,
    RolUsuario,
    TipoEspacio,
)


class PeriodoAcademico:
    def __init__(self, id: int, codigo: str, estado: EstadoPeriodo):
        self.id = id
        self.codigo = codigo
        self.estado = estado

    def permite_edicion(self) -> bool:
        return self.estado in (EstadoPeriodo.ACTIVO, EstadoPeriodo.PLANIFICACION)

    def __str__(self) -> str:
        return f"Periodo {self.codigo} ({self.estado.value})"


class Usuario:
    """Clase base del dominio con encapsulamiento y sobrecarga de operadores."""

    def __init__(
        self,
        id: int,
        cedula: str,
        nombres: str,
        correo: str,
        rol: RolUsuario,
    ):
        self.id = id
        self.cedula = cedula
        self.nombres = nombres
        self.correo = correo
        self.rol = rol

    def __eq__(self, otro: object) -> bool:
        return isinstance(otro, Usuario) and self.cedula == otro.cedula

    def __str__(self) -> str:
        return f"{self.nombres} ({self.rol.value})"

    def __repr__(self) -> str:
        return f"Usuario(id={self.id}, cedula='{self.cedula}', rol={self.rol.value})"


class Docente(Usuario):
    """Herencia, Encapsulamiento (@property) y Sobrecarga de constructor (@classmethod)."""

    def __init__(
        self,
        id: int,
        cedula: str,
        nombres: str,
        correo: str,
        rol: RolUsuario,
        titulo: str = "Ing.",
        horas_contrato: int = 40,
        max_horas_docencia: int = 20,
    ):
        super().__init__(id, cedula, nombres, correo, rol)
        self.titulo = titulo
        self.horas_contrato = horas_contrato
        self._max_horas_docencia = 20
        self.max_horas_docencia = max_horas_docencia

    @property
    def max_horas_docencia(self) -> int:
        return self._max_horas_docencia

    @max_horas_docencia.setter
    def max_horas_docencia(self, valor: int) -> None:
        if valor <= 0 or valor > self.horas_contrato:
            raise ValueError(
                f"El tope de docencia ({valor}h) debe ser mayor a 0 y no superar el contrato ({self.horas_contrato}h)."
            )
        self._max_horas_docencia = valor

    @classmethod
    def desde_dict(cls, data: dict) -> "Docente":
        """Constructor alternativo (sobrecarga de constructor) desde JSON o fila Excel."""
        return cls(
            id=int(data.get("id", 0)),
            cedula=str(data["cedula"]),
            nombres=str(data["nombres"]),
            correo=str(data["correo"]),
            rol=RolUsuario.DOCENTE,
            titulo=str(data.get("titulo", "Ing.")),
            horas_contrato=int(data.get("horas_contrato", 40)),
            max_horas_docencia=int(data.get("max_horas_docencia", 20)),
        )


class Paralelo:
    def __init__(
        self,
        id: int,
        carrera_id: int,
        periodo_id: int,
        nivel: int,
        codigo: str,
        jornada: Jornada,
        num_estudiantes: int,
    ):
        self.id = id
        self.carrera_id = carrera_id
        self.periodo_id = periodo_id
        self.nivel = nivel
        self.codigo = codigo
        self.jornada = jornada
        self.num_estudiantes = num_estudiantes

    def __str__(self) -> str:
        return f"Nivel {self.nivel}-{self.codigo} ({self.jornada.value})"


class EspacioFisico:
    """Encapsulamiento (@property) y sobrecarga real de método con @singledispatchmethod."""

    def __init__(
        self,
        id: int,
        codigo: str,
        tipo: TipoEspacio,
        capacidad: int,
        tiene_proyector: bool = True,
    ):
        self.id = id
        self.codigo = codigo
        self.tipo = tipo
        self._capacidad = 30
        self.capacidad = capacidad
        self.tiene_proyector = tiene_proyector

    @property
    def capacidad(self) -> int:
        return self._capacidad

    @capacidad.setter
    def capacidad(self, valor: int) -> None:
        if valor < 5 or valor > 200:
            raise ValueError(f"La capacidad ({valor}) debe estar entre 5 y 200 estudiantes.")
        self._capacidad = valor

    @singledispatchmethod
    def soporta(self, objetivo) -> bool:
        """Método sobrecargado: valida aforo aceptando un entero o un objeto Paralelo."""
        raise TypeError(f"No se puede validar aforo contra tipo '{type(objetivo).__name__}'.")

    @soporta.register(int)
    def _(self, num_estudiantes: int) -> bool:
        return self._capacidad >= num_estudiantes

    @soporta.register(Paralelo)
    def _(self, paralelo: Paralelo) -> bool:
        return self._capacidad >= paralelo.num_estudiantes

    def __str__(self) -> str:
        return f"{self.codigo} [{self.tipo.value} · Aforo {self._capacidad}]"


class Asignatura:
    def __init__(
        self,
        id: int,
        carrera_id: int,
        nivel: int,
        codigo: str,
        nombre: str,
        horas_semanales: int,
        requiere_laboratorio: bool = False,
        modalidad: ModalidadAsignatura = ModalidadAsignatura.PRESENCIAL,
        duracion_bloque: int = 2,
    ):
        self.id = id
        self.carrera_id = carrera_id
        self.nivel = nivel
        self.codigo = codigo
        self.nombre = nombre
        self.horas_semanales = horas_semanales
        self.requiere_laboratorio = requiere_laboratorio
        self.modalidad = modalidad
        self.duracion_bloque = duracion_bloque

    def __str__(self) -> str:
        return f"{self.codigo} - {self.nombre} ({self.horas_semanales}h)"


class FranjaHoraria:
    def __init__(
        self,
        id: int,
        periodo_id: int,
        jornada: Jornada,
        dia_semana: int,
        hora_inicio: str,
        hora_fin: str,
        duracion_horas: int = 2,
    ):
        self.id = id
        self.periodo_id = periodo_id
        self.jornada = jornada
        self.dia_semana = dia_semana
        self.hora_inicio = hora_inicio
        self.hora_fin = hora_fin
        self.duracion_horas = duracion_horas

    def __lt__(self, otra: "FranjaHoraria") -> bool:
        return (self.dia_semana, self.hora_inicio) < (otra.dia_semana, otra.hora_inicio)

    def __eq__(self, otra: object) -> bool:
        return (
            isinstance(otra, FranjaHoraria)
            and self.dia_semana == otra.dia_semana
            and self.hora_inicio == otra.hora_inicio
        )

    def __str__(self) -> str:
        return f"Día {self.dia_semana} {self.hora_inicio}-{self.hora_fin}"


class AsignacionAcademica:
    def __init__(
        self,
        id: int,
        periodo_id: int,
        paralelo: Paralelo,
        asignatura: Asignatura,
        docente: Docente,
    ):
        self.id = id
        self.periodo_id = periodo_id
        self.paralelo = paralelo
        self.asignatura = asignatura
        self.docente = docente


class BloqueHorario:
    """Incluye constructores alternativos (fijo/automatico) y sobrecarga de operadores."""

    def __init__(
        self,
        id: Optional[int],
        periodo_id: int,
        asignacion: AsignacionAcademica,
        franja: FranjaHoraria,
        espacio: Optional[EspacioFisico],
        fijado_manualmente: bool = False,
    ):
        self.id = id
        self.periodo_id = periodo_id
        self.asignacion = asignacion
        self.franja = franja
        self.espacio = espacio
        self.fijado_manualmente = fijado_manualmente

    @classmethod
    def fijo(
        cls,
        periodo_id: int,
        asignacion: AsignacionAcademica,
        franja: FranjaHoraria,
        espacio: Optional[EspacioFisico],
    ) -> "BloqueHorario":
        return cls(None, periodo_id, asignacion, franja, espacio, fijado_manualmente=True)

    @classmethod
    def automatico(
        cls,
        periodo_id: int,
        asignacion: AsignacionAcademica,
        franja: FranjaHoraria,
        espacio: Optional[EspacioFisico],
    ) -> "BloqueHorario":
        return cls(None, periodo_id, asignacion, franja, espacio, fijado_manualmente=False)

    def __eq__(self, otro: object) -> bool:
        return (
            isinstance(otro, BloqueHorario)
            and self.periodo_id == otro.periodo_id
            and self.asignacion.id == otro.asignacion.id
            and self.franja.id == otro.franja.id
        )

    def __str__(self) -> str:
        esp = self.espacio.codigo if self.espacio else "VIRTUAL"
        return f"{self.asignacion.asignatura.codigo} @ {self.franja} ({esp})"
