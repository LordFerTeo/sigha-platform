# Diccionario de Datos Relacional y Formulación Matemática CP-SAT

## 1. Modelo Entidad-Relación e Integridad Referencial (`orm_models.py`)

La capa de persistencia de **SIGHA Enterprise** implementa un esquema relacional normalizado en Tercera Forma Normal (3FN) diseñado para operar indistintamente sobre **SQLite** (entorno local) y **PostgreSQL** (producción multi-usuario) mediante SQLAlchemy ORM.

### 1.1 Catálogo de Tablas del Sistema

#### Tabla `instituciones` (Soporte Multi-Tenant / White-Label)
Almacena la identidad visual y configuración institucional de cada facultad o unidad académica.

| Columna | Tipo SQL | Restricciones | Descripción |
| :--- | :--- | :--- | :--- |
| `id` | `INTEGER` | `PRIMARY KEY, AUTOINCREMENT` | Identificador único de la institución. |
| `nombre` | `VARCHAR(180)` | `NOT NULL` | Nombre oficial completo de la institución o facultad. |
| `siglas` | `VARCHAR(40)` | `NOT NULL, UNIQUE` | Acrónimo institucional mostrado en cabecera y reportes. |
| `color_primario` | `VARCHAR(20)` | `NOT NULL, DEFAULT '#0F766E'` | Código hexadecimal corporativo aplicado a la interfaz y Excel SICSE. |
| `logo_url` | `TEXT` | `NULL` | Ruta o Data URI del logotipo institucional. |
| `activa` | `BOOLEAN` | `NOT NULL, DEFAULT TRUE` | Estado operativo del tenant institucional. |

#### Tabla `usuarios` (Herencia de Tabla Única / Single Table Inheritance)
Centraliza las credenciales de acceso, roles RBAC y atributos específicos del personal docente.

| Columna | Tipo SQL | Restricciones | Descripción |
| :--- | :--- | :--- | :--- |
| `id` | `INTEGER` | `PRIMARY KEY, AUTOINCREMENT` | Identificador único del usuario. |
| `institucion_id` | `INTEGER` | `FOREIGN KEY (instituciones.id), NOT NULL` | Institución a la que pertenece el usuario. |
| `cedula` | `VARCHAR(10)` | `NOT NULL, UNIQUE` | Cédula ecuatoriana validada mediante algoritmo Módulo 10. |
| `nombres` | `VARCHAR(150)` | `NOT NULL` | Nombres y apellidos completos. |
| `correo` | `VARCHAR(150)` | `NOT NULL, UNIQUE` | Correo electrónico institucional utilizado como credencial de acceso. |
| `password_hash` | `VARCHAR(255)` | `NOT NULL` | Hash criptográfico generado con `bcrypt` (12 rondas). |
| `rol` | `VARCHAR(20)` | `NOT NULL` | Rol de autorización: `ADMIN`, `COORDINADOR` o `DOCENTE`. |
| `debe_cambiar_clave` | `BOOLEAN` | `NOT NULL, DEFAULT TRUE` | Fuerza cambio de clave temporal (`SighaXXXX!`) en el primer ingreso. |
| `titulo` | `VARCHAR(60)` | `NULL` | Título académico abreviado (`Ing.`, `Mgtr.`, `PhD.`). |
| `horas_contrato` | `INTEGER` | `NOT NULL, DEFAULT 40` | Carga horaria contractual semanal total. |
| `max_horas_docencia` | `INTEGER` | `NOT NULL, DEFAULT 20` | Tope máximo de horas semanales asignables en aula/laboratorio. |

#### Tabla `carreras` y Tabla Puente `coordinador_carreras`
Permite el aislamiento multi-carrera dentro de una misma facultad.

| Tabla | Columna | Tipo SQL | Restricciones | Descripción |
| :--- | :--- | :--- | :--- | :--- |
| `carreras` | `id` | `INTEGER` | `PRIMARY KEY` | Identificador único de la carrera. |
| `carreras` | `institucion_id` | `INTEGER` | `FK (instituciones.id), NOT NULL` | Facultad propietaria de la carrera. |
| `carreras` | `codigo` | `VARCHAR(20)` | `NOT NULL` | Código corto único por institución (ej. `TI`, `SW`). |
| `carreras` | `nombre` | `VARCHAR(150)` | `NOT NULL` | Denominación oficial de la carrera. |
| `coordinador_carreras` | `usuario_id` | `INTEGER` | `PRIMARY KEY, FK (usuarios.id)` | Coordinador autorizado. |
| `coordinador_carreras` | `carrera_id` | `INTEGER` | `PRIMARY KEY, FK (carreras.id)` | Carrera bajo su jurisdicción académica. |

#### Tabla `periodos_academicos`
Gobierna el ciclo de vida de la planificación semestral.

| Columna | Tipo SQL | Restricciones | Descripción |
| :--- | :--- | :--- | :--- |
| `id` | `INTEGER` | `PRIMARY KEY` | Identificador del periodo académico. |
| `institucion_id` | `INTEGER` | `FK (instituciones.id), NOT NULL` | Institución asociada. |
| `codigo` | `VARCHAR(30)` | `NOT NULL` | Código del ciclo (ej. `2026-2`, `2027-P1`). |
| `estado` | `VARCHAR(20)` | `NOT NULL` | Estado del ciclo: `PLANIFICACION`, `ACTIVO` o `CERRADO`. |

#### Tablas de Infraestructura y Oferta (`espacios_fisicos`, `franjas_horarias`, `paralelos`, `asignaturas`)

