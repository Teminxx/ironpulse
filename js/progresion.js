// Motor independiente de sobrecarga progresiva.
// No toca el DOM ni localStorage: recibe entrenos y configuración y devuelve
// recomendaciones comprobables. Reglas principales:
// - 1RM estimado = peso × (1 + 0,033 × repeticiones).
// - Se comparan las dos últimas sesiones del mismo ejercicio, posición a posición.
// - Rendimiento estable: variación < 5 kg (configurable) en el 1RM estimado.
// - Estable: incremento de referencia configurable (2,5 kg por defecto).
// - Inestable: carga orientativa desde el último rendimiento y las reps objetivo,
//   sin subir por encima de la última carga.
// - Series de 20+ reps no reciben subida automática de peso.
// - Ejercicios asistidos: se progresa reduciendo la asistencia.
// - Sin datos suficientes: se mantiene la carga, no se inventa un aumento.
import { calcular1RMEstimado } from "./estandares.js";

export const VARIACION_ESTABLE_DEFECTO = 5;
export const INCREMENTO_ESTABLE_DEFECTO = 2.5;

function redondear(valor, decimales = 2) {
    const factor = 10 ** decimales;
    return Math.round(valor * factor) / factor;
}

export function redondearAIncremento(peso, incremento = 2.5) {
    const valor = Number(peso);
    const paso = Number(incremento);

    if (!Number.isFinite(valor) || valor <= 0) {
        return 0;
    }

    if (!Number.isFinite(paso) || paso <= 0) {
        return redondear(valor);
    }

    return redondear(Math.round(valor / paso) * paso);
}

function normalizarConfig(config = {}) {
    const entrada = config && typeof config === "object" ? config : {};
    const deload = entrada.deload && typeof entrada.deload === "object" ? entrada.deload : {};
    const incrementos = entrada.incrementosPorEjercicio && typeof entrada.incrementosPorEjercicio === "object"
        ? entrada.incrementosPorEjercicio
        : {};

    return {
        incrementoDefecto: Number(entrada.incrementoDefecto) > 0 ? Number(entrada.incrementoDefecto) : INCREMENTO_ESTABLE_DEFECTO,
        incrementosPorEjercicio: incrementos,
        variacionEstableKg: Number(entrada.variacionEstableKg) > 0 ? Number(entrada.variacionEstableKg) : VARIACION_ESTABLE_DEFECTO,
        incrementoEstableKg: Number(entrada.incrementoEstableKg) > 0 ? Number(entrada.incrementoEstableKg) : INCREMENTO_ESTABLE_DEFECTO,
        deload: {
            activa: Boolean(deload.activa),
            cadaSemanas: Number.isInteger(Number(deload.cadaSemanas)) ? Math.max(0, Number(deload.cadaSemanas)) : 0,
            reduccionPct: Number(deload.reduccionPct) >= 5 && Number(deload.reduccionPct) <= 50
                ? Number(deload.reduccionPct)
                : 10
        }
    };
}

function esSerieValida(serie) {
    const peso = Number(serie?.peso);
    const reps = Number(serie?.reps);
    return Number.isFinite(peso) && peso > 0 && Number.isInteger(reps) && reps >= 1 && reps <= 30;
}

function normalizarSerie(sesion, serie, indice) {
    return {
        posicion: indice,
        peso: Number(serie.peso),
        reps: Number(serie.reps),
        rm: calcular1RMEstimado(serie.peso, serie.reps),
        tipo: serie.tipo === "calentamiento" ? "calentamiento" : "efectiva",
        rpe: Number.isFinite(Number(serie.rpe)) ? Number(serie.rpe) : null,
        rir: Number.isFinite(Number(serie.rir)) ? Number(serie.rir) : null,
        entrenoId: sesion.id,
        fecha: sesion.fecha
    };
}

