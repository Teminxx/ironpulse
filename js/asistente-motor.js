// Motor local del asistente de entrenamiento.
// Responde preguntas usando exclusivamente los datos reales guardados.
// No diagnostica, no inventa percentiles y no evalúa fotos ni genética.
// La capa de interfaz (asistente.js) puede enviar estas mismas respuestas a un
// proveedor externo opcional, pero sin configuración todo funciona aquí.
import { formatearFecha, hoyLocal } from "./fechas.js";
import { GRUPOS_MUSCULARES_RANGO, normalizarNombre, obtenerEjercicio, obtenerTodosLosEjercicios } from "./ejercicios.js";
import {
    calcularEstadisticasEjercicio,
    calcularEstadisticasGenerales,
    calcularEstadisticasMusculares,
    calcularRecordsPersonales
} from "./estadisticas.js";
import { calcularRecomendacionEjercicio } from "./progresion.js";
import { obtenerUmbrales, RANGOS } from "./estandares.js";
import { calcularResumenRangos } from "./rangos.js";
import { calcularResumenXP } from "./xp.js";

export const PREGUNTAS_RAPIDAS = Object.freeze([
    "¿Cuál fue mi último entrenamiento?",
    "¿Cuánto peso levanto en press banca?",
    "¿Qué músculo entreno menos?",
    "¿Cuántas series llevo esta semana?",
    "¿Qué ejercicio debería mejorar?",
    "¿Cuánto peso uso en la próxima sesión?"
]);

const ALIAS_EJERCICIOS = Object.freeze({
    "press banca": "press-banca",
    "banca": "press-banca",
    "press plano": "press-banca",
    "press militar": "press-militar",
    "militar": "press-militar",
    "sentadilla": "sentadilla-smith",
    "sentadillas": "sentadilla-smith",
    "prensa": "prensa-piernas",
    "peso muerto": null,
    "jalon": "jalon-al-pecho",
    "dominadas": "dominadas",
    "dominada": "dominadas",
    "hip thrust": "hip-thrust",
    "curl": "curl-barra-z",
    "extension de triceps": "extension-triceps-polea",
    "triceps polea": "extension-triceps-polea",
    "elevaciones laterales": "elevaciones-laterales",
    "laterales": "elevaciones-laterales",
    "frances": "press-frances",
    "face pull": "face-pull",
    "facepull": "face-pull",
    "remo": "remo-sentado-cerrado",
    "pajaros": "pajaros",
    "gemelos": "gemelos-sentados",
    "abdominales": "crunch-maquina",
    "crunch": "crunch-maquina"
});

const REFERENCIA_SERIES_SEMANALES = Object.freeze({ minimo: 10, maximo: 20 });

const DIAS_SEMANA = Object.freeze(["lunes", "martes", "miércoles", "jueves", "viernes", "sábado", "domingo"]);

function normalizar(texto) {
    return normalizarNombre(texto);
}

function formatearNumeroLocal(valor, decimales = 1) {
    return new Intl.NumberFormat("es-ES", {
        minimumFractionDigits: 0,
        maximumFractionDigits: decimales
    }).format(Number(valor) || 0);
}

function plural(cantidad, singular, pluralForma) {
    return `${cantidad} ${cantidad === 1 ? singular : pluralForma}`;
}

function detectarEjercicio(pregunta, datos) {
    const texto = ` ${normalizar(pregunta)} `;
    const todos = obtenerTodosLosEjercicios(datos?.ejerciciosPropios ?? []);
    let mejor = null;

    todos.forEach((ejercicio) => {
        const nombre = normalizar(ejercicio.nombre);
        if (nombre.length >= 4 && texto.includes(` ${nombre}`)) {
            const longitud = nombre.length;
            if (!mejor || longitud > mejor.longitud) {
                mejor = { ejercicioId: ejercicio.id, longitud };
            }
        }
    });

    Object.entries(ALIAS_EJERCICIOS).forEach(([alias, ejercicioId]) => {
        if (!ejercicioId) {
            return;
        }
        const textoAlias = normalizar(alias);
        if (texto.includes(` ${textoAlias}`) && (!mejor || textoAlias.length > mejor.longitud)) {
            if (obtenerEjercicio(ejercicioId, datos?.ejerciciosPropios ?? [])) {
                mejor = { ejercicioId, longitud: textoAlias.length };
            }
        }
    });

    return mejor?.ejercicioId ?? null;
}

