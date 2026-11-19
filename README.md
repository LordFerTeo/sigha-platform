# SIGHA — Sistema Inteligente de Gestión de Horarios Académicos

Plataforma web full-stack para la planificación, validación y optimización automática de horarios universitarios (Carrera de Tecnologías de la Información — ULEAM).

## Arquitectura y Principios de Ingeniería (POO / SOLID)

El backend sigue **Clean Architecture** dividida en 4 capas desacopladas:

- **`domain/`**: Entidades puras de negocio (`Docente` heredando de `Usuario` con encapsulamiento mediante `@property`), enumeraciones y contratos abstractos (`abc.ABC`).
- **`application/`**: Casos de uso y patrones de diseño:
  - **Facade (`SighaSchedulingFacade`)**: Orquesta todo el flujo de agendamiento y generación.
  - **Chain of Responsibility (`ValidadorHorario`)**: Cadena secuencial de validaciones (Periodo Activo $\rightarrow$ Jornada $\rightarrow$ Aforo/Laboratorio $\rightarrow$ Tope 20h Docentes $\rightarrow$ Cero Cruces).
  - **Strategy (`CPSATGeneradorStrategy`)**: Motor matemático con **Google OR-Tools CP-SAT** para generar horarios sin conflictos por carrera completa o por nivel progresivo.
  - **Observer (`BitacoraConsolaObserver`)**: Registro automático de eventos del sistema.
- **`infrastructure/`**: Persistencia relacional con SQLAlchemy (`RepositorioHorariosSQL`) y **Adapter (`ExcelSighaAdapter`)** para importación/exportación masiva en `.xlsx`.
- **`presentation/`**: API RESTful documentada con FastAPI (`/docs`).

## Stack Tecnológico

- **Backend:** Python 3.12+, FastAPI, SQLAlchemy, Google OR-Tools (CP-SAT), OpenPyXL, Pytest.
- **Frontend:** Next.js (App Router), TypeScript, Tailwind CSS, Lucide Icons.

## Ejecución Local

### 1. Backend (API y Motor de Optimización)
```bash
cd backend
.\.venv\Scripts\Activate.ps1
uvicorn app.main:app --reload
