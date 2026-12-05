# Estructura del Repositorio y Guía de Despliegue — SIGHA Enterprise

## Árbol de Directorios del Proyecto
```text
sigha-platform/
├── backend/
│   ├── app/
│   │   ├── domain/
│   │   │   ├── entities/        # modelos.py, enums.py (entidades puras y sobrecarga)
│   │   │   └── interfaces/      # contratos.py (ABC: Repository, Strategy, Validator, Observer)
│   │   ├── application/
│   │   │   ├── factories/       # sigha_factory.py (Singleton + Factory Method)
│   │   │   ├── facades/         # sigha_facade.py (Facade + Inyección de Dependencias)
│   │   │   ├── strategies/      # cpsat_generador.py (OR-Tools CP-SAT)
│   │   │   ├── validators/      # cadena.py (Chain of Responsibility - 6 reglas)
│   │   │   └── observers/       # notificadores.py (Observer de bitácora)
│   │   ├── infrastructure/
│   │   │   ├── database/        # conexion.py, orm_models.py, repositorio_sql.py, seed.py
│   │   │   ├── adapters/        # excel_adapter.py (Importación y exportación SICSE)
│   │   │   └── security.py      # bcrypt, JWT Bearer, Módulo 10, clave temporal
│   │   ├── presentation/api/v1/ # auth.py (Login, Onboarding White-Label, cambio de clave)
│   │   └── main.py              # API REST FastAPI (34+ endpoints con RBAC)
│   └── tests/                   # Suite de pruebas automatizadas con pytest
├── frontend/
│   └── src/
│       ├── app/                 # page.tsx, layout.tsx, globals.css
│       ├── components/          # AuthPortal, AppSidebar, ScheduleBoard, AvailabilityMatrix, ParametrizationView, AdminPanel
│       └── lib/                 # api.ts, types.ts, validators.ts
└── docs/                        # Documentación arquitectónica y UML