function describirUltimoEntreno(datos, hoy) {
    const entrenos = [...(datos?.entrenos ?? [])]
        .map((entreno, orden) => ({ entreno, orden }))
        .sort((a, b) => b.entreno.fecha.localeCompare(a.entreno.fecha) || b.orden - a.orden);
    const ultimo = entrenos[0]?.entreno;

    if (!ultimo) {
        return "Todavía no has guardado ningún entrenamiento. Cuando registres tu primera sesión podré resumirla aquí.";
    }

    const estadisticas = calcularEstadisticasGenerales(datos, { hoy });
    const resumen = estadisticas.ultimosEntrenos.find((item) => item.id === ultimo.id);
    const records = calcularRecordsPersonales(datos, 50)
        .filter((record) => record.entrenoId === ultimo.id && record.tipo !== "primer-registro");
    const lineas = [];
    lineas.push(`Tu último entrenamiento fue el ${formatearFecha(ultimo.fecha)}${ultimo.nombreDia ? ` (${ultimo.nombreDia})` : ""}.`);
    lineas.push(
        `${plural(resumen?.totalEjercicios ?? ultimo.ejercicios.length, "ejercicio", "ejercicios")}, `
        + `${plural(resumen?.totalSeries ?? 0, "serie efectiva", "series efectivas")}, `
        + `volumen de ${formatearNumeroLocal(resumen?.volumen ?? 0, 0)} kg`
        + (resumen?.duracionMin ? ` y ${resumen.duracionMin} min de duración.` : ".")
    );

    const ejercicios = ultimo.ejercicios.slice(0, 6).map((ejercicioEntreno) => {
        const ejercicio = obtenerEjercicio(ejercicioEntreno.ejercicioId, datos?.ejerciciosPropios ?? []);
        const series = ejercicioEntreno.series
            .filter((serie) => serie.tipo !== "calentamiento")
            .map((serie) => `${formatearNumeroLocal(serie.peso, 1)}×${serie.reps}`);
        return `${ejercicio?.nombre ?? "Ejercicio eliminado"}: ${series.join(", ")}`;
    });
    if (ejercicios.length > 0) {
        lineas.push(ejercicios.join(" · "));
    }
    if (records.length > 0) {
        lineas.push(`Récords de la sesión: ${records.slice(0, 5).map((record) => `${record.nombre} (${record.etiqueta})`).join(", ")}.`);
    }

    return lineas.join(" ");
}

function describirEjercicio(datos, ejercicioId) {
    const estadisticas = calcularEstadisticasEjercicio(datos, ejercicioId);
    const ejercicio = obtenerEjercicio(ejercicioId, datos?.ejerciciosPropios ?? []);

    if (!ejercicio || estadisticas.totalSesiones === 0) {
        return `Todavía no has registrado series efectivas en ${ejercicio?.nombre ?? "ese ejercicio"}. En cuanto guardes una sesión podré decirte tu mejor marca y tu progreso.`;
    }

    const partes = [
        `En ${estadisticas.nombre} llevas ${plural(estadisticas.totalSesiones, "sesión", "sesiones")} y ${plural(estadisticas.totalSeries, "serie efectiva", "series efectivas")}.`,
        `Mejor 1RM estimado: ${formatearNumeroLocal(estadisticas.mejorRM.valor, 1)} kg (${formatearNumeroLocal(estadisticas.mejorRM.peso, 1)} kg × ${estadisticas.mejorRM.reps}, ${formatearFecha(estadisticas.mejorRM.fecha)}).`,
        `Mejor peso: ${formatearNumeroLocal(estadisticas.mejorPeso.valor, 1)} kg.`
    ];

    if (estadisticas.cambioRM !== 0) {
        const signo = estadisticas.cambioRM > 0 ? "+" : "";
        partes.push(`Cambio de 1RM desde la primera sesión: ${signo}${formatearNumeroLocal(estadisticas.cambioRM, 1)} kg.`);
    }

    return partes.join(" ");
}

