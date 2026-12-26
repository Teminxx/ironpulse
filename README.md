# IronPulse

App de entrenamiento de fuerza con rutinas, sesión guiada, sobrecarga progresiva,
estadísticas, rangos con mapa muscular, asistente local y progreso corporal.

## Abrir la app

**https://teminxx.github.io/ironpulse/**

Ese es el enlace de la aplicación. No confundir con la dirección de este repositorio.

## Instalar en iPhone

1. Abre el enlace de la app en **Safari**.
2. Toca **Compartir**.
3. Elige **Añadir a pantalla de inicio**.
4. Pulsa **Añadir** y ábrela desde el icono nuevo.

Se abre a pantalla completa, con su propio icono y funciona sin conexión después de la primera visita.

## Instalar en Android

1. Abre el enlace en **Chrome**.
2. Menú **⋮** → **Instalar aplicación**.

## Secciones

- **Inicio**: saludo y perfil, sesión programada de hoy, inicio rápido o continuación del borrador, calendario semanal, racha, entrenos, tiempo y volumen acumulados, reparto muscular, PRs recientes y últimas sesiones. Desde aquí se abren las subvistas **Historial**, **Progreso** y **Estadísticas**.
- **Rangos**: escala Hierro I → Simétrico (25 niveles) por ejercicio, rango global, rangos por grupo muscular, mapa corporal coloreado y aviso animado al subir de rango. Los umbrales son internos y orientativos.
- **Entrenar**: rutinas (crear, editar, duplicar, borrar, activar, plantillas Full Body, Upper/Lower, Push/Pull/Legs y Torso/Pierna) y sesión guiada con series de calentamiento/efectivas, RPE/RIR, cargas recomendadas con sobrecarga progresiva, temporizador de descanso y guardado automático del borrador.
- **Biblioteca**: ejercicios con búsqueda, filtros por grupo, equipamiento, categoría y dificultad, ficha con instrucciones, consejos, errores frecuentes y alternativas compatibles, además de ejercicios propios.
- **Perfil**: datos personales, foto, preferencias y ejercicios a evitar, configuración de progresión, peso y medidas corporales, fotos de progreso con comparador, asistente (local o proveedor compatible opcional), privacidad y copia de seguridad.

## Asistente

Funciona sin conexión y sin API con un motor local que responde usando los datos reales guardados en el dispositivo (último entreno, cargas, evolución, músculo menos entrenado, series semanales, siguiente carga recomendada). Opcionalmente se puede conectar un proveedor externo compatible desde **Perfil**. Las respuestas son orientativas y no sustituyen consejo médico o profesional.

## Datos

Todo se guarda en el dispositivo (`localStorage`, clave `ironpulse.datos`) con un esquema versionado v2. Los datos v1 se migran automáticamente sin borrar entrenos ni series.

Usa **Perfil → Copia de seguridad** para exportar o restaurar un archivo JSON (incluye perfil, rutinas, medidas, fotos y configuración del asistente). La importación admite hasta 8 MB y sustituye los datos actuales tras confirmación.

## Desarrollo

No hay frameworks, dependencias, CDNs ni paso de compilación. Solo hace falta un servidor estático (o abrir la app publicada). Para pruebas unitarias se usa Node (v24):

```bash
node --test "tests/*.test.mjs"
```

o `npm test`. Cubre progresión, estadísticas, rangos y asistente local.
