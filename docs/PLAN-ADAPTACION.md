# Plan de adaptación de IronPulse (inspirado funcionalmente en Symmetry)

## 1. Auditoría del estado actual

- **Tecnología:** HTML5 + CSS3 + JavaScript ES6 nativo (módulos ES), sin frameworks, sin build y sin dependencias de ejecución.
- **Persistencia:** `localStorage`, clave `ironpulse.datos`, un único objeto versionado (`version: 1`). Servicio worker `sw.js` con caché offline (`ironpulse-cache-v8`).
- **Autenticación:** no existe. Los datos son locales del dispositivo; no hay backend ni cuentas.
- **Pantallas actuales:** Entrenar (registro libre + borrador), Historial (editar/borrar), Rangos, Progreso (1RM, volumen por grupo, peso corporal) y Ajustes (perfil básico, peso, ejercicios propios, copia de seguridad, PWA).
- **Módulos:** `almacen`, `ejercicios`, `entrenos`, `rangos`, `estandares`, `xp`, `rachas`, `progreso`, `graficas`, `ajustes`, `cabecera`, `respaldo`, `pwa`, `ui`, `fechas`.
- **Puntos fuertes reutilizables:** cálculo sin estado (rangos, XP, rachas, 1RM), DOM seguro sin `innerHTML`, borrador automático, copias de seguridad, PWA offline.
- **Debilidades detectadas:**
  - Modelo de datos limitado: no hay rutinas, perfil ampliado, medidas, fotos, configuración de progresión ni sesión guiada con metadatos de serie.
  - `entrenos.js` concentra registro e historial y no tiene temporizador, RPE/RIR, tipo de serie ni recomendaciones.
  - Rangos con escala Hierro→Radiante y 6 grupos; faltan músculos agregados (Brazos/Core), cuerpo humano y avisos de subida de rango.
  - Biblioteca sin metadatos (equipamiento, dificultad, instrucciones, alternativas).
  - Navegación con 5 pestañas que no coincide con la nueva estructura (Inicio, Rangos, Entrenar, Biblioteca, Perfil).
  - Sin pruebas automáticas.
  - `entrenos.js` incluye un pequeño bug de formato en `manejarClickEntrenamiento` y el guardado no conserva duración.

## 2. Decisiones técnicas

- **No introducir framework ni backend.** Se mantiene JS nativo y `localStorage` para no romper la PWA offline ni añadir dependencias.
- **Migración segura de datos v1 → v2:** `normalizarDatos` añade campos nuevos con valores por defecto y conserva todos los registros existentes (entrenos, series, ajustes, ejercicios propios, borrador, historial de peso). Los campos desconocidos de versiones antiguas dejan de ser necesarios, pero nunca se borran entrenos ni series válidas.
- **Rangos:** se mantiene el motor de umbrales internos (sin percentiles ni afirmaciones de comunidad) y se adapta a las familias Hierro, Bronce, Plata, Oro, Rubí, Esmeralda, Diamante, Campeón y Simétrico. Los antiguos umbrales se transforman de forma determinista mediante interpolación documentada en `estandares.js`.
- **Series:** se amplía cada serie con `rpe`, `rir` y `tipo` opcionales; el formato antiguo `{peso, reps}` sigue siendo válido.
- **Sesión guiada:** reutiliza el borrador existente (`datos.borrador`) ampliado con rutina/día/inicio y metadatos de serie. Nada se pierde al cerrar la app.
- **Progresión:** módulo puro `progresion.js` con función de 1RM `peso × (1 + 0,033 × reps)` y pruebas con `node:test` (sin dependencias).
- **IA:** motor local de intenciones sobre datos reales + adaptador desacoplado para proveedor remoto opcional. Sin clave/API configurada, las respuestas locales siguen funcionando.
- **Social:** se preparan estructuras de privacidad y una capa de servicio desacoplada; no se muestra UI ficticia sin backend.

## 3. Archivos afectados