function describirMusculoMenosEntrenado(estadisticasMusculares) {
    if (estadisticasMusculares.totalSeriesVentana === 0) {
        return "En las últimas semanas no hay series efectivas registradas, así que aún no puedo decir qué músculo entrenas menos. Registra tus sesiones y vuelve a preguntarme.";
    }

    const ordenados = [...estadisticasMusculares.musculos].sort((a, b) => (
        a.seriesVentana - b.seriesVentana
        || a.seriesSemanaActual - b.seriesSemanaActual
        || GRUPOS_MUSCULARES_RANGO.indexOf(a.musculo) - GRUPOS_MUSCULARES_RANGO.indexOf(b.musculo)
    ));
    const menor = ordenados[0];
    const detalle = estadisticasMusculares.musculos
        .map((item) => `${item.musculo}: ${item.seriesSemanaActual} series esta semana y ${formatearNumeroLocal(item.seriesPorSemana, 1)} por semana de media`)
        .join("; ");

    return `En las últimas ${estadisticasMusculares.semanas} semanas, el grupo que menos has trabajado es ${menor.musculo}, con ${plural(menor.seriesVentana, "serie efectiva", "series efectivas")} en total (${formatearNumeroLocal(menor.seriesPorSemana, 1)} por semana de media). ${detalle}.`;
}

function describirSeriesSemana(datos, hoy) {
    const musculares = calcularEstadisticasMusculares(datos, { hoy, semanas: 4 });
    const semanal = calcularEstadisticasGenerales(datos, { hoy });
    const estaSemana = semanal.seriesSemanaActual.reduce((total, dia) => total + dia.series, 0);
    const porMusculo = musculares.musculos
        .map((item) => `${item.musculo}: ${item.seriesSemanaActual}`)
        .join(" · ");

    return `Esta semana llevas ${plural(estaSemana, "serie efectiva", "series efectivas")}. Reparto por músculo: ${porMusculo}. Como referencia general de hipertrofia se suelen manejar 10-20 series semanales por grupo muscular; es una orientación, no una regla individual.`;
}

function describirEjerciciosAMejorar(datos, hoy) {
    const musculares = calcularEstadisticasMusculares(datos, { hoy, semanas: 4 });
    const deficit = musculares.musculos
        .filter((item) => item.seriesPorSemana < REFERENCIA_SERIES_SEMANALES.minimo)
        .sort((a, b) => a.seriesPorSemana - b.seriesPorSemana);

    if (musculares.totalSeriesVentana === 0) {
        return "Aún no hay suficientes series registradas para detectar puntos débiles. Empieza registrando tus entrenamientos.";
    }

    if (deficit.length === 0) {
        return "Todos los grupos musculares llegan a la referencia orientativa de 10 series semanales en las últimas 4 semanas. Puedes priorizar tu objetivo concreto (fuerza, hipertrofia o mantener) en lugar de añadir más volumen.";
    }

    const recomendados = musculares.musculos
        .filter((item) => deficit.some((d) => d.musculo === item.musculo))
        .map((item) => item.musculo)
        .join(", ");

    return `Según tus últimas ${musculares.semanas} semanas, los grupos por debajo de 10 series semanales (referencia orientativa) son: ${deficit.map((item) => `${item.musculo} (${formatearNumeroLocal(item.seriesPorSemana, 1)}/semana)`).join(", ")}. Priorizar ${recomendados} añadiendo 1-2 series por sesión es un ajuste razonable si quieres equilibrar el volumen.`;
}