// Devuelve las sesiones del ejercicio ordenadas de más antigua a más reciente.
// Solo incluye series efectivas válidas (calentamiento no entra en la progresión).
export function obtenerHistorialEjercicio(entrenos, ejercicioId, { excluirEntrenoId = null } = {}) {
    if (!Array.isArray(entrenos)) {
        return [];
    }

    return entrenos
        .map((entreno, orden) => ({ entreno, orden }))
        .filter(({ entreno }) => (
            entreno
            && entreno.id !== excluirEntrenoId
            && typeof entreno.fecha === "string"
            && Array.isArray(entreno.ejercicios)
        ))
        .sort((a, b) => (
            a.entreno.fecha.localeCompare(b.entreno.fecha) || a.orden - b.orden
        ))
        .reduce((sesiones, { entreno }) => {
            const ejercicio = entreno.ejercicios.find((item) => item.ejercicioId === ejercicioId);

            if (!ejercicio || !Array.isArray(ejercicio.series)) {
                return sesiones;
            }

            const series = ejercicio.series
                .filter((serie) => esSerieValida(serie) && serie.tipo !== "calentamiento")
                .map((serie, indice) => normalizarSerie(entreno, serie, indice));

            if (series.length > 0) {
                sesiones.push({
                    entrenoId: entreno.id,
                    fecha: entreno.fecha,
                    series
                });
            }

            return sesiones;
        }, []);
}

function interpretarObjetivo(objetivo = {}) {
    const series = Number.isInteger(Number(objetivo.series)) && Number(objetivo.series) >= 1
        ? Number(objetivo.series)
        : 3;
    const repsMin = Number.isInteger(Number(objetivo.repsMin)) && Number(objetivo.repsMin) >= 1
        ? Number(objetivo.repsMin)
        : 8;
    const repsMax = Number.isInteger(Number(objetivo.repsMax)) && Number(objetivo.repsMax) >= repsMin
        ? Number(objetivo.repsMax)
        : Math.max(repsMin, 12);
    const pesoInicial = objetivo.pesoInicial === null || objetivo.pesoInicial === undefined || objetivo.pesoInicial === ""
        ? null
        : (Number(objetivo.pesoInicial) > 0 ? Number(objetivo.pesoInicial) : null);
    const incremento = Number(objetivo.incremento) > 0 ? Number(objetivo.incremento) : null;

    return { series, repsMin, repsMax, pesoInicial, incremento };
}

function esDeloadActivo(configDeload, entrenos, fecha) {
    if (configDeload.activa) {
        return true;
    }

    if (!configDeload.cadaSemanas || !Array.isArray(entrenos) || entrenos.length === 0) {
        return false;
    }

    const fechas = entrenos.map((entreno) => entreno?.fecha).filter(Boolean).sort();

    if (fechas.length === 0) {
        return false;
    }

    const inicio = new Date(`${fechas[0]}T12:00:00`);
    const actual = new Date(`${fecha || fechas[fechas.length - 1]}T12:00:00`);
    const semanas = Math.floor((actual - inicio) / (7 * 24 * 60 * 60 * 1000));

    return semanas > 0 && semanas % configDeload.cadaSemanas === 0;
}

function compararSesiones(sesionAnterior, sesionUltima, variacionEstableKg) {
    const comparaciones = [];
    const total = Math.max(sesionAnterior.series.length, sesionUltima.series.length);

    for (let posicion = 0; posicion < total; posicion += 1) {
        const anterior = sesionAnterior.series[posicion];
        const ultima = sesionUltima.series[posicion];

        if (!anterior || !ultima) {
            continue;
        }

        const delta = ultima.rm - anterior.rm;
        comparaciones.push({
            posicion,
            rmAnterior: redondear(anterior.rm, 2),
            rmUltimo: redondear(ultima.rm, 2),
            delta: redondear(delta, 2),
            estable: Math.abs(delta) < variacionEstableKg
        });
    }

    const suficiente = comparaciones.length > 0;
    const estable = suficiente && comparaciones.every((comparacion) => comparacion.estable);

    return { suficiente, estable, comparaciones };
}