### Nuevos
| Archivo | Contenido |
| --- | --- |
| `docs/PLAN-ADAPTACION.md` | Este plan. |
| `js/progresion.js` | Motor de sobrecarga progresiva y deload. |
| `js/rutinas.js` | Modelo, validación, plantillas y programación de rutinas (puro). |
| `js/rutinas-ui.js` | Gestor de rutinas y editor. |
| `js/estadisticas.js` | Estadísticas generales, por ejercicio, musculares, corporales y récords detallados. |
| `js/estadisticas-ui.js` | Panel de Estadísticas: resumen general, detalle por ejercicio, reparto muscular y seguimiento corporal con gráficas. |
| `js/perfil.js` | Formularios y render de Perfil: datos personales, foto, progresión, medidas, fotos con comparador, privacidad y configuración del asistente. |
| `js/inicio.js` | Dashboard: entrenamiento de hoy, calendario, métricas, rachas, PRs, evolución reciente y subvistas Historial/Progreso/Estadísticas. |
| `js/biblioteca.js` | Pantalla Biblioteca con búsqueda, filtros, detalle, alternativas y ejercicios propios. |
| `js/asistente-motor.js` | Motor local de preguntas/respuestas sobre datos reales. |
| `js/asistente.js` | UI del asistente y adaptador de proveedor externo opcional. |
| `js/social.js` | Capa de servicio y estructuras de privacidad para la fase social. |
| `tests/progresion.test.mjs` | Pruebas unitarias del motor de progresión. |
| `tests/estadisticas.test.mjs` | Pruebas de estadísticas, récords y migración. |
| `tests/rangos.test.mjs` | Pruebas de umbrales y agrupación muscular. |
| `tests/asistente.test.mjs` | Pruebas de respuestas del asistente local. |
| `package.json` | Solo scripts de prueba (`node --test`), sin dependencias. |

### Modificados
| Archivo | Cambio |
| --- | --- |
| `index.html` | Nueva navegación (Inicio, Rangos, Entrenar, Biblioteca, Perfil), dashboard, biblioteca, perfil completo, asistente, temporizador y diálogos de rutinas/detalle. |
| `css/styles.css` | Tema oscuro con acentos morados, nuevas tarjetas/componentes, mapa corporal, temporizador, animaciones y responsive. |
| `js/almacen.js` | Versión de datos 2, normalización de perfil, rutinas, progresión, medidas, fotos y borrador ampliado. Migración v1 → v2 sin pérdida y persistencia automática de la migración. |
| `js/ejercicios.js` | Biblioteca ampliada a 47 ejercicios con metadatos, Core, alternativas compatibles y creación de propios. |
| `js/estandares.js` | Nuevas familias de rango (25 niveles) y umbrales internos documentados; 1RM con 0,033. |
| `js/rangos.js` | Rangos por músculo agregado (6 grupos), mapa corporal SVG, instantánea y detección de subidas. |
| `js/entrenos.js` | Sesión guiada, series con RPE/RIR/tipo, temporizador persistente, recomendaciones con sobrecarga progresiva, resumen con PRs, rangos y edición. |
| `js/cabecera.js` | Racha/XP/nivel actualizados en la cabecera compacta. |
| `js/ajustes.js` | Ajustes básicos (sexo, peso, objetivo semanal), historial de peso y gestión de ejercicios propios; conserva la configuración de progresión al guardar. |
| `js/progreso.js` / `js/graficas.js` | Integración como subvista de Inicio, cálculo con series efectivas y estadísticas musculares. |
| `js/respaldo.js` | Copias v2 compatibles con v1, inclusión de todos los campos nuevos, límite de 8 MB y reinicio de la instantánea de rangos al importar. |
| `js/app.js` | Navegación de 5 secciones, alias `ajustes` → `perfil`, subvistas Historial/Progreso/Estadísticas y arranque de módulos. |
| `sw.js` | Lista de recursos completa y caché `ironpulse-cache-v10`. |
| `README.md` | Descripción actualizada de secciones, asistente, datos y pruebas. |

## 4. Estructura de datos v2

