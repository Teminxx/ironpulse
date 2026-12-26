// Fase social preparada y desacoplada.
// No hay servidor ni cuentas todavía: este módulo define qué datos podrían
// compartirse, respeta la privacidad configurada y produce instantáneas
// sanitizadas que un futuro backend podría consumir sin exponer datos sensibles.
// Nunca incluye peso corporal, medidas, fotos de progreso, borrador, claves de
// API ni ejercicios propios.
import { hoyLocal } from "./fechas.js";
import { calcularEstadisticasGenerales, calcularProgresoCorporal, resumirEntreno } from "./estadisticas.js";
import { calcularResumenRangos } from "./rangos.js";
import { obtenerTodosLosEjercicios } from "./ejercicios.js";

export const VERSION_SOCIAL = 1;
export const SERVIDOR_SOCIAL_DISPONIBLE = false;

export const TIPOS_PUBLICACION = Object.freeze({
    ENTRENO: "entreno",
    RECORD: "record",
    RANGO: "rango",
    LIBRE: "libre"
});

function privacidadDe(datos) {
    return datos?.perfil?.privacidad ?? {};
}

export function puedeCompartir(datos, tipo) {
    const privacidad = privacidadDe(datos);
    if (tipo === TIPOS_PUBLICACION.ENTRENO || tipo === TIPOS_PUBLICACION.RECORD) {
        return Boolean(privacidad.perfilPublico && privacidad.compartirEntrenos);
    }
    if (tipo === TIPOS_PUBLICACION.RANGO) {
        return Boolean(privacidad.perfilPublico);
    }
    return Boolean(privacidad.perfilPublico);
}

export function resumenPrivacidad(datos) {
    const privacidad = privacidadDe(datos);
    return {
        perfilPublico: Boolean(privacidad.perfilPublico),
        compartirEntrenos: Boolean(privacidad.compartirEntrenos),
        compartirFotos: Boolean(privacidad.compartirFotos),
        permitirSeguidores: Boolean(privacidad.permitirSeguidores),
        sincronizacionDisponible: SERVIDOR_SOCIAL_DISPONIBLE
    };
}

// Perfil público mínimo. Devuelve null si el perfil no es público.
export function crearPerfilPublico(datos) {
    const privacidad = privacidadDe(datos);
    if (!privacidad.perfilPublico) {
        return null;
    }

    const nombre = String(datos?.perfil?.nombre ?? "").trim();
    const estadisticas = calcularEstadisticasGenerales(datos);
    const rangos = calcularResumenRangos(datos?.entrenos ?? [], datos?.ajustes ?? {});
    const foto = privacidad.compartirFotos && typeof datos?.perfil?.foto === "string"
        ? datos.perfil.foto
        : "";

    return {
        nombre,
        foto,
        objetivo: String(datos?.perfil?.objetivo ?? ""),
        experiencia: String(datos?.perfil?.experiencia ?? ""),
        estadisticas: {
            entrenos: estadisticas.totalEntrenos,
            volumenTotal: estadisticas.volumenTotal,
            rachaSemanal: estadisticas.racha.racha
        },
        rangos: {
            global: rangos.global?.rango?.rango?.nombre ?? null,
            musculos: rangos.grupos.map((grupo) => ({
                musculo: grupo.nombre,
                rango: grupo.rango?.rango?.nombre ?? null
            }))
        }
    };
}

// Publicación de un entrenamiento terminado. Omite duración exacta si no se
// quiere exponer, pero mantiene el resumen de entrenamiento.
export function crearPublicacionEntreno(entreno, datos) {
    if (!entreno || !puedeCompartir(datos, TIPOS_PUBLICACION.ENTRENO)) {
        return null;
    }

    const mapa = new Map(obtenerTodosLosEjercicios(datos?.ejerciciosPropios ?? []).map((e) => [e.id, e]));
    const resumen = resumirEntreno(entreno);

    return {
        tipo: TIPOS_PUBLICACION.ENTRENO,
        refEntrenoId: entreno.id,
        fecha: entreno.fecha,
        nombreDia: entreno.nombreDia ?? null,
        ejercicios: entreno.ejercicios.map((ejercicioEntreno) => {
            const ejercicio = mapa.get(ejercicioEntreno.ejercicioId);
            const series = ejercicioEntreno.series
                .filter((serie) => serie.tipo !== "calentamiento")
                .map((serie) => ({ peso: Number(serie.peso), reps: Number(serie.reps) }));
            const mejor = series.reduce((actual, serie) => (
                !actual || serie.peso * (1 + 0.033 * serie.reps) > actual.peso * (1 + 0.033 * actual.reps)
                    ? serie
                    : actual
            ), null);
            return {
                nombre: ejercicio?.nombre ?? "Ejercicio",
                grupo: ejercicio?.grupo ?? null,
                series,
                mejor
            };
        }),
        totalSeries: resumen.totalSeries,
        volumen: resumen.volumen,
        duracionMin: resumen.duracionMin
    };
}

export function crearPublicacionRango(datos) {
    if (!puedeCompartir(datos, TIPOS_PUBLICACION.RANGO)) {
        return null;
    }

    const resumen = calcularResumenRangos(datos?.entrenos ?? [], datos?.ajustes ?? {});
    return {
        tipo: TIPOS_PUBLICACION.RANGO,
        fecha: hoyLocal(),
        global: resumen.global?.rango?.rango?.nombre ?? null,
        musculos: resumen.grupos.map((grupo) => ({
            musculo: grupo.nombre,
            rango: grupo.rango?.rango?.nombre ?? null
        }))
    };
}

// Instantánea completa para un futuro endpoint de sincronización. Incluye una
// marca de versión para permitir fusiones sin duplicados en el servidor.
export function exportarInstantaneaSocial(datos, { generadoEl = hoyLocal() } = {}) {
    const publicaciones = [];

    if (puedeCompartir(datos, TIPOS_PUBLICACION.ENTRENO)) {
        (datos?.entrenos ?? []).forEach((entreno) => {
            const publicacion = crearPublicacionEntreno(entreno, datos);
            if (publicacion) {
                publicaciones.push(publicacion);
            }
        });
    }

    return {
        version: VERSION_SOCIAL,
        generadoEl,
        perfil: crearPerfilPublico(datos),
        publicaciones,
        totalFotosPrivadas: calcularProgresoCorporal(datos).totalFotos,
        sincronizacionDisponible: SERVIDOR_SOCIAL_DISPONIBLE
    };
}

// Interfaz documentada para la futura capa remota. Cualquier implementación
// futura (API propia, Supabase, etc.) debe cumplir estas operaciones y trabajar
// con payloads ya sanitizados por las funciones anteriores.
export const CONTRATO_SERVICIO_SOCIAL = Object.freeze({
    obtenerPerfilPublico: "GET /social/perfiles/:id",
    seguir: "POST /social/seguidores",
    dejarDeSeguir: "DELETE /social/seguidores/:id",
    publicar: "POST /social/publicaciones",
    feed: "GET /social/feed",
    comentar: "POST /social/publicaciones/:id/comentarios",
    reaccionar: "POST /social/publicaciones/:id/reacciones",
    retos: "GET /social/retos",
    comparar: "GET /social/comparativas"
});
