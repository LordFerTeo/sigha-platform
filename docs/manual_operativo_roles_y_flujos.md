# Manual Operativo por Roles y Flujos de Trabajo — SIGHA Enterprise

## 1. Perfil Administrador Institucional (`ADMIN`)

El Administrador gestiona la configuración estructural de toda la facultad o institución:

1. **Identidad Institucional (White-Label):** Configura nombre oficial, siglas, color corporativo hexadecimal y logotipo que personalizan tanto el portal de inicio de sesión como los encabezados de exportación Excel SICSE.
2. **Gobernanza de Periodos Académicos:** Crea ciclos lectivos (`PLANIFICACION`), activa el periodo vigente (`ACTIVO`) —desactivando automáticamente cualquier otro ciclo activo previo— y cierra periodos finalizados (`CERRADO`).
3. **Infraestructura Física y Franjas:** Registra aulas teóricas y laboratorios con sus capacidades reales, además de las franjas horarias matutinas y vespertinas.
4. **Gestión de Usuarios y Permisos Multi-Carrera:** Da de alta coordinadores y docentes con validación de cédula ecuatoriana y asigna qué carreras puede administrar cada coordinador.

## 2. Perfil Coordinador de Carrera (`COORDINADOR`)

El Coordinador opera sobre las carreras asignadas a su perfil dentro del periodo editable:

1. **Parametrización y Carga Masiva Excel:** Puede descargar la plantilla oficial `.xlsx` de 4 hojas (`Docentes`, `Espacios`, `Paralelos`, `Asignaturas_y_Carga`) para poblar masivamente el distributivo o gestionarlo formulario por formulario.
2. **Generación Automática con OR-Tools CP-SAT:** Ejecuta el solver matemático por carrera o nivel académico para distribuir todas las horas semanales sin cruces de docentes, paralelos ni laboratorios.
3. **Edición Híbrida Drag & Drop y Candados:** Permite arrastrar tarjetas de clase a otras franjas o cambiar el aula asignada; cada movimiento manual valida las 6 reglas de negocio y activa un candado (`fijado_manualmente`) para que futuras regeneraciones no muevan ese bloque.
4. **Exportación Oficial SICSE e Impresión:** Genera el libro Excel institucional de 3 hojas (`Formato_SICSE`, `Resumen_Docentes`, `Ocupacion_Espacios`) y vistas limpias listas para impresión o PDF.

## 3. Perfil Docente (`DOCENTE`)

El Docente cuenta con una vista enfocada y segura sobre su carga académica:

1. **Declaración de Indisponibilidad Horaria:** Marca en su matriz semanal las franjas en las que no puede impartir clases (por investigación, gestión o comisiones), restricción que el motor CP-SAT y la cadena de validación respetan estrictamente.
2. **Consulta de Distributivo Personal:** Visualiza su horario semanal consolidado por asignatura, paralelo, jornada y aula/laboratorio asignado.

## 4. Modo Auditoría en Periodo Cerrado (`CERRADO`)

Cuando un periodo pasa a estado `CERRADO`, toda la plataforma bloquea automáticamente las operaciones de creación, edición, generación y eliminación de bloques horarios, permitiendo consultar históricos y descargar reportes oficiales sin riesgo de alteración accidental.