```js
{
  version: 2,
  perfil: {
    nombre, foto, alturaCm, objetivo, experiencia, diasDisponibles: [1..7],
    duracionHabitual, equipamiento: [], lugar, gruposPrioritarios: [],
    ejerciciosEvitar: [], preferencias, unidades: "kg",
    privacidad: { perfilPublico, compartirEntrenos, compartirFotos, permitirSeguidores }
  },
  ajustes: {
    sexo, pesoCorporal, objetivoSemanal,
    progresion: { incrementoDefecto, incrementosPorEjercicio, variacionEstableKg,
                  incrementoEstableKg, deload: { activa, cadaSemanas, reduccionPct } }
  },
  rutinas: [ { id, nombre, descripcion, objetivo, nivel, equipamiento, creadaEl, actualizadaEl,
               dias: [ { id, nombre, ejercicios: [ { id, ejercicioId, series, repsMin, repsMax,
                 pesoInicial, descansoSeg, nota, superserie, incremento } ] } ] } ],
  rutinaActivaId,
  entrenos: [ { id, fecha, ejercicios: [ { ejercicioId, series: [ { peso, reps, rpe?, rir?, tipo? } ] } ],
                duracionMin?, rutinaId?, diaId?, nombreDia? } ],
  ejerciciosPropios: [ { id, nombre, grupo, rankeable: false, ... } ],
  borrador: { fecha, entrenoId, rutinaId, diaId, nombreDia, inicioEn, ejercicios: [...] },
  historialPesoCorporal: [ { fecha, peso } ],
  medidasCorporales: [ { fecha, cintura, pecho, cadera, brazo, muslo, pantorrilla } ],
  fotosProgreso: [ { id, fecha, dataUrl, nota } ],
  asistente: { proveedor: "local", endpoint, modelo, clave }
}
```

## 5. Orden de implementación

1. Módulos puros (estandares, ejercicios, almacén v2, progresión, rutinas, estadísticas) + pruebas.
2. Interfaz y navegación (Inicio, Rangos, Entrenar, Biblioteca, Perfil).
3. Sesión guiada + temporizador + resumen.
4. Perfil y seguimiento corporal.
5. Biblioteca y rutinas.
6. Asistente local + adaptador externo.
7. Social (capa de servicio y privacidad).
8. Verificación en navegador (390 px), consola, Lighthouse y publicación.

## 6. No se toca

- No se borran ni reinician datos de usuario.
- No se eliminan funcionalidades previas: Historial y Progreso pasan a ser subvistas de Inicio; Ajustes y copia de seguridad pasan a Perfil; la edición de entrenos, ejercicios propios, XP, rachas y copias siguen operativas.

## 7. Estado de implementación

Fases 1–7 implementadas y verificadas; fase 8 (publicación) pendiente de subir los cambios.

- **Pruebas unitarias:** 43 pruebas en `tests/*.test.mjs` (progresión, estadísticas, rangos y asistente) en verde con `node --test "tests/*.test.mjs"`.
- **Sintaxis:** `node --check` correcto en todos los `js/*.js` y sin importaciones faltantes entre módulos.
- **Verificación en navegador (Chromium, viewport 390/375/360 px):** consola sin errores; migración v1 → v2 persistida; navegación por las 5 pestañas y alias `ajustes` → `perfil`; subvistas Historial, Progreso y Estadísticas; alta de plantilla y rutina propia con edición, sustitución, duplicado, activación y borrado; sesión guiada con recomendaciones, temporizador, guardado, resumen, PRs y subida de rango; asistente local con datos reales; perfil, progresión, medidas; fotos con comparador y borrado; biblioteca con filtros, ficha, alternativas y ejercicios propios; exportación/importación de copia v2 y rechazo de archivos inválidos.
- **CSS:** todas las clases usadas por HTML/JS tienen regla (las 3 coincidencias restantes del auditor son prefijos de plantillas y un atributo).
- **Límites conocidos:** no hay backend, por lo que la capa social es solo de servicio/privacidad sin UI ficticia; la verificación móvil es en Chromium, no en Safari iOS real; los umbrales de rango son internos y no percentiles reales.
