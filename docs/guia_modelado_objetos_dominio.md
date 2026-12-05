# Guía de Modelado Orientado a Objetos y Diseño del Dominio

## 1. Modelo de Dominio Rico vs. Modelo Anémico

En **SIGHA Enterprise**, las clases de `backend/app/domain/entities/modelos.py` no son simples contenedores de datos sin comportamiento; cada entidad encapsula sus propias reglas de negocio y validaciones de estado:

- **`PeriodoAcademico`:** Decide internamente mediante `permite_edicion()` si acepta modificaciones sobre horarios o si debe comportarse como histórico inmutable (`CERRADO`).
- **`Docente`:** Protege su carga académica máxima semanal (`_max_horas_docencia`) evitando inconsistencias frente a sus horas de contrato.
- **`EspacioFisico`:** Encapsula la lógica de verificación de aforo físico mediante despacho polimórfico (`soporta()`).
- **`BloqueHorario`:** Expone métodos fábrica semánticos (`fijo` y `automatico`) que eliminan errores de inicialización booleana.

## 2. Encapsulamiento e Invariantes con `@property`

El uso de propiedades en Python permite mantener una sintaxis limpia de acceso a atributos (`docente.max_horas_docencia = 18`) sin sacrificar validación estricta:

1. **Validación en Construcción:** El método `__init__` asigna a través de la propiedad (`self.max_horas_docencia = max_horas_docencia`), garantizando que ningún objeto nazca en estado inválido.
2. **Validación en Mutación:** Cualquier actualización posterior ejecuta el `@setter`, lanzando `ValueError` descriptivo antes de corromper el estado interno del objeto.

## 3. Mecanismos de Sobrecarga en Python

- **Constructores Alternativos (`@classmethod`):** Permiten múltiples puntos de entrada para instanciar una clase (`Docente.desde_dict()`, `BloqueHorario.fijo()`, `BloqueHorario.automatico()`).
- **Sobrecarga de Métodos (`@functools.singledispatchmethod`):** Permite registrar implementaciones especializadas según el tipo del primer argumento (`@soporta.register(int)` y `@soporta.register(Paralelo)`).
- **Sobrecarga de Operadores (`__eq__`, `__lt__`, `__str__`):** Integra las entidades del dominio con las operaciones nativas de Python como igualdad semántica, ordenamiento con `sorted()` y formateo legible en bitácoras.

## 4. Desacoplamiento mediante Inyección de Dependencias

Al declarar los parámetros del constructor de `SighaSchedulingFacade` contra abstracciones (`IRepositorioHorarios`, `IGeneradorHorariosStrategy`, `IObserverHorario`), la lógica de negocio permanece aislada de detalles tecnológicos y puede verificarse mediante pruebas unitarias rápidas en memoria.
