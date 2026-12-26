// Estadísticas de entrenamiento, récords personales y seguimiento corporal.
// Módulo puro: todo se calcula desde los datos guardados, sin tocar el DOM.
import { esFechaISOValida, fechaLocalISO, hoyLocal, parsearFechaLocal } from "./fechas.js";
import {
    GRUPOS,
    GRUPOS_MUSCULARES_RANGO,
    MUSCULO_POR_GRUPO,
    obtenerEjercicio,
    obtenerTodosLosEjercicios
} from "./ejercicios.js";
import { calcular1RMEstimado } from "./estandares.js";
import { calcularMapaRecords, obtenerMejorSerie } from "./rangos.js";
import { calcularRachas, inicioSemana } from "./rachas.js";

export const CAMPOS_MEDIDA = Object.freeze([
    { clave: "cuello", nombre: "Cuello" },
    { clave: "pecho", nombre: "Pecho" },
    { clave: "cintura", nombre: "Cintura" },
    { clave: "cadera", nombre: "Cadera" },
    { clave: "brazo", nombre: "Brazo" },
    { clave: "muslo", nombre: "Muslo" },
    { clave: "pantorrilla", nombre: "Pantorrilla" }
]);

export function esSerieEfectiva(serie) {
    if (!serie || serie.tipo === "calentamiento") {
        return false;
    }

    const peso = Number(serie.peso);
    const reps = Number(serie.reps);
    return Number.isFinite(peso) && peso > 0 && Number.isInteger(reps) && reps >= 1 && reps <= 30;
}

export function calcularVolumenSeries(series) {
    if (!Array.isArray(series)) {
        return { series: 0, volumen: 0 };
    }

    return series.reduce((total, serie) => {
        if (!esSerieEfectiva(serie)) {
            return total;
        }

        return {
            series: total.series + 1,
            volumen: total.volumen + Number(serie.peso) * Number(serie.reps)
        };
    }, { series: 0, volumen: 0 });
}

export function resumirEntreno(entreno) {
    if (!entreno || !Array.isArray(entreno.ejercicios)) {
        return {
            totalSeries: 0,
            volumen: 0,
            totalEjercicios: 0,
            duracionMin: null,
            grupos: []
        };
    }

    let totalSeries = 0;
    let volumen = 0;
    const grupos = new Set();

    entreno.ejercicios.forEach((ejercicioEntreno) => {
        const calculo = calcularVolumenSeries(ejercicioEntreno?.series);
        totalSeries += calculo.series;
        volumen += calculo.volumen;
    });

    const duracion = Number(entreno.duracionMin);

    return {
        totalSeries,
        volumen,
        totalEjercicios: entreno.ejercicios.length,
        duracionMin: Number.isFinite(duracion) && duracion > 0 ? Math.round(duracion) : null,
        grupos: Array.from(grupos)
    };
}

export function desplazarFechaISO(fechaISO, dias) {
    const fecha = parsearFechaLocal(fechaISO);

    if (!fecha) {
        return null;
    }

    fecha.setDate(fecha.getDate() + dias);
    return fechaLocalISO(fecha);
}

function ordenarEntrenosAscendente(entrenos) {
    return (Array.isArray(entrenos) ? entrenos : [])
        .filter((entreno) => entreno && esFechaISOValida(entreno.fecha) && Array.isArray(entreno.ejercicios))
        .map((entreno, orden) => ({ entreno, orden }))
        .sort((a, b) => a.entreno.fecha.localeCompare(b.entreno.fecha) || a.orden - b.orden)
        .map((item) => item.entreno);
}

function redondear(valor, decimales = 1) {
    const factor = 10 ** decimales;
    return Math.round(valor * factor) / factor;
}

function mapaDeEjercicios(datos) {
    return new Map(
        obtenerTodosLosEjercicios(datos?.ejerciciosPropios ?? []).map((ejercicio) => [ejercicio.id, ejercicio])
    );
}

function obtenerGrupoMuscular(ejercicio) {
    if (!ejercicio) {
        return null;
    }

    return MUSCULO_POR_GRUPO[ejercicio.grupo] ?? null;
}

