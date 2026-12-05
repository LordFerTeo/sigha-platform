# Catálogo de Clases de Dominio y Mecanismos Avanzados de POO

## 1. Jerarquía de Clases y Encapsulamiento (`modelos.py`)

El módulo `backend/app/domain/entities/modelos.py` modela las entidades académicas de **SIGHA Enterprise** aplicando encapsulamiento estricto, validación de invariantes en setters y métodos de negocio cohesivos.

### 1.1 Clase Base `Usuario` y Subclase `Docente`
- **Atributos heredados:** `id`, `cedula`, `nombres`, `correo`, `rol` (`RolUsuario`).
- **Atributos especializados en `Docente`:** `titulo` (`str`), `horas_contrato` (`int`) y atributo protegido `_max_horas_docencia` (`int`).
- **Invariante encapsulado (`@max_horas_docencia.setter`):**
  ```python
  @max_horas_docencia.setter
  def max_horas_docencia(self, valor: int) -> None:
      if valor <= 0 or valor > self.horas_contrato:
          raise ValueError(
              f"Las horas de docencia ({valor}) deben estar entre 1 y {self.horas_contrato}."
          )
      self._max_horas_docencia = valor
  ```
- **Constructor alternativo (`@classmethod`):** `Docente.desde_dict(data: dict)` desacopla la creación de objetos de dominio respecto al formato de entrada (diccionarios ORM, payloads JSON o filas importadas desde Excel).

### 1.2 Clase `EspacioFisico` y Sobrecarga Polimórfica (`@singledispatchmethod`)
- **Atributo protegido:** `_capacidad` con validación de rango `[5, 200]` estudiantes.
- **Sobrecarga de método `soporta`:** Utiliza `functools.singledispatchmethod` para despachar dinámicamente según el tipo del argumento recibido en tiempo de ejecución:

| Firma Invocada | Tipo de Argumento | Comportamiento Ejecutado |
| :--- | :--- | :--- |
| `espacio.soporta(35)` | `int` | Evalúa directamente si `self._capacidad >= 35`. |
| `espacio.soporta(paralelo)` | `Paralelo` | Extrae `paralelo.num_estudiantes` y valida si el aforo físico soporta el grupo. |
| `espacio.soporta(otro)` | Cualquier otro tipo | Lanza `TypeError` explícito protegiendo la integridad de tipos. |

### 1.3 Clase `BloqueHorario` y Constructores Alternativos (`@classmethod`)
Representa una sesión de clase programada dentro de la matriz semanal. Expone dos métodos fábrica de clase que expresan explícitamente la intención del dominio:
- **`BloqueHorario.fijo(periodo_id, asignacion, franja, espacio)`:** Crea un bloque con `fijado_manualmente = True` (candado cerrado) que el motor CP-SAT respeta como restricción fija.
- **`BloqueHorario.automatico(periodo_id, asignacion, franja, espacio)`:** Crea un bloque con `fijado_manualmente = False` (candado abierto) reubicable por el solver matemático.

### 1.4 Clase `PeriodoAcademico` y Máquina de Estados
Encapsula las transiciones válidas del ciclo académico (`PLANIFICACION`, `ACTIVO`, `CERRADO`):
- **`permite_edicion() -> bool`:** Retorna `True` únicamente cuando el estado es `PLANIFICACION` o `ACTIVO`, bloqueando cualquier mutación sobre periodos en estado `CERRADO`.

---

## 2. Tabla de Sobrecarga de Operadores (Dunder Methods)

| Clase | Método Especial | Criterio Semántico | Propósito en SIGHA |
| :--- | :--- | :--- | :--- |
| `Usuario` | `__eq__(self, other)` | Igualdad por `self.cedula == other.cedula` | Evita duplicidad de identidad aunque cambie el ID en memoria. |
| `FranjaHoraria` | `__lt__(self, other)` | Orden lexicográfico `(dia_semana, hora_inicio)` | Permite ordenar cronológicamente la grilla semanal con `sorted()`. |
| `BloqueHorario` | `__eq__(self, other)` | Igualdad por `(periodo_id, asignacion.id, franja.id)` | Detecta duplicados exactos en colecciones y conjuntos (`set`). |
| `BloqueHorario` | `__str__(self)` | Formato `[Código] Materia - Paralelo | Día Hora | Aula` | Facilita trazabilidad en bitácoras de auditoría y depuración. |
| `PeriodoAcademico` | `__str__(self)` | Formato `Periodo <code> (<estado>)` | Representación legible en logs y respuestas de validación. |

---

## 3. Comparativa Arquitectónica: Clase Abstracta Parcial vs. Interfaz Pura

En `backend/app/domain/interfaces/contratos.py` se distinguen dos niveles de abstracción mediante el módulo `abc`:

1. **Interfaces Puras (`IRepositorioHorarios`, `IGeneradorHorariosStrategy`, `IObserverHorario`):**
   - No poseen constructor `__init__` ni atributos de estado.
   - Definen exclusivamente firmas de métodos `@abstractmethod` que deben cumplir las clases adaptadoras de infraestructura.
2. **Clase Abstracta Parcial (`ValidadorHorario`):**
   - Mantiene estado interno (`self._siguiente: Optional[ValidadorHorario] = None`).
   - Provee implementación concreta compartida para el encadenamiento fluido (`encadenar(siguiente)`) y la propagación al siguiente eslabón (`super().validar(ctx)`).
   - Obliga a cada subclase concreta a implementar su regla de negocio específica en `validar(ctx)`.

---

## 4. Polimorfismo e Inyección de Dependencias en Pruebas Unitarias

Gracias a que `SighaSchedulingFacade` recibe sus colaboradores por constructor (`__init__(repo, estrategia, observers)`), el sistema puede ejecutarse en dos modos sin cambiar una sola línea de lógica:
- **Modo Producción:** Recibe `RepositorioHorariosSQL(db)` conectado a SQLite/PostgreSQL y `BitacoraConsolaObserver()`.
- **Modo Pruebas (`pytest`):** Recibe implementaciones polimórficas en memoria (`RepositorioEnMemoriaPrueba` y `ObserverAuditoriaPrueba`), permitiendo verificar generación automática, candados y notificaciones en milisegundos sin tocar la base de datos real.
