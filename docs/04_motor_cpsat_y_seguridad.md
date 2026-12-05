# Motor Matemático CP-SAT, Integridad SQL y Seguridad — SIGHA Enterprise

## 1. Optimización Combinatoria con Google OR-Tools CP-SAT
En `backend/app/application/strategies/cpsat_generador.py`, el problema de asignación horaria se modela mediante programación por restricciones enteras:
- **Variables de decisión:** `x[asignacion, franja, espacio] ∈ {0, 1}`.
- **Restricciones duras:**
  1. Cobertura exacta de bloques de 2 horas según `horas_semanales`.
  2. Unicidad por docente, por paralelo y por espacio físico en cada franja horaria.
  3. Compatibilidad obligatoria de tipo de espacio (`LABORATORIO` para materias prácticas) y capacidad `>= num_estudiantes`.
  4. Respeto estricto a bloques fijados manualmente con candado (`fijado_manualmente = True`) y a las indisponibilidades del docente.

## 2. Defensa en Profundidad en Base de Datos (`orm_models.py`)
La tabla `horarios` define tres `UniqueConstraint` compuestos en el motor relacional (`uq_periodo_docente_franja`, `uq_periodo_paralelo_franja` y `uq_periodo_espacio_franja`), impidiendo físicamente cualquier solapamiento incluso bajo peticiones concurrentes.

## 3. Seguridad Empresarial y Gobernanza Multi-Carrera
- **Cifrado y Autenticación:** Hashing directo con `bcrypt` (sal de 12 rondas), tokens JWT Bearer y flujo de cambio obligatorio de clave temporal (`Sigha+4 dígitos!`) al primer ingreso.
- **Control RBAC Multi-Carrera:** La tabla puente `coordinador_carreras` vincula a cada coordinador con sus carreras asignadas y `_validar_permiso_carrera` bloquea modificaciones sobre carreras ajenas.
- **Periodo Único Activo y Periodo Cerrado Inmutable:** Impide activar dos periodos simultáneos y congela los periodos cerrados en modo auditoría de solo lectura.