// Récords personales detallados por sesión. Se calculan en orden cronológico:
// 1RM estimado, peso máximo, repeticiones máximas y volumen por sesión.
export function calcularRecordsPersonales(datos, limite = 12) {
    const entrenos = ordenarEntrenosAscendente(datos?.entrenos);
    const mapa = mapaDeEjercicios(datos);
    const marcas = new Map();
    const eventos = [];

    entrenos.forEach((entreno) => {
        const ejerciciosDelEntreno = new Set();

        entreno.ejercicios.forEach((ejercicioEntreno) => {
            if (!ejercicioEntreno || ejerciciosDelEntreno.has(ejercicioEntreno.ejercicioId)) {
                return;
            }
            ejerciciosDelEntreno.add(ejercicioEntreno.ejercicioId);

            const series = Array.isArray(ejercicioEntreno.series)
                ? ejercicioEntreno.series.filter(esSerieEfectiva)
                : [];
            if (series.length === 0) {
                return;
            }

            const ejercicio = mapa.get(ejercicioEntreno.ejercicioId);
            const nombre = ejercicio?.nombre ?? "Ejercicio eliminado";
            const grupo = ejercicio?.grupo ?? "Sin grupo";
            const marca = marcas.get(ejercicioEntreno.ejercicioId) ?? {
                rm: 0,
                peso: 0,
                reps: 0,
                volumen: 0,
                primeraVez: false
            };
            marcas.set(ejercicioEntreno.ejercicioId, marca);
            const mejorSerie = obtenerMejorSerie(series);
            const volumenSesion = calcularVolumenSeries(series).volumen;
            const pesoMaximo = Math.max(...series.map((serie) => Number(serie.peso)));
            const repsMaximas = Math.max(...series.map((serie) => Number(serie.reps)));
            const base = {
                ejercicioId: ejercicioEntreno.ejercicioId,
                nombre,
                grupo,
                fecha: entreno.fecha,
                entrenoId: entreno.id
            };

            if (!marca.primeraVez) {
                marca.primeraVez = true;
                marca.rm = mejorSerie?.rm ?? 0;
                marca.peso = pesoMaximo;
                marca.reps = repsMaximas;
                marca.volumen = volumenSesion;
                eventos.push({
                    ...base,
                    tipo: "primer-registro",
                    etiqueta: "Primer registro",
                    valor: mejorSerie?.rm ?? 0,
                    anterior: null,
                    peso: mejorSerie?.peso ?? null,
                    reps: mejorSerie?.reps ?? null
                });
                return;
            }

            if (mejorSerie && mejorSerie.rm > marca.rm + 0.000001) {
                eventos.push({
                    ...base,
                    tipo: "1rm",
                    etiqueta: "1RM estimado",
                    valor: redondear(mejorSerie.rm, 1),
                    anterior: redondear(marca.rm, 1),
                    peso: mejorSerie.peso,
                    reps: mejorSerie.reps
                });
                marca.rm = mejorSerie.rm;
            }

            if (pesoMaximo > marca.peso + 0.000001) {
                eventos.push({
                    ...base,
                    tipo: "peso",
                    etiqueta: "Peso máximo",
                    valor: pesoMaximo,
                    anterior: marca.peso,
                    peso: pesoMaximo,
                    reps: null
                });
                marca.peso = pesoMaximo;
            }

            if (repsMaximas > marca.reps) {
                eventos.push({
                    ...base,
                    tipo: "reps",
                    etiqueta: "Repeticiones máximas",
                    valor: repsMaximas,
                    anterior: marca.reps,
                    peso: null,
                    reps: repsMaximas
                });
                marca.reps = repsMaximas;
            }

            if (volumenSesion > marca.volumen + 0.000001) {
                eventos.push({
                    ...base,
                    tipo: "volumen",
                    etiqueta: "Volumen por sesión",
                    valor: redondear(volumenSesion, 0),
                    anterior: redondear(marca.volumen, 0),
                    peso: null,
                    reps: null
                });
                marca.volumen = volumenSesion;
            }
        });
    });

    return eventos
        .map((evento, orden) => ({ ...evento, orden }))
        .sort((a, b) => b.fecha.localeCompare(a.fecha) || b.orden - a.orden)
        .slice(0, Math.max(0, limite))
        .map(({ orden, ...evento }) => evento);
}

