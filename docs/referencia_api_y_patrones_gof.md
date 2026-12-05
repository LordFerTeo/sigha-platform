# Referencia de Endpoints REST y Trazabilidad de Patrones GoF

## 1. Mapa de Patrones GoF Aplicados por Flujo de Negocio

**SIGHA Enterprise** articula ocho patrones de diseño de las tres familias clásicas (**Creacionales**, **Estructurales** y **Comportamiento**) sobre una API REST construida con **FastAPI**.

| Familia GoF | Patrón | Componente | Responsabilidad Técnica |
| :--- | :--- | :--- | :--- |
| **Creacional** | **Singleton** | `ConfiguracionSistema` | Mantiene una única instancia global de parámetros académicos (`duracion_bloque_horas = 2`, `estrategia_por_defecto = "cpsat"`). |
| **Creacional** | **Factory Method** | `SighaSchedulingFactory` | Resuelve estrategias de optimización por clave y ensambla `SighaSchedulingFacade` con sus dependencias inyectadas. |
| **Estructural** | **Facade** | `SighaSchedulingFacade` | Expone una interfaz de alto nivel (`generar_horarios_automaticos`, `asignar_bloque_manual`) ocultando repositorio, solver, validadores y observadores. |
| **Estructural** | **Adapter** | `ExcelSighaAdapter` | Convierte libros `.xlsx` institucionales en entidades relacionales y exporta distributivos horarios al formato oficial **SICSE**. |
| **Estructural** | **Repository** | `RepositorioHorariosSQL` | Traduce entidades puras de dominio (`BloqueHorario`, `PeriodoAcademico`) a modelos ORM SQLAlchemy (`BloqueHorarioORM`). |
| **Comportamiento** | **Strategy** | `CPSATGeneradorStrategy` | Encapsula el algoritmo de programación por restricciones enteras de Google OR-Tools CP-SAT. |
| **Comportamiento** | **Chain of Responsibility** | `cadena.py` (6 eslabones) | Ejecuta secuencialmente 6 validaciones de negocio desacopladas antes de confirmar un cambio horario. |
| **Comportamiento** | **Observer** | `BitacoraConsolaObserver` | Recibe notificaciones de eventos (`GENERACION_AUTOMATICA_COMPLETADA`, `BLOQUE_MANUAL_FIJADO`) para auditoría. |

---

## 2. Catálogo Completo de Endpoints REST (`/api/v1`)

### 2.1 Autenticación, Onboarding y Gestión Institucional
| Método | Ruta | Rol Requerido | Descripción Funcional |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/public/institucion` | Público | Obtiene nombre, siglas, color primario y logotipo para personalizar el portal de login. |
| `POST` | `/api/v1/auth/login` | Público | Autentica credenciales (`bcrypt`), emite token JWT Bearer y reporta `debe_cambiar_clave`. |
| `POST` | `/api/v1/auth/registro-institucion` | Público | Onboarding White-Label: registra una nueva facultad y su usuario Administrador inicial. |
| `POST` | `/api/v1/auth/cambiar-clave` | Autenticado | Actualiza contraseña cumpliendo complejidad mínima y desactiva bandera de clave temporal. |
| `GET` | `/api/v1/auth/me` | Autenticado | Retorna perfil del usuario, institución y lista de carreras autorizadas. |
| `PATCH` | `/api/v1/institucion` | `ADMIN` | Actualiza marca institucional (nombre, siglas, color hexadecimal y logotipo). |

### 2.2 Periodos Académicos, Carreras y Oferta Curricular
| Método | Ruta | Rol Requerido | Descripción Funcional |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/periodos` | Autenticado | Lista periodos académicos de la institución. |
| `POST` | `/api/v1/periodos` | `ADMIN` | Crea un nuevo periodo validando formato (`AAAA-N` o `AAAA-PN`). |
| `PATCH` | `/api/v1/periodos/{id}/estado` | `ADMIN` | Cambia estado (`PLANIFICACION`, `ACTIVO`, `CERRADO`) garantizando periodo único activo. |
| `GET` | `/api/v1/carreras` | Autenticado | Lista carreras filtradas según alcance del rol (`ADMIN` vs `COORDINADOR`). |
| `POST` | `/api/v1/carreras` | `ADMIN` | Crea una nueva carrera en la facultad. |
| `GET` | `/api/v1/paralelos` | Autenticado | Lista paralelos por periodo y carrera con jornada y número de estudiantes. |
| `POST` | `/api/v1/paralelos` | `ADMIN`, `COORDINADOR` | Crea paralelo verificando pertenencia de carrera. |
| `GET` | `/api/v1/asignaturas` | Autenticado | Lista malla curricular por carrera y nivel. |
| `POST` | `/api/v1/asignaturas` | `ADMIN`, `COORDINADOR` | Registra asignatura con horas semanales y requisito de laboratorio. |
| `GET` | `/api/v1/asignaciones` | Autenticado | Lista distributivo de carga académica (`Paralelo + Asignatura + Docente`). |
| `POST` | `/api/v1/asignaciones` | `ADMIN`, `COORDINADOR` | Asigna docente a paralelo y materia validando tope horario semanal. |
| `DELETE` | `/api/v1/asignaciones/{id}` | `ADMIN`, `COORDINADOR` | Retira asignación académica y limpia bloques asociados en periodo editable. |