| Tabla | Columnas Clave | Restricciones e Invariantes |
| :--- | :--- | :--- |
| `espacios_fisicos` | `id`, `institucion_id`, `codigo`, `tipo`, `capacidad` | `tipo ∈ {'AULA', 'LABORATORIO'}`; `5 <= capacidad <= 200`. |
| `franjas_horarias` | `id`, `institucion_id`, `jornada`, `dia_semana`, `hora_inicio`, `hora_fin` | `jornada ∈ {'MATUTINA', 'VESPERTINA'}`; `dia_semana ∈ [1..5]`. |
| `paralelos` | `id`, `carrera_id`, `periodo_id`, `nivel`, `codigo`, `jornada`, `num_estudiantes` | `nivel ∈ [1..10]`; jornada fija por paralelo. |
| `asignaturas` | `id`, `carrera_id`, `nivel`, `codigo`, `nombre`, `horas_semanales`, `requiere_laboratorio` | `horas_semanales` múltiplo de 2; `requiere_laboratorio` booleano. |

#### Tablas Transaccionales (`asignaciones_academicas`, `horarios`, `indisponibilidades_docentes`)

| Tabla | Columnas Clave | Restricciones e Invariantes |
| :--- | :--- | :--- |
| `asignaciones_academicas` | `id`, `periodo_id`, `paralelo_id`, `asignatura_id`, `docente_id` | Vincula distributivo docente-asignatura-paralelo. |
| `horarios` | `id`, `periodo_id`, `asignacion_id`, `franja_id`, `espacio_id`, `fijado_manualmente` | Triple candado `UNIQUE` + bandera de bloqueo manual. |
| `indisponibilidades_docentes` | `id`, `periodo_id`, `docente_id`, `franja_id`, `motivo` | Bloqueos horarios declarados por el docente. |

---

## 2. Defensa en Profundidad: Triple Candado SQL

Incluso si dos coordinadores ejecutaran peticiones concurrentes saltándose las validaciones de aplicación, el motor de base de datos rechaza cualquier inserción que viole una de estas tres restricciones compuestas definidas en `BloqueHorarioORM.__table_args__`:

```sql
ALTER TABLE horarios ADD CONSTRAINT uq_periodo_docente_franja
    UNIQUE (periodo_id, docente_id, franja_id);

ALTER TABLE horarios ADD CONSTRAINT uq_periodo_paralelo_franja
    UNIQUE (periodo_id, paralelo_id, franja_id);

ALTER TABLE horarios ADD CONSTRAINT uq_periodo_espacio_franja
    UNIQUE (periodo_id, espacio_id, franja_id);
```

---

## 3. Formulación Matemática del Modelo OR-Tools CP-SAT (`cpsat_generador.py`)

El generador automático modela la asignación horaria como un problema de **Satisfacción de Restricciones Enteras (CP-SAT)**:

### 3.1 Conjuntos y Parámetros
- $A$: Conjunto de asignaciones académicas activas en el periodo $p$.
- $F$: Conjunto de franjas horarias de 2 horas disponibles en la institución.
- $E$: Conjunto de espacios físicos (aulas y laboratorios).
- $B_{\text{fijos}} \subset A \times F \times E$: Bloques fijados manualmente con candado (`fijado_manualmente = True`).
- $I \subset D \times F$: Pares `(docente_id, franja_id)` declarados como no disponibles.
- $k_a = \lfloor \text{horas\_semanales}_a / 2 \rfloor$: Número exacto de sesiones semanales requeridas por la asignación $a \in A$.

### 3.2 Variables de Decisión
Para cada combinación válida $(a, f, e)$ donde la jornada de $f$ coincide con el paralelo de $a$, el espacio $e$ cumple el tipo requerido (laboratorio o aula) y $\text{capacidad}_e \ge \text{estudiantes}_a$:

$$x_{a,f,e} \in \{0, 1\}$$

### 3.3 Restricciones Duras del Solver
1. **Cobertura exacta de carga horaria semanal:**
   $$\sum_{f \in F} \sum_{e \in E} x_{a,f,e} = k_a \quad \forall a \in A$$
2. **Unicidad docente por franja (cero cruces de profesor):**
   $$\sum_{a \in A_d} \sum_{e \in E} x_{a,f,e} \le 1 \quad \forall d \in D, \; \forall f \in F$$
3. **Unicidad de paralelo por franja (cero cruces de estudiantes):**
   $$\sum_{a \in A_g} \sum_{e \in E} x_{a,f,e} \le 1 \quad \forall g \in G, \; \forall f \in F$$
4. **Unicidad de espacio físico por franja (cero doble ocupación de aula/laboratorio):**
   $$\sum_{a \in A} x_{a,f,e} \le 1 \quad \forall e \in E, \; \forall f \in F$$
5. **Respeto estricto a bloques con candado e indisponibilidades:**
   $$x_{a,f,e} = 1 \quad \forall (a, f, e) \in B_{\text{fijos}}, \qquad x_{a,f,e} = 0 \quad \forall (d_a, f) \in I$$

---

## 4. Matriz de Seguridad y Control de Acceso (RBAC)

| Operación / Recurso | `ADMIN` | `COORDINADOR` | `DOCENTE` |
| :--- | :---: | :---: | :---: |
| Crear/editar institución, periodos, espacios y franjas | Permitido | Denegado (403) | Denegado (403) |
| Registrar usuarios y asignar carreras a coordinadores | Permitido | Denegado (403) | Denegado (403) |
| Importar Excel SICSE y gestionar oferta de sus carreras | Permitido | Permitido (solo sus carreras) | Denegado (403) |
| Ejecutar motor CP-SAT y mover bloques con candado | Permitido | Permitido (solo sus carreras) | Denegado (403) |
| Registrar indisponibilidad horaria propia | Permitido | Permitido | Permitido (solo su perfil) |
| Consultar horarios y descargar distributivo Excel SICSE | Permitido | Permitido | Permitido |
