# Especificación Arquitectónica, Diagramas UML y Flujos de Ejecución

## 1. Principios de Arquitectura Limpia en SIGHA Enterprise

**SIGHA Enterprise** aplica la regla de dependencia de **Clean Architecture**: las dependencias de código fuente apuntan exclusivamente hacia adentro (hacia el dominio). Ninguna clase dentro de `backend/app/domain/` importa librerías de infraestructura (`sqlalchemy`, `fastapi`, `openpyxl` u `ortools`).

```text
+-------------------------------------------------------------------------+
|                        CAPA DE PRESENTACIÓN                             |
|  Next.js 16 (React + TypeScript)  <--->  FastAPI REST API (main.py)     |
+-------------------------------------------------------------------------+
                                    |
                                    v
+-------------------------------------------------------------------------+
|                        CAPA DE APLICACIÓN                               |
|  SighaSchedulingFactory (Singleton + Factory Method)                    |
|  SighaSchedulingFacade  --->  CadenaValidacion (6 Reglas)               |
|         |               --->  CPSATGeneradorStrategy (OR-Tools)         |
|         +-------------------> BitacoraConsolaObserver                   |
+-------------------------------------------------------------------------+
                                    |
                                    v
+-------------------------------------------------------------------------+
|                         CAPA DE DOMINIO                                 |
|  Entidades Puras (modelos.py, enums.py) + Contratos ABC (contratos.py)  |
+-------------------------------------------------------------------------+
                                    ^
                                    | (Implementa interfaces ABC)
+-------------------------------------------------------------------------+
|                      CAPA DE INFRAESTRUCTURA                            |
|  RepositorioHorariosSQL  |  ExcelSighaAdapter  |  Security (JWT/Bcrypt) |
+-------------------------------------------------------------------------+
```

---

## 2. Diagrama de Clases UML Detallado

```text
                        +-----------------------------------+
                        |          <<abstract>>             |
                        |             Usuario               |
                        +-----------------------------------+
                        | + id: int                         |
                        | + cedula: str                     |
                        | + nombres: str                    |
                        | + correo: str                     |
                        | + rol: RolUsuario                 |
                        +-----------------------------------+
                        | + __eq__(other): bool             |
                        | + __str__(): str                  |
                        +-----------------------------------+
                                          ^
                                          | (Herencia)
                        +-----------------------------------+
                        |             Docente               |
                        +-----------------------------------+
                        | + titulo: str                     |
                        | + horas_contrato: int             |
                        | - _max_horas_docencia: int        |
                        +-----------------------------------+
                        | + max_horas_docencia <<property>> |
                        | + desde_dict(data) <<classmethod>>|
                        +-----------------------------------+

+-----------------------------------+           +-----------------------------------+
|      ConfiguracionSistema         |           |      SighaSchedulingFactory       |
|          <<Singleton>>            |           |        <<Factory Method>>         |
+-----------------------------------+           +-----------------------------------+
| - _instancia: ConfiguracionSistema|           | - _estrategias: dict              |
| + duracion_bloque_horas: int = 2  |           +-----------------------------------+
| + estrategia_por_defecto: str     |           | + crear_generador(tipo)           |
+-----------------------------------+           | + crear_facade(session)           |
| + obtener() <<classmethod>>       |           +-----------------------------------+
+-----------------------------------+                             |
                                                                  | (Ensambla con DI)
                                                                  v
+-----------------------------------+           +-----------------------------------+
|         <<interface>>             |           |      SighaSchedulingFacade        |
|      IRepositorioHorarios         |<----------|            <<Facade>>             |
+-----------------------------------+           +-----------------------------------+
| + obtener_periodo(id)             |           | - _repo: IRepositorioHorarios     |
| + listar_bloques_periodo(id)      |           | - _estrategia: IGeneradorStrategy |
| + guardar_bloque(bloque)          |           | - _cadena: ValidadorHorario       |
| + eliminar_bloques_no_fijos(id)   |           | - _observers: List[IObserver]     |
| + listar_indisponibilidades(id)   |           +-----------------------------------+
+-----------------------------------+           | + generar_horarios_automaticos()  |
                 ^                              | + asignar_bloque_manual()         |
                 |                              +-----------------------------------+
+-----------------------------------+                             |
|      RepositorioHorariosSQL       |                             | (Composición)
+-----------------------------------+                             v
                                                +-----------------------------------+
                                                |          <<abstract>>             |
                                                |         ValidadorHorario          |
                                                |    <<Chain Responsibility of>>    |
                                                +-----------------------------------+
                                                | - _siguiente: ValidadorHorario    |
                                                +-----------------------------------+
                                                | + encadenar(siguiente)            |
                                                | + validar(ctx) <<abstract>>       |
                                                +-----------------------------------+
```

