# Fundamentos de POO e Inyección de Dependencias — SIGHA Enterprise

## 1. Encapsulamiento y Propiedades (`@property`)
En `backend/app/domain/entities/modelos.py`, las entidades protegen sus invariantes de negocio mediante atributos privados y setters validados:
- **`Docente._max_horas_docencia`:** Su setter impide asignar valores menores o iguales a `0` o superiores a `horas_contrato` (40h).
- **`EspacioFisico._capacidad`:** Su setter restringe el aforo físico entre `5` y `200` estudiantes.

## 2. Sobrecarga en Python
SIGHA aplica los tres mecanismos idiomáticos de sobrecarga en Python:
1. **Sobrecarga de constructores (`@classmethod`):**
   - `BloqueHorario.fijo(...)` crea un bloque bloqueado con candado manual.
   - `BloqueHorario.automatico(...)` crea un bloque flexible para optimización CP-SAT.
   - `Docente.desde_dict(data)` construye instancias directamente desde diccionarios JSON o filas Excel.
2. **Sobrecarga de métodos (`@functools.singledispatchmethod`):**
   - `EspacioFisico.soporta(objetivo)` resuelve polimórficamente en tiempo de ejecución si recibe un entero (`soporta(35)`) o un objeto de dominio (`soporta(paralelo)`).
3. **Sobrecarga de operadores:**
   - `Usuario.__eq__` compara identidad por cédula ecuatoriana.
   - `FranjaHoraria.__lt__` ordena franjas cronológicamente por `(dia_semana, hora_inicio)`.
   - `BloqueHorario.__str__` formatea el resumen legible de la clase.

## 3. Clase Abstracta Parcial vs. Interfaz Pura e Inyección de Dependencias
- **Clase Abstracta Parcial (`ValidadorHorario`):** Mantiene estado (`_siguiente`) e implementa el método concreto `encadenar()`, delegando únicamente `validar(ctx)` como `@abstractmethod`.
- **Interfaces Puras (`IRepositorioHorarios`, `IGeneradorHorariosStrategy`, `IObserverHorario`):** Definen contratos puros sin estado.
- **Inyección de Dependencias (`SighaSchedulingFacade.__init__`):** Permite ejecutar el mismo flujo con `RepositorioHorariosSQL` en producción o con repositorios en memoria durante las pruebas automatizadas.
