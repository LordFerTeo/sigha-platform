# Auditoría de Seguridad, Validación Ecuatoriana y Control de Concurrencia

## 1. Ciclo de Vida de Credenciales y Políticas de Contraseña

El módulo `backend/app/infrastructure/security.py` implementa controles criptográficos orientados a entornos académicos multi-usuario:

- **Almacenamiento Seguro (`bcrypt`):** Ninguna contraseña se almacena en texto plano; cada clave se procesa mediante `bcrypt.hashpw` con generación automática de sal criptográfica (`gensalt`).
- **Activación con Clave Temporal:** Al registrar un docente o coordinador desde el panel administrativo, el sistema genera automáticamente la credencial inicial `Sigha` + últimos 4 dígitos de la cédula + `!` (por ejemplo, `Sigha0037!`) y activa la bandera `debe_cambiar_clave = True`.
- **Cambio Obligatorio al Primer Ingreso:** Mientras `debe_cambiar_clave` permanezca activo, el frontend redirige al usuario al formulario de actualización de contraseña exigiendo longitud mínima de 8 caracteres, mayúsculas, minúsculas y dígitos.
- **Tokens JWT Stateless:** Cada sesión autenticada emite un token firmado con algoritmo `HS256` que transporta `sub` (ID de usuario), `rol` (`ADMIN`, `COORDINADOR`, `DOCENTE`) e `inst` (identificador de institución).

## 2. Validación Algorítmica de Cédula Ecuatoriana (Módulo 10)

Antes de persistir cualquier usuario o docente, `validar_cedula_ecuatoriana()` ejecuta cinco controles secuenciales:

1. **Normalización y Longitud:** Verifica que la cadena contenga exactamente 10 dígitos numéricos.
2. **Código de Provincia:** Comprueba que los dos primeros dígitos correspondan a una provincia válida del Ecuador (`01` a `24`) o al código consular (`30`).
3. **Tercer Dígito de Persona Natural:** Verifica que el tercer dígito sea estrictamente menor a `6`.
4. **Coeficientes Alternos:** Multiplica los primeros 9 dígitos por la secuencia `[2, 1, 2, 1, 2, 1, 2, 1, 2]`, restando `9` a todo producto mayor o igual a `10`.
5. **Dígito Verificador:** Calcula `(10 - (suma % 10)) % 10` y confirma igualdad exacta con el décimo dígito.

## 3. Prevención de Condiciones de Carrera (Concurrencia)

Cuando dos coordinadores manipulan bloques horarios simultáneamente, **SIGHA Enterprise** garantiza integridad en dos niveles:

- **Nivel de Aplicación:** La cadena de validación (`ValidadorCruces`) inspecciona en memoria las asignaciones activas del periodo antes de confirmar la escritura.
- **Nivel de Base de Datos:** Los tres índices únicos compuestos (`uq_periodo_docente_franja`, `uq_periodo_paralelo_franja`, `uq_periodo_espacio_franja`) bloquean a nivel transaccional cualquier inserción duplicada, capturando `IntegrityError` y devolviendo un mensaje controlado `HTTP 400`.

## 4. Aislamiento Multi-Tenant y Multi-Carrera

- **Nivel Institucional (`institucion_id`):** Todas las consultas de periodos, carreras, espacios, usuarios y horarios filtran por la institución del token JWT activo.
- **Nivel de Carrera (`coordinador_carreras`):** Un coordinador solo puede crear paralelos, editar asignaturas, ejecutar el solver CP-SAT o mover tarjetas en las carreras explícitamente vinculadas a su perfil.
