# Arquitectura Limpia en 4 Capas y Modelado UML — SIGHA Enterprise

## 1. Visión Arquitectónica del Sistema
SIGHA (Sistema Inteligente de Gestión de Horarios Académicos) está estructurado bajo una **Arquitectura Limpia en Cuatro Capas** que separa estrictamente las reglas académicas de la persistencia y de la interfaz web:

1. **Capa de Presentación (`backend/app/main.py`, `auth.py` y `frontend/`):**
   - Expone más de 34 endpoints REST protegidos por rol (`ADMIN`, `COORDINADOR`, `DOCENTE`) mediante FastAPI.
   - Interfaz web modular construida en Next.js 16, React y TypeScript con tablero interactivo Drag & Drop, candados de bloqueo y vistas cruzadas por paralelo, docente y espacio físico.
2. **Capa de Aplicación (`backend/app/application/`):**
   - **Fábricas Creacionales (`factories/sigha_factory.py`):** Implementa `ConfiguracionSistema` (Singleton) y `SighaSchedulingFactory` (Factory Method) para ensamblar la fachada con inyección de dependencias.
   - **Fachada (`facades/sigha_facade.py`):** `SighaSchedulingFacade` unifica la generación automática y la asignación manual.
   - **Estrategia de Optimización (`strategies/cpsat_generador.py`):** `CPSATGeneradorStrategy` resuelve el distributivo horario mediante Google OR-Tools CP-SAT.
   - **Cadena de Validación (`validators/cadena.py`):** Encadena 6 validadores de dominio antes de guardar cualquier bloque horario.
   - **Observadores (`observers/notificadores.py`):** `BitacoraConsolaObserver` registra eventos sin acoplar auditoría al motor.
3. **Capa de Dominio (`backend/app/domain/`):**
   - Núcleo puro en Python (`modelos.py`, `enums.py`, `contratos.py`) independiente de SQLAlchemy y FastAPI.
4. **Capa de Infraestructura (`backend/app/infrastructure/`):**
   - Persistencia relacional con triple restricción `UNIQUE` (`orm_models.py`, `repositorio_sql.py`), seguridad JWT + `bcrypt` + Módulo 10 (`security.py`) y adaptador bidireccional Excel SICSE (`excel_adapter.py`).

## 2. Relaciones UML Implementadas
- **Herencia (`Generalización`):**
  - `Docente` hereda de `Usuario`, reutilizando atributos de identidad y añadiendo título académico, horas de contrato y tope semanal protegido.
  - `ValidadorPeriodoActivo`, `ValidadorDisponibilidadDocente`, `ValidadorJornadaParalelo`, `ValidadorEspacioYAforo`, `ValidadorCargaDocente` y `ValidadorCruces` heredan de la clase abstracta `ValidadorHorario`.
- **Composición (`◆──`):**
  - `SighaSchedulingFacade` compone su cadena de validación (`self._cadena_validacion`) al inicializarse.
- **Asociación (`──▶`):**
  - `BloqueHorario` se asocia con `AsignacionAcademica` (que vincula `Paralelo`, `Asignatura` y `Docente`), `FranjaHoraria` y `0..1 EspacioFisico`.
- **Dependencia e Inyección de Dependencias (`- -▷`):**
  - `SighaSchedulingFactory` construye `SighaSchedulingFacade` inyectando las abstracciones `IRepositorioHorarios`, `IGeneradorHorariosStrategy` e `IObserverHorario`.