function describirSiguienteCarga(datos, ejercicioId, hoy) {
    const config = datos?.ajustes?.progresion ?? {};
    const entrenos = datos?.entrenos ?? [];

    if (ejercicioId) {
        const ejercicio = obtenerEjercicio(ejercicioId, datos?.ejerciciosPropios ?? []);
        const recomendacion = calcularRecomendacionEjercicio({
            ejercicioId,
            ejercicio,
            entrenos,
            config,
            fecha: hoy
        });
        const primera = recomendacion.series[0];
        if (!primera || primera.pesoRecomendado === null) {
            return `Para ${ejercicio?.nombre ?? "ese ejercicio"} aún no hay datos suficientes: registra al menos una sesión (idealmente dos) con series efectivas.`;
        }
        const carga = `${formatearNumeroLocal(primera.pesoRecomendado, 1)} kg`;
        return `Recomendación para ${ejercicio?.nombre ?? ejercicioId}: ${carga} × ${primera.repsObjetivo} reps (${recomendacion.motivo})`;
    }

    const ultimo = [...entrenos]
        .sort((a, b) => b.fecha.localeCompare(a.fecha))[0];

    if (!ultimo) {
        return "Aún no hay historial para recomendar cargas. Registra tu primera sesión y te propondré una progresión.";
    }

    const recomendaciones = ultimo.ejercicios.slice(0, 2).map((ejercicioEntreno) => {
        const ejercicio = obtenerEjercicio(ejercicioEntreno.ejercicioId, datos?.ejerciciosPropios ?? []);
        const recomendacion = calcularRecomendacionEjercicio({
            ejercicioId: ejercicioEntreno.ejercicioId,
            ejercicio,
            entrenos,
            config,
            fecha: hoy
        });
        const primera = recomendacion.series[0];
        const carga = primera?.pesoRecomendado === null || primera?.pesoRecomendado === undefined
            ? "sin datos"
            : `${formatearNumeroLocal(primera.pesoRecomendado, 1)} kg`;
        return `${ejercicio?.nombre ?? "Ejercicio"}: ${carga}${primera ? ` (${recomendacion.motivo})` : ""}`;
    });

    return `Para tu próxima sesión, según tu último entrenamiento: ${recomendaciones.join(" · ")}. Puedes ajustar la carga manualmente en la sesión guiada.`;
}

function describirRangos(datos) {
    const resumen = calcularResumenRangos(datos?.entrenos ?? [], datos?.ajustes ?? {});
    if (resumen.datosFaltantes.length > 0) {
        return `Para calcular tus rangos necesito que completes en Perfil: ${resumen.datosFaltantes.join(" y ")}.`;
    }

    const global = resumen.global.rango;
    const grupos = resumen.grupos
        .map((grupo) => `${grupo.nombre}: ${grupo.rango ? grupo.rango.rango.nombre : "sin datos"}`)
        .join(" · ");
    return `Tu rango global es ${global ? global.rango.nombre : "sin datos"}. Por grupo muscular: ${grupos}. Los rangos son umbrales internos de la app basados en tu 1RM estimado y tu peso corporal; no son percentiles de una comunidad real.`;
}

function describirProgresoGeneral(datos, hoy) {
    const general = calcularEstadisticasGenerales(datos, { hoy });
    if (general.totalEntrenos === 0) {
        return "Aún no hay entrenamientos guardados. Cuando registres algunas sesiones podré analizar tu evolución.";
    }

    const historial = general.historialSemanal;
    const ultimas = historial.slice(-2);
    const semanasConDatos = historial.filter((semana) => semana.entrenos > 0);
    const mejorSemana = [...historial].sort((a, b) => b.volumen - a.volumen)[0];
    const lineas = [
        `Llevas ${plural(general.totalEntrenos, "entrenamiento", "entrenamientos")}, ${plural(general.totalSeries, "serie efectiva", "series efectivas")} y ${formatearNumeroLocal(general.volumenTotal, 0)} kg de volumen total.`,
        `Frecuencia media: ${formatearNumeroLocal(general.frecuenciaSemanalPromedio, 1)} entrenos por semana.`
    ];

    if (ultimas.length === 2) {
        lineas.push(`Esta semana (o la última cerrada) acumulas ${formatearNumeroLocal(ultimas[1].volumen, 0)} kg frente a ${formatearNumeroLocal(ultimas[0].volumen, 0)} kg de la semana anterior.`);
    }
    if (mejorSemana) {
        lineas.push(`Tu mejor semana en las últimas 8 fue la del ${formatearFecha(mejorSemana.inicio)} con ${formatearNumeroLocal(mejorSemana.volumen, 0)} kg.`);
    }
    if (semanasConDatos.length === 0) {
        lineas.push("Todavía no hay actividad en las últimas 8 semanas.");
    }

    return lineas.join(" ");
}

function describirRacha(datos, hoy) {
    const general = calcularEstadisticasGenerales(datos, { hoy });
    const progreso = calcularResumenXP(datos?.entrenos ?? [], new Map());
    const racha = general.racha;
    return `Racha semanal: ${plural(racha.racha, "semana", "semanas")} cumpliendo el objetivo. Esta semana llevas ${racha.entrenosSemanaActual} de ${racha.objetivoSemanal} entrenos. Nivel ${progreso.nivel.nivel} con ${formatearNumeroLocal(progreso.total, 0)} XP.`;
}