export function calcularHistorialSemanal(datos, { hoy = hoyLocal(), semanas = 8 } = {}) {
    const total = Math.max(1, Math.min(52, Number(semanas) || 8));
    const semanaActual = inicioSemana(hoy);
    const semanasMapa = new Map();

    for (let indice = total - 1; indice >= 0; indice -= 1) {
        const inicio = desplazarFechaISO(semanaActual, -7 * indice);
        if (inicio) {
            semanasMapa.set(inicio, {
                inicio,
                fin: desplazarFechaISO(inicio, 6),
                entrenos: 0,
                volumen: 0
            });
        }
    }

    ordenarEntrenosAscendente(datos?.entrenos).forEach((entreno) => {
        const inicio = inicioSemana(entreno.fecha);
        if (!inicio || !semanasMapa.has(inicio)) {
            return;
        }

        const registro = semanasMapa.get(inicio);
        registro.entrenos += 1;
        registro.volumen += resumirEntreno(entreno).volumen;
    });

    return Array.from(semanasMapa.values());
}

export function calcularSeriesSemanaActual(datos, hoy = hoyLocal()) {
    const inicio = inicioSemana(hoy);
    const entrenos = ordenarEntrenosAscendente(datos?.entrenos);
    const registro = new Map();

    entrenos.forEach((entreno) => {
        const actual = registro.get(entreno.fecha) ?? { entrenos: 0, series: 0, volumen: 0, duracionMin: 0 };
        const resumen = resumirEntreno(entreno);
        actual.entrenos += 1;
        actual.series += resumen.totalSeries;
        actual.volumen += resumen.volumen;
        actual.duracionMin += resumen.duracionMin ?? 0;
        registro.set(entreno.fecha, actual);
    });

    const dias = [];

    for (let indice = 0; indice < 7; indice += 1) {
        const fecha = desplazarFechaISO(inicio, indice);
        const datosDia = registro.get(fecha) ?? { entrenos: 0, series: 0, volumen: 0, duracionMin: 0 };
        dias.push({
            fecha,
            diaSemana: indice + 1,
            esHoy: fecha === hoy,
            esFuturo: fecha > hoy,
            ...datosDia
        });
    }

    return dias;
}

function semanasEntre(inicio, fin) {
    const a = parsearFechaLocal(inicio);
    const b = parsearFechaLocal(fin);
    if (!a || !b) {
        return 1;
    }

    return Math.max(1, Math.floor((b - a) / (7 * 24 * 60 * 60 * 1000)) + 1);
}