### 2.3 Espacios Físicos, Franjas, Usuarios e Indisponibilidades
| Método | Ruta | Rol Requerido | Descripción Funcional |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/espacios` | Autenticado | Lista aulas y laboratorios con su capacidad máxima. |
| `POST` | `/api/v1/espacios` | `ADMIN` | Registra nuevo espacio físico con validación de aforo `[5..200]`. |
| `GET` | `/api/v1/franjas` | Autenticado | Lista bloques horarios semanales por jornada (`MATUTINA`, `VESPERTINA`). |
| `GET` | `/api/v1/usuarios` | `ADMIN`, `COORDINADOR` | Lista docentes y coordinadores de la institución con sus horas asignadas. |
| `POST` | `/api/v1/usuarios` | `ADMIN`, `COORDINADOR` | Crea usuario validando cédula Módulo 10 y asignando clave temporal `SighaXXXX!`. |
| `PUT` | `/api/v1/usuarios/{id}/carreras` | `ADMIN` | Asigna las carreras que puede gestionar un Coordinador. |
| `DELETE` | `/api/v1/usuarios/{id}` | `ADMIN` | Elimina docente sin cargas activas. |
| `GET` | `/api/v1/indisponibilidades` | Autenticado | Consulta franjas bloqueadas por docente en el periodo. |
| `POST` | `/api/v1/indisponibilidades` | Autenticado | Registra restricción horaria de un docente (`DOCENTE` solo sobre sí mismo). |
| `DELETE` | `/api/v1/indisponibilidades/{id}` | Autenticado | Elimina restricción horaria registrada. |

### 2.4 Motor de Horarios, Candados y Adaptador Excel SICSE
| Método | Ruta | Rol Requerido | Patrón GoF Ejecutado |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/horarios` | Autenticado | **Repository:** Consulta bloques horarios filtrables por paralelo, docente o espacio. |
| `POST` | `/api/v1/horarios/generar` | `ADMIN`, `COORDINADOR` | **Factory + Facade + Strategy (CP-SAT) + Observer:** Genera horario óptimo respetando candados. |
| `POST` | `/api/v1/horarios/asignar-manual` | `ADMIN`, `COORDINADOR` | **Facade + Chain of Responsibility + Observer:** Valida las 6 reglas y fija bloque manual. |
| `PATCH` | `/api/v1/horarios/{id}/fijar` | `ADMIN`, `COORDINADOR` | Alterna el candado (`fijado_manualmente`) de un bloque existente. |
| `DELETE` | `/api/v1/horarios/{id}` | `ADMIN`, `COORDINADOR` | Libera un bloque horario individual en periodo editable. |
| `GET` | `/api/v1/excel/plantilla` | `ADMIN`, `COORDINADOR` | **Adapter (`ExcelSighaAdapter`):** Descarga plantilla `.xlsx` oficial de 4 hojas. |
| `POST` | `/api/v1/excel/importar` | `ADMIN`, `COORDINADOR` | **Adapter (`ExcelSighaAdapter`):** Importa masivamente docentes, espacios, paralelos y cargas. |
| `GET` | `/api/v1/excel/exportar-horarios` | Autenticado | **Adapter (`ExcelSighaAdapter`):** Genera libro `.xlsx` con `Formato_SICSE`, `Resumen_Docentes` y `Ocupacion_Espacios`. |
