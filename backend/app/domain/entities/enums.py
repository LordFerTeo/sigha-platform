from enum import Enum


class RolUsuario(str, Enum):
    ADMIN = "ADMIN"
    COORDINADOR = "COORDINADOR"
    DOCENTE = "DOCENTE"


class EstadoPeriodo(str, Enum):
    PLANIFICACION = "PLANIFICACION"
    ACTIVO = "ACTIVO"
    CERRADO = "CERRADO"


class Jornada(str, Enum):
    MATUTINA = "MATUTINA"
    VESPERTINA = "VESPERTINA"
    NOCTURNA = "NOCTURNA"


class TipoEspacio(str, Enum):
    AULA = "AULA"
    LABORATORIO = "LABORATORIO"


class ModalidadAsignatura(str, Enum):
    PRESENCIAL = "PRESENCIAL"
    VIRTUAL = "VIRTUAL"
    HIBRIDA = "HIBRIDA"