export function calcularEstadisticasGenerales(datos, { hoy = hoyLocal() } = {}) {
    const entrenos = ordenarEntrenosAscendente(datos?.entrenos);
    const mapa = mapaDeEjercicios(datos);
    const records = calcularMapaRecords(entrenos);
    const totalRecords = Array.from(records.values()).reduce((total, set) => total + set.size, 0);
    const racha = calcularRachas(entrenos, datos?.ajustes?.objetivoSemanal ?? 3, hoy);

    let totalSeries = 0;
    let volumenTotal = 0;
    let tiempoTotalMin = 0;
    let entrenosConDuracion = 0;

    const porGrupo = new Map(GRUPOS.map((grupo) => [grupo, { series: 0, volumen: 0 }]));
    const porMusculo = new Map(GRUPOS_MUSCULARES_RANGO.map((musculo) => [musculo, { series: 0, volumen: 0 }]));
    const ejerciciosUnicos = new Set();

    entrenos.forEach((entreno) => {
        const resumen = resumirEntreno(entreno);
        totalSeries += resumen.totalSeries;
        volumenTotal += resumen.volumen;

        if (resumen.duracionMin !== null) {
            tiempoTotalMin += resumen.duracionMin;
            entrenosConDuracion += 1;
        }

        entreno.ejercicios.forEach((ejercicioEntreno) => {
            const ejercicio = mapa.get(ejercicioEntreno.ejercicioId) ?? null;
            const calculo = calcularVolumenSeries(ejercicioEntreno.series);

            if (!ejercicio || calculo.series === 0) {
                return;
            }

            ejerciciosUnicos.add(ejercicio.id);
            const musculo = obtenerGrupoMuscular(ejercicio);

            if (porGrupo.has(ejercicio.grupo)) {
                const acumulado = porGrupo.get(ejercicio.grupo);
                acumulado.series += calculo.series;
                acumulado.volumen += calculo.volumen;
            }

            if (musculo && porMusculo.has(musculo)) {
                const acumulado = porMusculo.get(musculo);
                acumulado.series += calculo.series;
                acumulado.volumen += calculo.volumen;
            }
        });
    });

    const semanas = entrenos.length > 0 ? semanasEntre(entrenos[0].fecha, hoy) : 0;
    const historialSemanal = calcularHistorialSemanal(datos, { hoy, semanas: 8 });
    const seriesSemanaActual = calcularSeriesSemanaActual(datos, hoy);

    return {
        totalEntrenos: entrenos.length,
        totalSeries,
        volumenTotal,
        tiempoTotalMin,
        entrenosConDuracion,
        promedioDuracionMin: entrenosConDuracion > 0 ? Math.round(tiempoTotalMin / entrenosConDuracion) : null,
        ejerciciosUnicos: ejerciciosUnicos.size,
        semanasActivas: semanas,
        frecuenciaSemanalPromedio: semanas > 0 ? redondear(entrenos.length / semanas, 1) : 0,
        totalRecords,
        racha,
        seriesSemanaActual,
        historialSemanal,
        porGrupo: GRUPOS.map((nombre) => ({ nombre, ...porGrupo.get(nombre) })),
        porMusculo: GRUPOS_MUSCULARES_RANGO.map((nombre) => ({ nombre, ...porMusculo.get(nombre) })),
        prs: calcularRecordsPersonales(datos, 10),
        ultimosEntrenos: [...entrenos]
            .reverse()
            .slice(0, 6)
            .map((entreno) => ({
                id: entreno.id,
                fecha: entreno.fecha,
                ...resumirEntreno(entreno)
            }))
    };
}

function crearSesionEjercicio(entreno, ejercicioEntreno) {
    const series = Array.isArray(ejercicioEntreno.series)
        ? ejercicioEntreno.series.filter(esSerieEfectiva).map((serie) => {
            const peso = Number(serie.peso);
            const reps = Number(serie.reps);
            return {
                peso,
                reps,
                rm: calcular1RMEstimado(peso, reps),
                volumen: peso * reps,
                rpe: Number.isFinite(Number(serie.rpe)) && serie.rpe !== undefined && serie.rpe !== "" ? Number(serie.rpe) : null,
                rir: Number.isFinite(Number(serie.rir)) && serie.rir !== undefined && serie.rir !== "" ? Number(serie.rir) : null,
                tipo: serie.tipo === "calentamiento" ? "calentamiento" : "efectiva"
            };
        })
        : [];

    if (series.length === 0) {
        return null;
    }

    const mejor = obtenerMejorSerie(series);
    const volumen = calcularVolumenSeries(series).volumen;

    return {
        fecha: entreno.fecha,
        entrenoId: entreno.id,
        series,
        mejorSerie: mejor,
        pesoMaximo: Math.max(...series.map((serie) => serie.peso)),
        repsMaximas: Math.max(...series.map((serie) => serie.reps)),
        rmMaximo: mejor?.rm ?? 0,
        volumen
    };
}