function respuestaSeguridad(pregunta) {
    const texto = normalizar(pregunta);
    if (/(dolor|lesion|molestia|medico|medicina|diagnos|foto|genetica|fisico|aspecto)/.test(texto)) {
        return "No soy un profesional sanitario y no puedo diagnosticar lesiones, valorar fotos ni hacer afirmaciones sobre genética o tu físico. Para dolor o lesiones, consulta con un profesional cualificado. Sí puedo ayudarte con tus cargas, series, progresión y estadísticas de entrenamiento.";
    }
    return null;
}

export function responderConsulta(pregunta, datos, { hoy = hoyLocal() } = {}) {
    const texto = String(pregunta ?? "").trim();
    const datosSeguros = datos ?? {};
    const entrenos = Array.isArray(datosSeguros.entrenos) ? datosSeguros.entrenos : [];

    if (!texto) {
        return {
            tipo: "ayuda",
            texto: "Escribe una pregunta sobre tus entrenamientos. Por ejemplo: qué hiciste en tu último entreno, cuánto levantas en un ejercicio, qué músculo entrenas menos o qué carga usar en la próxima sesión.",
            sugerencias: [...PREGUNTAS_RAPIDAS]
        };
    }

    const seguridad = respuestaSeguridad(texto);
    if (seguridad) {
        return { tipo: "seguridad", texto: seguridad, sugerencias: [...PREGUNTAS_RAPIDAS].slice(0, 4) };
    }

    const normalizada = normalizar(texto);
    const ejercicioId = detectarEjercicio(texto, datosSeguros);

    if (entrenos.length === 0 && !/(ayuda|puedes|hacer|funcion)/.test(normalizada)) {
        return {
            tipo: "sin-datos",
            texto: "Todavía no hay entrenamientos guardados en este dispositivo. Registra una sesión y podré responder con tus datos reales: último entreno, cargas, evolución, músculos y récords.",
            sugerencias: [...PREGUNTAS_RAPIDAS]
        };
    }

    if (/(^|\s)(hola|buenas|hey|ayuda|que puedes|qué puedes|funciones)/.test(normalizada)) {
        return {
            tipo: "ayuda",
            texto: "Puedo responder sobre tus datos guardados: último entrenamiento, mejor marca o próxima carga de un ejercicio, progreso general, músculo menos entrenado, series semanales, puntos a mejorar, racha, XP y rangos. No doy consejos médicos ni evalúo fotos.",
            sugerencias: [...PREGUNTAS_RAPIDAS]
        };
    }

    if (/(ultimo|último|ultima|última).*(entren|sesion|sesión)|que hice|qué hice|resumen.*(entren|sesion)/.test(normalizada)) {
        return { tipo: "ultimo-entreno", texto: describirUltimoEntreno(datosSeguros, hoy), sugerencias: ["¿Cuántas series llevo esta semana?", "¿Cuánto peso uso en la próxima sesión?"] };
    }

    if (/(rango|nivel de fuerza|rank)/.test(normalizada)) {
        return { tipo: "rangos", texto: describirRangos(datosSeguros), sugerencias: ["¿Qué músculo entreno menos?", "¿Cuál fue mi último entrenamiento?"] };
    }

    if (/(racha|xp|experiencia|nivel)/.test(normalizada) && !ejercicioId) {
        return { tipo: "racha", texto: describirRacha(datosSeguros, hoy), sugerencias: ["¿Cuál fue mi último entrenamiento?", "¿Cuántas series llevo esta semana?"] };
    }

    if (/(menos|abandonad|olvidad|poco trabaj|debil|débil|atrasad)/.test(normalizada) && /(musculo|músculo|grupo|entreno)/.test(normalizada)) {
        return { tipo: "musculo-menos", texto: describirMusculoMenosEntrenado(calcularEstadisticasMusculares(datosSeguros, { hoy })), sugerencias: ["¿Qué ejercicio debería mejorar?", "¿Cuántas series llevo esta semana?"] };
    }

    if (/(mejorar|priorizar|punto debil|punto débil|enfocar)/.test(normalizada) && !ejercicioId) {
        return { tipo: "mejorar", texto: describirEjerciciosAMejorar(datosSeguros, hoy), sugerencias: ["¿Qué músculo entreno menos?", "¿Cuánto peso uso en la próxima sesión?"] };
    }

    if (/(cuantas series|cuántas series|series.*semana|volumen.*semana|semana.*series)/.test(normalizada)) {
        return { tipo: "series-semana", texto: describirSeriesSemana(datosSeguros, hoy), sugerencias: ["¿Qué músculo entreno menos?", "¿Qué ejercicio debería mejorar?"] };
    }

    if (ejercicioId) {
        const preguntaMarca = /(cuanto|cuánto) (peso )?(levanto|hago|puedo|tengo)|mejor marca|mi marca|historial/.test(normalizada)
            && !/(proxima|próxima|siguiente|sesion|sesión|subir|aumentar|recomienda|deload)/.test(normalizada);
        const pideCarga = !preguntaMarca && /(cuanto|cuánto|proxima|próxima|siguiente|peso|carga|subir|aumentar|recomienda|recomendación|recomendacion|deload)/.test(normalizada);
        if (pideCarga) {
            return { tipo: "siguiente-carga", ejercicioId, texto: describirSiguienteCarga(datosSeguros, ejercicioId, hoy), sugerencias: ["¿Cuál fue mi último entrenamiento?", "¿Qué músculo entreno menos?"] };
        }
        return { tipo: "ejercicio", ejercicioId, texto: describirEjercicio(datosSeguros, ejercicioId), sugerencias: [`¿Cuánto peso uso en ${obtenerEjercicio(ejercicioId, datosSeguros.ejerciciosPropios ?? [])?.nombre ?? "ese ejercicio"}?`, "¿Cuál fue mi último entrenamiento?"] };
    }

    if (/(progres|evolucion|evolución|mejorand|mejorado|como voy|cómo voy|balance)/.test(normalizada)) {
        return { tipo: "progreso", texto: describirProgresoGeneral(datosSeguros, hoy), sugerencias: ["¿Qué músculo entreno menos?", "¿Cuánto peso levanto en press banca?"] };
    }

    if (/(proxima|próxima|siguiente).*(sesion|sesión|entren|peso|carga)|que peso|qué peso|cuanto peso|cuánto peso|cuanto levanto|cuánto levanto|carga/.test(normalizada)) {
        return { tipo: "siguiente-carga", texto: describirSiguienteCarga(datosSeguros, null, hoy), sugerencias: ["¿Cuánto peso uso en press banca?", "¿Cuál fue mi último entrenamiento?"] };
    }

    if (/(record|récord|marca|pr)/.test(normalizada)) {
        const prs = calcularRecordsPersonales(datosSeguros, 5).filter((pr) => pr.tipo !== "primer-registro");
        return {
            tipo: "records",
            texto: prs.length === 0
                ? "Todavía no hay récords posteriores al primer registro. Sigue entrenando y compararé tus mejores series."
                : `Tus últimos récords: ${prs.map((pr) => `${pr.nombre} · ${pr.etiqueta}: ${formatearNumeroLocal(pr.valor, 1)} (${formatearFecha(pr.fecha)})`).join("; ")}.`,
            sugerencias: ["¿Cuánto peso levanto en press banca?", "¿Cuál fue mi último entrenamiento?"]
        };
    }

    return {
        tipo: "ayuda",
        texto: "No he entendido del todo la pregunta. Puedo ayudarte con: último entrenamiento, mejor marca o próxima carga de un ejercicio, evolución general, músculo menos entrenado, series semanales, puntos a mejorar, racha, XP y rangos. Prueba a nombrar el ejercicio o el aspecto que te interesa.",
        sugerencias: [...PREGUNTAS_RAPIDAS]
    };
}

export function obtenerNombreEjercicio(ejercicioId, datos) {
    return obtenerEjercicio(ejercicioId, datos?.ejerciciosPropios ?? [])?.nombre ?? ejercicioId;
}

export function obtenerRangoGlobalTexto(datos) {
    const resumen = calcularResumenRangos(datos?.entrenos ?? [], datos?.ajustes ?? {});
    return resumen.global?.rango?.rango?.nombre ?? null;
}

export function listarRangosDisponibles() {
    return RANGOS.map((rango) => rango.nombre);
}

export { DIAS_SEMANA, obtenerUmbrales };