---

## 3. Diagramas de Secuencia de Casos de Uso Críticos

### 3.1 Caso de Uso 1: Generación Automática de Horarios con Candados
1. El Coordinador o Administrador envía `POST /api/v1/horarios/generar` indicando `periodo_id` y opcionalmente `nivel` o `carrera_id`.
2. El controlador verifica el token JWT, el rol autorizado y el alcance de carrera (`_validar_permiso_carrera`).
3. `SighaSchedulingFactory.crear_facade(db)` instancia `SighaSchedulingFacade` inyectando `RepositorioHorariosSQL`, `CPSATGeneradorStrategy` y `BitacoraConsolaObserver`.
4. `SighaSchedulingFacade.generar_horarios_automaticos()` consulta el periodo y verifica `periodo.permite_edicion()` (rechaza si está `CERRADO`).
5. El repositorio ejecuta `eliminar_bloques_no_fijos(periodo_id, nivel)`, conservando intactos todos los bloques marcados con `fijado_manualmente = True`.
6. `CPSATGeneradorStrategy.generar()` construye el modelo matemático en OR-Tools, resuelve las variables enteras y retorna la lista óptima de nuevos bloques.
7. Cada bloque generado atraviesa la cadena de 6 validadores (`cadena.validar(ctx)`), se persiste en SQLite/PostgreSQL y dispara la notificación `GENERACION_AUTOMATICA_COMPLETADA` en el observador.

### 3.2 Caso de Uso 2: Reubicación Manual Drag & Drop en el Tablero
1. El Coordinador arrastra una tarjeta de clase hacia una nueva celda `(dia, franja)` o selecciona un aula/laboratorio distinto y envía `POST /api/v1/horarios/asignar-manual`.
2. La fachada construye un objeto candidato mediante el constructor alternativo `BloqueHorario.fijo(...)`.
3. `cadena.validar(ctx)` evalúa secuencialmente:
   - **Eslabón 1 (`ValidadorPeriodoActivo`):** Comprueba que el periodo no esté cerrado.
   - **Eslabón 2 (`ValidadorDisponibilidadDocente`):** Verifica que el docente no tenga bloqueo en esa franja.
   - **Eslabón 3 (`ValidadorJornadaParalelo`):** Impide asignar bloques vespertinos a un paralelo matutino o viceversa.
   - **Eslabón 4 (`ValidadorEspacioYAforo`):** Verifica que las materias prácticas vayan a laboratorio y que `espacio.soporta(paralelo)` sea verdadero.
   - **Eslabón 5 (`ValidadorCargaDocente`):** Controla que el docente no exceda su tope `max_horas_docencia`.
   - **Eslabón 6 (`ValidadorCruces`):** Garantiza cero colisiones simultáneas de docente, paralelo o espacio físico.
4. Si algún eslabón falla, se lanza `ValueError` con el mensaje explicativo exacto y la API devuelve `HTTP 400 Bad Request` para mostrar la alerta flotante en el tablero.

---

## 4. Estrategia de Despliegue y Tolerancia a Fallos
- **Idempotencia del Seeding (`seed.py`):** Al iniciar FastAPI, `inicializar_base_datos()` crea las tablas si no existen y puebla la institución base (`ULEAM-FCVT`), carreras (`TI`, `SW`), franjas, espacios y usuarios iniciales únicamente cuando la tabla `instituciones` está vacía.
- **Portabilidad de Base de Datos:** El cambio de SQLite a PostgreSQL requiere únicamente modificar la variable de entorno `DATABASE_URL` sin alterar consultas SQL ni modelos de dominio.