// Historial y mejores marcas de un ejercicio concreto.
export function calcularEstadisticasEjercicio(datos, ejercicioId) {
    const entrenos = ordenarEntrenosAscendente(datos?.entrenos);
    const ejercicio = obtenerEjercicio(ejercicioId, datos?.ejerciciosPropios ?? []);
    const sesiones = [];

    entrenos.forEach((entreno) => {
        const ejercicioEntreno = entreno.ejercicios.find((item) => item?.ejercicioId === ejercicioId);
        if (!ejercicioEntreno) {
            return;
        }

        const sesion = crearSesionEjercicio(entreno, ejercicioEntreno);
        if (sesion) {
            sesiones.push(sesion);
        }
    });

    const mejorPeso = sesiones.reduce((mejor, sesion) => (
        !mejor || sesion.pesoMaximo > mejor.valor
            ? { valor: sesion.pesoMaximo, fecha: sesion.fecha, reps: sesion.mejorSerie?.reps ?? null }
            : mejor
    ), null);
    const mejorReps = sesiones.reduce((mejor, sesion) => (
        !mejor || sesion.repsMaximas > mejor.valor
            ? { valor: sesion.repsMaximas, fecha: sesion.fecha }
            : mejor
    ), null);
    const mejorRM = sesiones.reduce((mejor, sesion) => (
        !mejor || sesion.rmMaximo > mejor.valor
            ? { valor: sesion.rmMaximo, fecha: sesion.fecha, peso: sesion.mejorSerie?.peso ?? null, reps: sesion.mejorSerie?.reps ?? null }
            : mejor
    ), null);
    const mejorVolumen = sesiones.reduce((mejor, sesion) => (
        !mejor || sesion.volumen > mejor.valor
            ? { valor: sesion.volumen, fecha: sesion.fecha }
            : mejor
    ), null);

    const primera = sesiones[0] ?? null;
    const ultima = sesiones.at(-1) ?? null;

    return {
        ejercicioId,
        nombre: ejercicio?.nombre ?? "Ejercicio eliminado",
        grupo: ejercicio?.grupo ?? null,
        rankeable: Boolean(ejercicio?.rankeable),
        sesiones,
        totalSesiones: sesiones.length,
        totalSeries: sesiones.reduce((total, sesion) => total + sesion.series.length, 0),
        volumenTotal: sesiones.reduce((total, sesion) => total + sesion.volumen, 0),
        mejorPeso,
        mejorReps,
        mejorRM,
        mejorVolumen,
        cambioRM: primera && ultima ? ultima.rmMaximo - primera.rmMaximo : 0
    };
}

// Estadísticas musculares de las últimas `semanas` (por defecto 4) y de la
// semana en curso. Solo cuentan series efectivas (sin calentamiento).
export function calcularEstadisticasMusculares(datos, { hoy = hoyLocal(), semanas = 4 } = {}) {
    const totalSemanas = Math.max(1, Math.min(26, Number(semanas) || 4));
    const inicioActual = inicioSemana(hoy);
    const inicioVentana = desplazarFechaISO(inicioActual, -7 * (totalSemanas - 1));
    const entrenos = ordenarEntrenosAscendente(datos?.entrenos);
    const mapa = mapaDeEjercicios(datos);

    const registro = new Map(GRUPOS_MUSCULARES_RANGO.map((musculo) => [musculo, {
        musculo,
        seriesVentana: 0,
        seriesSemanaActual: 0,
        volumenVentana: 0,
        entrenosVentana: new Set(),
        grupos: new Set()
    }]));

    entrenos.forEach((entreno) => {
        if (entreno.fecha < inicioVentana || entreno.fecha > hoy) {
            return;
        }

        const enSemanaActual = entreno.fecha >= inicioActual;

        entreno.ejercicios.forEach((ejercicioEntreno) => {
            const ejercicio = mapa.get(ejercicioEntreno?.ejercicioId) ?? null;
            const musculo = obtenerGrupoMuscular(ejercicio);
            if (!musculo || !registro.has(musculo)) {
                return;
            }

            const calculo = calcularVolumenSeries(ejercicioEntreno.series);
            if (calculo.series === 0) {
                return;
            }

            const acumulado = registro.get(musculo);
            acumulado.seriesVentana += calculo.series;
            acumulado.volumenVentana += calculo.volumen;
            acumulado.entrenosVentana.add(entreno.id);
            acumulado.grupos.add(ejercicio.grupo);

            if (enSemanaActual) {
                acumulado.seriesSemanaActual += calculo.series;
            }
        });
    });

    const totalSeriesVentana = Array.from(registro.values())
        .reduce((total, item) => total + item.seriesVentana, 0);

    return {
        semanas: totalSemanas,
        inicioVentana,
        inicioSemanaActual: inicioActual,
        totalSeriesVentana,
        musculos: GRUPOS_MUSCULARES_RANGO.map((musculo) => {
            const item = registro.get(musculo);
            return {
                musculo,
                grupos: Array.from(item.grupos),
                seriesVentana: item.seriesVentana,
                seriesPorSemana: redondear(item.seriesVentana / totalSemanas, 1),
                seriesSemanaActual: item.seriesSemanaActual,
                volumenVentana: item.volumenVentana,
                frecuencia: item.entrenosVentana.size,
                distribucionPct: totalSeriesVentana > 0
                    ? redondear((item.seriesVentana / totalSeriesVentana) * 100, 1)
                    : 0
            };
        })
    };
}