export function calcularRecomendacionEjercicio({
    ejercicioId,
    entrenos = [],
    ejercicio = null,
    config = {},
    objetivo = {},
    excluirEntrenoId = null,
    fecha = null,
    forzarDeload = false
} = {}) {
    const cfg = normalizarConfig(config);
    const meta = interpretarObjetivo(objetivo);
    const incremento = meta.incremento
        ?? (Number(cfg.incrementosPorEjercicio[ejercicioId]) > 0
            ? Number(cfg.incrementosPorEjercicio[ejercicioId])
            : cfg.incrementoDefecto);
    const historial = obtenerHistorialEjercicio(entrenos, ejercicioId, { excluirEntrenoId });
    const ultimaSesion = historial.at(-1) ?? null;
    const sesionAnterior = historial.at(-2) ?? null;
    const deloadActivo = forzarDeload || esDeloadActivo(cfg.deload, entrenos, fecha);

    const base = {
        ejercicioId,
        incremento,
        variacionEstableKg: cfg.variacionEstableKg,
        seriesMin: meta.repsMin,
        seriesMax: meta.repsMax,
        ultimaSesion: ultimaSesion
            ? { entrenoId: ultimaSesion.entrenoId, fecha: ultimaSesion.fecha }
            : null,
        sesionAnterior: sesionAnterior
            ? { entrenoId: sesionAnterior.entrenoId, fecha: sesionAnterior.fecha }
            : null,
        comparaciones: [],
        series: []
    };

    const crearSeriesSinDatos = (motivo, accion = "mantener") => {
        const series = [];
        for (let posicion = 0; posicion < meta.series; posicion += 1) {
            series.push({
                posicion,
                pesoAnterior: null,
                repsAnteriores: null,
                pesoRecomendado: meta.pesoInicial,
                repsObjetivo: meta.repsMax,
                repsMin: meta.repsMin,
                repsMax: meta.repsMax,
                accion,
                motivo
            });
        }
        return series;
    };

    if (!ultimaSesion) {
        return {
            ...base,
            estado: "sin-datos",
            accion: meta.pesoInicial !== null ? "iniciar" : "mantener",
            motivo: meta.pesoInicial !== null
                ? "Sin historial: usa el peso inicial de la rutina."
                : "Sin historial suficiente: registra series para generar una recomendación.",
            series: crearSeriesSinDatos("Sin historial suficiente.", meta.pesoInicial !== null ? "iniciar" : "mantener")
        };
    }

    let estado;
    let comparacion = { suficiente: false, estable: false, comparaciones: [] };

    if (sesionAnterior) {
        comparacion = compararSesiones(sesionAnterior, ultimaSesion, cfg.variacionEstableKg);
    }

    if (deloadActivo) {
        estado = "deload";
    } else if (!comparacion.suficiente) {
        estado = "insuficiente";
    } else if (comparacion.estable) {
        estado = "estable";
    } else {
        estado = "inestable";
    }

    const esAsistido = Boolean(ejercicio?.asistido);
    const mejorUltima = ultimaSesion.series.reduce(
        (mejor, serie) => (!mejor || serie.rm > mejor.rm ? serie : mejor),
        null
    );
    const factorObjetivo = 1 + 0.033 * meta.repsMax;

    const series = [];
    let accionPrincipal = "mantener";
    let motivoPrincipal = "Mantén la carga hasta tener más evidencia.";

    for (let posicion = 0; posicion < meta.series; posicion += 1) {
        const ultima = ultimaSesion.series[posicion] ?? ultimaSesion.series.at(-1);
        const anterior = sesionAnterior?.series[posicion] ?? null;
        const comparacionPosicion = comparacion.comparaciones.find((item) => item.posicion === posicion) ?? null;
        const posicionEstable = Boolean(comparacionPosicion?.estable);
        const pesoAnterior = ultima.peso;
        const repsAnteriores = ultima.reps;
        let pesoRecomendado = pesoAnterior;
        let accion = "mantener";
        let motivo = "Carga estable: repite el peso y busca más repeticiones dentro del rango.";
        let repsObjetivo = Math.min(meta.repsMax, Math.max(meta.repsMin, repsAnteriores));

        if (deloadActivo) {
            const reduccion = cfg.deload.reduccionPct / 100;
            pesoRecomendado = redondearAIncremento(pesoAnterior * (1 - reduccion), incremento);
            if (pesoRecomendado <= 0) pesoRecomendado = pesoAnterior;
            accion = "deload";
            motivo = `Semana de descarga: reduce un ${cfg.deload.reduccionPct} % la carga.`;
            repsObjetivo = meta.repsMin;
            if (accionPrincipal !== "deload") accionPrincipal = "deload";
            if (motivoPrincipal === "Mantén la carga hasta tener más evidencia." || accionPrincipal === "deload") {
                motivoPrincipal = motivo;
            }
        } else if (esAsistido) {
            if (estado === "estable" && posicionEstable && repsAnteriores >= meta.repsMin && repsAnteriores < 20) {
                pesoRecomendado = Math.max(0, redondear(pesoAnterior - incremento, 2));
                accion = "reducir-asistencia";
                motivo = `Rendimiento estable: reduce la asistencia ${incremento} kg.`;
                repsObjetivo = meta.repsMin;
                accionPrincipal = "reducir-asistencia";
                motivoPrincipal = motivo;
            } else if (estado === "inestable") {
                accion = "mantener";
                motivo = "Rendimiento inestable: mantén la asistencia actual.";
            } else {
                motivo = "Sin dos sesiones estables: mantén la asistencia actual.";
            }
        } else if (estado === "estable" && posicionEstable) {
            if (repsAnteriores >= 20) {
                accion = "mantener";
                motivo = "Series de 20+ repeticiones: no se sube el peso automáticamente.";
            } else if (repsAnteriores >= meta.repsMin && (ultima.rpe === null || ultima.rpe <= 9.5)) {
                pesoRecomendado = redondearAIncremento(pesoAnterior + incremento, incremento);
                accion = "aumentar";
                motivo = `Rendimiento estable: sube ${incremento} kg.`;
                repsObjetivo = meta.repsMin;
                accionPrincipal = "aumentar";
                motivoPrincipal = motivo;
            } else if (ultima.rpe !== null && ultima.rpe > 9.5) {
                accion = "mantener";
                motivo = "RPE muy alto: repite el peso antes de subir.";
            } else {
                accion = "mantener";
                motivo = `Llega al menos a ${meta.repsMin} repeticiones antes de subir.`;
            }
        } else if (estado === "inestable") {
            const rmReferencia = mejorUltima ? mejorUltima.rm : ultima.rm;
            const orientativa = redondearAIncremento(rmReferencia / factorObjetivo, incremento);
            pesoRecomendado = Math.min(pesoAnterior, orientativa > 0 ? orientativa : pesoAnterior);
            accion = pesoRecomendado < pesoAnterior ? "orientar" : "mantener";
            motivo = pesoRecomendado < pesoAnterior
                ? `Rendimiento inestable: carga orientativa para ${meta.repsMax} reps.`
                : "Rendimiento inestable: no se aumenta la carga.";
            repsObjetivo = meta.repsMax;
            if (accionPrincipal === "mantener") {
                accionPrincipal = accion;
                motivoPrincipal = motivo;
            }
        } else {
            const rmReferencia = mejorUltima ? mejorUltima.rm : ultima.rm;
            const orientativa = redondearAIncremento(rmReferencia / factorObjetivo, incremento);
            pesoRecomendado = Math.min(pesoAnterior, orientativa > 0 ? orientativa : pesoAnterior);
            accion = "mantener";
            motivo = "Falta comparar dos sesiones: mantén la carga y consolida la técnica.";
            repsObjetivo = meta.repsMax;
        }

        series.push({
            posicion,
            pesoAnterior: redondear(pesoAnterior, 2),
            repsAnteriores,
            pesoRecomendado: redondear(pesoRecomendado, 2),
            repsObjetivo,
            repsMin: meta.repsMin,
            repsMax: meta.repsMax,
            accion,
            motivo
        });
    }

    if (estado === "deload") {
        accionPrincipal = "deload";
    } else if (estado === "estable" && accionPrincipal !== "aumentar" && accionPrincipal !== "reducir-asistencia") {
        accionPrincipal = "mantener";
        motivoPrincipal = series[0]?.motivo ?? motivoPrincipal;
    } else if (estado === "inestable" && accionPrincipal === "mantener") {
        accionPrincipal = "orientar";
        motivoPrincipal = series[0]?.motivo ?? motivoPrincipal;
    } else if (estado === "insuficiente") {
        accionPrincipal = "mantener";
        motivoPrincipal = series[0]?.motivo ?? motivoPrincipal;
    }

    if (estado === "estable" && series.every((serie) => serie.accion === "mantener")) {
        motivoPrincipal = series[0]?.motivo ?? motivoPrincipal;
    }

    return {
        ...base,
        estado,
        accion: accionPrincipal,
        motivo: motivoPrincipal,
        comparaciones: comparacion.comparaciones,
        series
    };
}

export function calcularRecomendacionesSesion({
    ejercicios = [],
    entrenos = [],
    ejerciciosPropios = [],
    config = {},
    fecha = null,
    excluirEntrenoId = null
} = {}) {
    return ejercicios.map((item) => {
        const ejercicio = item.ejercicio ?? null;
        return calcularRecomendacionEjercicio({
            ejercicioId: item.ejercicioId,
            ejercicio: ejercicio ?? item.ejercicio ?? null,
            entrenos,
            config,
            objetivo: item.objetivo ?? {},
            excluirEntrenoId,
            fecha
        });
    });
}
