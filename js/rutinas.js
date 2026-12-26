// Modelo y programación de rutinas. Módulo puro (sin DOM).
import { hoyLocal } from "./fechas.js";

function generarId(prefijo) {
    if (globalThis.crypto?.randomUUID) {
        return `${prefijo}-${globalThis.crypto.randomUUID()}`;
    }

    return `${prefijo}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function crearEjercicioRutina(ejercicioId, opciones = {}) {
    const repsMin = Number.isInteger(Number(opciones.repsMin)) ? Number(opciones.repsMin) : 8;
    const repsMax = Number.isInteger(Number(opciones.repsMax)) ? Number(opciones.repsMax) : 12;

    return {
        id: generarId("rej"),
        ejercicioId,
        series: Number.isInteger(Number(opciones.series)) && Number(opciones.series) >= 1 ? Number(opciones.series) : 3,
        repsMin,
        repsMax: Math.max(repsMin, repsMax),
        pesoInicial: opciones.pesoInicial === null || opciones.pesoInicial === undefined || opciones.pesoInicial === ""
            ? null
            : Number(opciones.pesoInicial),
        descansoSeg: Number.isInteger(Number(opciones.descansoSeg)) ? Math.max(0, Math.min(900, Number(opciones.descansoSeg))) : 90,
        nota: typeof opciones.nota === "string" ? opciones.nota.slice(0, 240) : "",
        superserie: typeof opciones.superserie === "string" && opciones.superserie.trim()
            ? opciones.superserie.trim().slice(0, 30)
            : null,
        incremento: opciones.incremento === null || opciones.incremento === undefined || opciones.incremento === ""
            ? null
            : Number(opciones.incremento)
    };
}

export function crearDiaVacio(nombre = "Día 1", descansoSeg = 90) {
    return {
        id: generarId("dia"),
        nombre,
        descansoSeg,
        ejercicios: []
    };
}

export function crearRutinaVacia({ nombre = "Nueva rutina", fecha = hoyLocal() } = {}) {
    return {
        id: generarId("rutina"),
        nombre,
        descripcion: "",
        objetivo: "fuerza",
        nivel: "intermedio",
        equipamiento: [],
        creadaEl: fecha,
        actualizadaEl: fecha,
        dias: [crearDiaVacio("Día 1")]
    };
}

function diaDesdePlantilla(nombre, ejercicios, descansoSeg = 90) {
    return {
        id: generarId("dia"),
        nombre,
        descansoSeg,
        ejercicios: ejercicios.map(([ejercicioId, series, repsMin, repsMax, descanso, nota, superserie]) => (
            crearEjercicioRutina(ejercicioId, {
                series,
                repsMin,
                repsMax,
                descansoSeg: descanso ?? descansoSeg,
                nota: nota ?? "",
                superserie: superserie ?? null
            })
        ))
    };
}

const PLANTILLAS_DEFINICION = [
    {
        clave: "full-body",
        nombre: "Full Body",
        descripcion: "Cuerpo completo en 2-3 sesiones semanales. Ideal si entrenas pocos días o empiezas.",
        objetivo: "fuerza",
        nivel: "principiante",
        equipamiento: ["Máquina", "Barra", "Polea", "Mancuernas"],
        dias: [
            ["Día A · Cuerpo completo", [
                ["sentadilla-smith", 3, 8, 12, 120],
                ["press-banca", 3, 8, 12, 120],
                ["remo-sentado-cerrado", 3, 8, 12, 90],
                ["press-militar", 3, 8, 12, 90],
                ["curl-barra-z", 3, 10, 15, 60],
                ["crunch-maquina", 3, 12, 15, 60]
            ]],
            ["Día B · Cuerpo completo", [
                ["prensa-piernas", 3, 10, 12, 120],
                ["press-inclinado-maquina", 3, 8, 12, 90],
                ["jalon-al-pecho", 3, 8, 12, 90],
                ["elevaciones-laterales", 3, 12, 15, 60],
                ["press-frances", 3, 10, 15, 60],
                ["elevacion-piernas-polea", 3, 10, 15, 60]
            ]]
        ]
    },
    {
        clave: "upper-lower",
        nombre: "Upper / Lower",
        descripcion: "Torso y pierna repartidos en 4 sesiones semanales para equilibrar fuerza y volumen.",
        objetivo: "hipertrofia",
        nivel: "intermedio",
        equipamiento: ["Barra", "Mancuernas", "Máquina", "Polea", "Smith"],
        dias: [
            ["Upper A · Empuje y tirón", [
                ["press-banca", 4, 6, 10, 120],
                ["remo-t", 4, 6, 10, 120],
                ["press-militar", 3, 8, 12, 90],
                ["jalon-al-pecho", 3, 8, 12, 90],
                ["curl-martillo", 3, 10, 15, 60],
                ["extension-triceps-polea", 3, 10, 15, 60]
            ]],
            ["Lower A · Cuádriceps", [
                ["sentadilla-smith", 4, 6, 10, 150],
                ["prensa-piernas", 3, 10, 12, 120],
                ["extension-piernas", 3, 12, 15, 60],
                ["curl-femoral", 3, 10, 15, 60],
                ["gemelos-sentados", 4, 12, 20, 60]
            ]],
            ["Upper B · Tirón y empuje", [
                ["press-inclinado-mancuernas", 4, 8, 12, 120],
                ["jalon-cerrado", 4, 8, 12, 90],
                ["remo-mancuerna", 3, 8, 12, 90],
                ["elevaciones-laterales", 3, 12, 15, 60],
                ["cruces-polea", 3, 12, 15, 60],
                ["press-frances", 3, 10, 15, 60]
            ]],
            ["Lower B · Isquios y glúteo", [
                ["hip-thrust", 4, 8, 10, 120],
                ["sentadilla-hacka", 3, 8, 12, 120],
                ["curl-femoral-sentado", 3, 10, 15, 60],
                ["extension-piernas", 3, 12, 15, 60],
                ["gemelos-sentados", 4, 12, 20, 60]
            ]]
        ]
    },
    {
        clave: "push-pull-legs",
        nombre: "Push / Pull / Legs",
        descripcion: "Empuje, tirón y pierna en tres sesiones. Muy equilibrado para 3-6 días por semana.",
        objetivo: "hipertrofia",
        nivel: "intermedio",
        equipamiento: ["Barra", "Mancuernas", "Máquina", "Polea", "Smith"],
        dias: [
            ["Push", [
                ["press-banca", 4, 6, 10, 120],
                ["press-inclinado-maquina", 3, 8, 12, 90],
                ["press-militar", 3, 8, 12, 90],
                ["elevaciones-laterales", 3, 12, 15, 60],
                ["extension-triceps-polea", 3, 12, 15, 60],
                ["jalon-tras-nuca", 3, 10, 15, 60]
            ]],
            ["Pull", [
                ["jalon-al-pecho", 4, 8, 12, 90],
                ["remo-sentado-cerrado", 4, 8, 12, 90],
                ["remo-mancuerna", 3, 8, 12, 90],
                ["face-pull", 3, 12, 15, 60],
                ["curl-barra-z", 3, 8, 12, 60],
                ["curl-polea", 3, 10, 15, 60]
            ]],
            ["Legs", [
                ["sentadilla-smith", 4, 6, 10, 150],
                ["hip-thrust", 3, 8, 12, 120],
                ["extension-piernas", 3, 12, 15, 60],
                ["curl-femoral", 3, 10, 15, 60],
                ["gemelos-sentados", 4, 12, 20, 60],
                ["crunch-maquina", 3, 12, 15, 60]
            ]]
        ]
    },
    {
        clave: "torso-pierna",
        nombre: "Torso / Pierna",
        descripcion: "Dos sesiones semanales claras: torso y pierna. Fácil de mantener y progresar.",
        objetivo: "fuerza",
        nivel: "principiante",
        equipamiento: ["Barra", "Máquina", "Polea", "Mancuernas"],
        dias: [
            ["Torso", [
                ["press-banca", 4, 6, 10, 120],
                ["remo-sentado-cerrado", 4, 8, 12, 90],
                ["press-militar", 3, 8, 12, 90],
                ["jalon-al-pecho", 3, 8, 12, 90],
                ["curl-martillo", 3, 10, 15, 60],
                ["extension-triceps-polea", 3, 10, 15, 60]
            ]],
            ["Pierna", [
                ["sentadilla-smith", 4, 6, 10, 150],
                ["prensa-piernas", 3, 10, 12, 120],
                ["curl-femoral", 3, 10, 15, 60],
                ["extension-piernas", 3, 12, 15, 60],
                ["gemelos-sentados", 4, 12, 20, 60]
            ]]
        ]
    }
];

export const PLANTILLAS = Object.freeze(
    PLANTILLAS_DEFINICION.map((plantilla) => Object.freeze({
        clave: plantilla.clave,
        nombre: plantilla.nombre,
        descripcion: plantilla.descripcion,
        objetivo: plantilla.objetivo,
        nivel: plantilla.nivel,
        equipamiento: Object.freeze([...plantilla.equipamiento]),
        dias: plantilla.dias.length,
        ejercicios: plantilla.dias.reduce((total, [, lista]) => total + lista.length, 0)
    }))
);

export function obtenerPlantilla(clave) {
    return PLANTILLAS_DEFINICION.find((plantilla) => plantilla.clave === clave) ?? null;
}

export function crearRutinaDesdePlantilla(clave, { fecha = hoyLocal() } = {}) {
    const plantilla = obtenerPlantilla(clave);

    if (!plantilla) {
        return null;
    }

    return {
        id: generarId("rutina"),
        nombre: plantilla.nombre,
        descripcion: plantilla.descripcion,
        objetivo: plantilla.objetivo,
        nivel: plantilla.nivel,
        equipamiento: [...plantilla.equipamiento],
        creadaEl: fecha,
        actualizadaEl: fecha,
        dias: plantilla.dias.map(([nombre, ejercicios]) => diaDesdePlantilla(nombre, ejercicios))
    };
}

export function duplicarRutina(rutina, { fecha = hoyLocal() } = {}) {
    if (!rutina || typeof rutina !== "object") {
        return null;
    }

    return {
        ...rutina,
        id: generarId("rutina"),
        nombre: `${rutina.nombre} (copia)`.slice(0, 60),
        creadaEl: fecha,
        actualizadaEl: fecha,
        equipamiento: [...(rutina.equipamiento ?? [])],
        dias: (rutina.dias ?? []).map((dia) => ({
            ...dia,
            id: generarId("dia"),
            ejercicios: (dia.ejercicios ?? []).map((ejercicio) => ({
                ...ejercicio,
                id: generarId("rej")
            }))
        }))
    };
}

function clonarRutina(rutina) {
    return {
        ...rutina,
        equipamiento: [...(rutina.equipamiento ?? [])],
        dias: (rutina.dias ?? []).map((dia) => ({
            ...dia,
            ejercicios: (dia.ejercicios ?? []).map((ejercicio) => ({ ...ejercicio }))
        }))
    };
}

export function validarRutina(rutina, idsEjerciciosValidos = null) {
    if (!rutina || typeof rutina !== "object") {
        return { valido: false, error: "La rutina no es válida." };
    }

    const nombre = String(rutina.nombre ?? "").trim().replace(/\s+/g, " ");
    if (nombre.length < 2 || nombre.length > 60) {
        return { valido: false, error: "El nombre de la rutina debe tener entre 2 y 60 caracteres." };
    }

    if (!Array.isArray(rutina.dias) || rutina.dias.length === 0) {
        return { valido: false, error: "Añade al menos un día de entrenamiento." };
    }

    if (rutina.dias.length > 14) {
        return { valido: false, error: "Una rutina no puede tener más de 14 días." };
    }

    const idsDias = new Set();
    const dias = [];

    for (let indiceDia = 0; indiceDia < rutina.dias.length; indiceDia += 1) {
        const dia = rutina.dias[indiceDia];
        if (!dia || typeof dia !== "object") {
            return { valido: false, error: `El día ${indiceDia + 1} no es válido.` };
        }

        const nombreDia = String(dia.nombre ?? "").trim().replace(/\s+/g, " ");
        if (nombreDia.length < 2 || nombreDia.length > 50) {
            return { valido: false, error: `El día ${indiceDia + 1} necesita un nombre de 2 a 50 caracteres.` };
        }

        if (idsDias.has(dia.id)) {
            return { valido: false, error: "Hay días duplicados en la rutina." };
        }
        idsDias.add(dia.id);

        if (!Array.isArray(dia.ejercicios) || dia.ejercicios.length === 0) {
            return { valido: false, error: `Añade al menos un ejercicio al día "${nombreDia}".` };
        }

        const ejercicios = [];
        const vistos = new Set();

        for (let indiceEjercicio = 0; indiceEjercicio < dia.ejercicios.length; indiceEjercicio += 1) {
            const item = dia.ejercicios[indiceEjercicio];
            if (!item || typeof item !== "object" || typeof item.ejercicioId !== "string" || !item.ejercicioId) {
                return { valido: false, error: `Hay un ejercicio no válido en "${nombreDia}".` };
            }

            if (idsEjerciciosValidos && !idsEjerciciosValidos.has(item.ejercicioId)) {
                return { valido: false, error: `Un ejercicio de "${nombreDia}" ya no existe en la biblioteca.` };
            }

            if (vistos.has(item.ejercicioId)) {
                return { valido: false, error: `Hay un ejercicio repetido en "${nombreDia}".` };
            }
            vistos.add(item.ejercicioId);

            const series = Number(item.series);
            const repsMin = Number(item.repsMin);
            const repsMax = Number(item.repsMax);
            const descansoSeg = Number(item.descansoSeg);

            if (!Number.isInteger(series) || series < 1 || series > 20) {
                return { valido: false, error: `Las series de "${nombreDia}" deben estar entre 1 y 20.` };
            }
            if (!Number.isInteger(repsMin) || !Number.isInteger(repsMax) || repsMin < 1 || repsMax > 50 || repsMin > repsMax) {
                return { valido: false, error: `El rango de repeticiones de "${nombreDia}" no es válido.` };
            }
            if (!Number.isInteger(descansoSeg) || descansoSeg < 0 || descansoSeg > 900) {
                return { valido: false, error: `El descanso de "${nombreDia}" debe estar entre 0 y 900 segundos.` };
            }

            const pesoInicial = item.pesoInicial === null || item.pesoInicial === undefined || item.pesoInicial === ""
                ? null
                : Number(item.pesoInicial);
            if (pesoInicial !== null && (!Number.isFinite(pesoInicial) || pesoInicial < 0.5 || pesoInicial > 500)) {
                return { valido: false, error: `El peso inicial de "${nombreDia}" debe estar entre 0,5 y 500 kg.` };
            }

            const incremento = item.incremento === null || item.incremento === undefined || item.incremento === ""
                ? null
                : Number(item.incremento);
            if (incremento !== null && (!Number.isFinite(incremento) || incremento < 0.5 || incremento > 20)) {
                return { valido: false, error: `El incremento de "${nombreDia}" debe estar entre 0,5 y 20 kg.` };
            }

            ejercicios.push({
                ...item,
                series,
                repsMin,
                repsMax,
                descansoSeg,
                pesoInicial,
                incremento,
                nota: String(item.nota ?? "").trim().slice(0, 240),
                superserie: typeof item.superserie === "string" && item.superserie.trim()
                    ? item.superserie.trim().slice(0, 30)
                    : null
            });
        }

        dias.push({
            ...dia,
            nombre: nombreDia,
            descansoSeg: Number.isInteger(Number(dia.descansoSeg)) ? Number(dia.descansoSeg) : 90,
            ejercicios
        });
    }

    return {
        valido: true,
        rutina: {
            ...clonarRutina(rutina),
            nombre,
            descripcion: String(rutina.descripcion ?? "").trim().slice(0, 400),
            objetivo: String(rutina.objetivo ?? "").trim().slice(0, 30),
            nivel: ["principiante", "intermedio", "avanzado"].includes(rutina.nivel) ? rutina.nivel : "intermedio",
            equipamiento: Array.isArray(rutina.equipamiento)
                ? [...new Set(rutina.equipamiento.map((item) => String(item).trim()).filter(Boolean))].slice(0, 10)
                : [],
            dias
        }
    };
}

export function obtenerDiaRutina(rutina, diaId) {
    return rutina?.dias?.find((dia) => dia.id === diaId) ?? null;
}

export function contarEjerciciosRutina(rutina) {
    return (rutina?.dias ?? []).reduce(
        (total, dia) => total + (Array.isArray(dia.ejercicios) ? dia.ejercicios.length : 0),
        0
    );
}

export function contarSeriesRutina(rutina) {
    return (rutina?.dias ?? []).reduce(
        (total, dia) => total + (dia.ejercicios ?? []).reduce(
            (subtotal, ejercicio) => subtotal + (Number(ejercicio.series) || 0),
            0
        ),
        0
    );
}

// Rotación determinista: tras el último día completado de la rutina se pasa al
// siguiente. Si hoy ya se completó una sesión de la rutina, se indica y se
// muestra el siguiente día programado.
export function obtenerSiguienteDia(rutina, entrenos = [], hoy = hoyLocal()) {
    const dias = Array.isArray(rutina?.dias) ? rutina.dias : [];
    if (dias.length === 0) {
        return null;
    }

    const idsDias = new Set(dias.map((dia) => dia.id));
    const delRutina = (Array.isArray(entrenos) ? entrenos : [])
        .filter((entreno) => entreno && entreno.rutinaId === rutina.id && idsDias.has(entreno.diaId))
        .map((entreno, orden) => ({ entreno, orden }))
        .sort((a, b) => (
            b.entreno.fecha.localeCompare(a.entreno.fecha) || b.orden - a.orden
        ));

    const ultimo = delRutina[0]?.entreno ?? null;
    const completadoHoy = delRutina.some(({ entreno }) => entreno.fecha === hoy);
    let indice = 0;

    if (ultimo) {
        const anterior = dias.findIndex((dia) => dia.id === ultimo.diaId);
        if (anterior >= 0) {
            indice = (anterior + 1) % dias.length;
        }
    }

    return {
        dia: dias[indice],
        indice,
        diaSiguiente: dias[(indice + 1) % dias.length],
        completadoHoy,
        ultimoEntreno: ultimo
    };
}

export function obtenerDiaSemanaLocal(fecha = new Date()) {
    const dia = fecha.getDay();
    return dia === 0 ? 7 : dia;
}