export function calcularProgresoCorporal(datos) {
    const pesos = (Array.isArray(datos?.historialPesoCorporal) ? datos.historialPesoCorporal : [])
        .filter((registro) => registro && esFechaISOValida(registro.fecha) && Number.isFinite(Number(registro.peso)))
        .map((registro) => ({ fecha: registro.fecha, valor: Number(registro.peso) }))
        .sort((a, b) => a.fecha.localeCompare(b.fecha));

    const medidas = (Array.isArray(datos?.medidasCorporales) ? datos.medidasCorporales : [])
        .filter((registro) => registro && esFechaISOValida(registro.fecha))
        .slice()
        .sort((a, b) => a.fecha.localeCompare(b.fecha));

    const fotos = (Array.isArray(datos?.fotosProgreso) ? datos.fotosProgreso : [])
        .filter((foto) => foto && typeof foto.dataUrl === "string")
        .slice()
        .sort((a, b) => b.fecha.localeCompare(a.fecha));

    const ultimaMedida = medidas.at(-1) ?? null;
    const penultimaMedida = medidas.at(-2) ?? null;
    const ultimoPeso = pesos.at(-1) ?? null;
    const pesoPrevio = pesos.at(-2) ?? null;

    return {
        pesos,
        pesoActual: ultimoPeso?.valor ?? null,
        cambioPeso: ultimoPeso && pesoPrevio ? redondear(ultimoPeso.valor - pesoPrevio.valor, 1) : 0,
        cambioPesoTotal: pesos.length > 1 ? redondear(pesos.at(-1).valor - pesos[0].valor, 1) : 0,
        medidas,
        ultimaMedida,
        ultimaFechaMedida: ultimaMedida?.fecha ?? null,
        deltasMedida: CAMPOS_MEDIDA.reduce((deltas, campo) => {
            if (ultimaMedida && penultimaMedida
                && Number.isFinite(Number(ultimaMedida[campo.clave]))
                && Number.isFinite(Number(penultimaMedida[campo.clave]))) {
                deltas[campo.clave] = redondear(Number(ultimaMedida[campo.clave]) - Number(penultimaMedida[campo.clave]), 1);
            } else {
                deltas[campo.clave] = null;
            }
            return deltas;
        }, {}),
        fotos: fotos.map((foto) => ({ ...foto })),
        totalFotos: fotos.length
    };
}

export function crearResumenSemanal(datos, { hoy = hoyLocal() } = {}) {
    const estadisticas = calcularEstadisticasGenerales(datos, { hoy });
    const semana = estadisticas.seriesSemanaActual;
    return {
        entrenos: semana.reduce((total, dia) => total + dia.entrenos, 0),
        series: semana.reduce((total, dia) => total + dia.series, 0),
        volumen: semana.reduce((total, dia) => total + dia.volumen, 0),
        duracionMin: semana.reduce((total, dia) => total + dia.duracionMin, 0),
        dias: semana
    };
}
