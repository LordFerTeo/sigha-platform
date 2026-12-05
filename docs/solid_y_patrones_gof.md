# Principios SOLID y Patrones de Diseño — SIGHA Enterprise

## 1. Cumplimiento de los 5 Principios SOLID
- **Single Responsibility (SRP):** Cada clase tiene una única responsabilidad (`CPSATGeneradorStrategy` solo optimiza, `ExcelSighaAdapter` solo traduce `.xlsx`, `security.py` solo cifra y autentica).
- **Open / Closed (OCP):** `SighaSchedulingFactory.registrar_estrategia()` permite incorporar nuevos algoritmos de generación y `construir_cadena_validacion()` admite nuevos eslabones sin modificar clases existentes.
- **Liskov Substitution (LSP):** Cualquier implementación de `IRepositorioHorarios` o subclase de `ValidadorHorario` sustituye a su tipo base sin alterar el comportamiento de la fachada.
- **Interface Segregation (ISP):** `contratos.py` divide las responsabilidades en cuatro interfaces cohesivas (`IRepositorioHorarios`, `IGeneradorHorariosStrategy`, `ValidadorHorario`, `IObserverHorario`).
- **Dependency Inversion (DIP):** `SighaSchedulingFacade` depende exclusivamente de abstracciones inyectadas por `SighaSchedulingFactory`.

## 2. Patrones de las Tres Familias GoF Implementados
| Categoría | Patrón | Clase / Archivo | Rol en SIGHA |
| :--- | :--- | :--- | :--- |
| **Creacional** | Singleton | `ConfiguracionSistema` (`sigha_factory.py`) | Instancia única de configuración global. |
| **Creacional** | Factory Method | `SighaSchedulingFactory` (`sigha_factory.py`) | Crea generadores y ensambla la fachada con DI. |
| **Estructural** | Facade | `SighaSchedulingFacade` (`sigha_facade.py`) | Simplifica los casos de uso de horarios. |
| **Estructural** | Adapter | `ExcelSighaAdapter` (`excel_adapter.py`) | Importación Excel y exportación SICSE. |
| **Estructural** | Repository | `RepositorioHorariosSQL` (`repositorio_sql.py`) | Abstrae SQLAlchemy del dominio. |
| **Comportamiento** | Strategy | `CPSATGeneradorStrategy` (`cpsat_generador.py`) | Motor matemático OR-Tools CP-SAT. |
| **Comportamiento** | Chain of Responsibility | `cadena.py` (6 validadores) | Valida periodo, disponibilidad, jornada, aforo, tope y cruces. |
| **Comportamiento** | Observer | `BitacoraConsolaObserver` (`notificadores.py`) | Desacopla auditoría y notificaciones. |
