// Interfaz del asistente de entrenamiento.
// Funciona siempre con el motor local (asistente-motor.js) y, si el usuario lo
// configura en Perfil, puede consultar un proveedor externo compatible con la
// API de chat completions. En ese caso solo se envían totales agregados:
// nunca fotos, medidas corporales, peso corporal ni claves.
import { cargarDatos } from "./almacen.js";
import { PREGUNTAS_RAPIDAS, responderConsulta } from "./asistente-motor.js";
import { hoyLocal } from "./fechas.js";
import {
    calcularEstadisticasGenerales,
    calcularEstadisticasMusculares
} from "./estadisticas.js";
import { calcularResumenRangos } from "./rangos.js";
import { mostrarAviso } from "./ui.js";

const SUGERENCIAS_INICIALES = [...PREGUNTAS_RAPIDAS];
const TIEMPO_MAXIMO_PROVEEDOR = 15000;

let inicializado = false;
let enviando = false;
let sugerencias = [...SUGERENCIAS_INICIALES];
const mensajes = [
    {
        rol: "asistente",
        texto: "Hola. Puedo responder con tus datos guardados en este dispositivo: tu último entrenamiento, tus marcas, la próxima carga recomendada, qué músculo entrenas menos o cómo evolucionas. Elige una pregunta o escribe la tuya.",
        proveedor: "local"
    }
];

export function inicializarAsistente() {
    if (inicializado) {
        return;
    }

    const formulario = document.getElementById("form-asistente-chat");
    const entrada = document.getElementById("asistente-entrada");
    const contenedorSugerencias = document.getElementById("asistente-sugerencias");

    if (!formulario || !entrada || !contenedorSugerencias) {
        return;
    }

    entrada.setAttribute("enterkeyhint", "send");

    formulario.addEventListener("submit", (evento) => {
        evento.preventDefault();
        const pregunta = entrada.value.trim();

        if (!pregunta || enviando) {
            return;
        }

        entrada.value = "";
        enviarPregunta(pregunta);
    });

    contenedorSugerencias.addEventListener("click", (evento) => {
        const boton = evento.target.closest("button[data-pregunta]");
        if (!boton || enviando) {
            return;
        }

        enviarPregunta(boton.dataset.pregunta);
    });

    document.addEventListener("ironpulse:datos-actualizados", actualizarModoAsistente);

    inicializado = true;
    renderizarAsistente();
}

export function renderizarAsistente() {
    if (!inicializado) {
        return;
    }

    actualizarModoAsistente();
    renderizarMensajes();
    renderizarSugerencias();
}

function configuracionAsistente() {
    const datos = cargarDatos();
    const asistente = datos.asistente ?? { proveedor: "local", endpoint: "", modelo: "", clave: "" };
    return {
        ...asistente,
        proveedor: asistente.proveedor === "compatible" ? "compatible" : "local"
    };
}

function proveedorExternoListo(config) {
    return config.proveedor === "compatible"
        && typeof config.endpoint === "string"
        && /^https?:\/\//i.test(config.endpoint.trim())
        && typeof config.modelo === "string"
        && config.modelo.trim().length > 0;
}

function actualizarModoAsistente() {
    const etiqueta = document.getElementById("asistente-modo");
    if (!etiqueta) {
        return;
    }

    const listo = proveedorExternoListo(configuracionAsistente());
    etiqueta.textContent = listo ? "Externo + local" : "Local";
    etiqueta.classList.toggle("etiqueta-ia-externa", listo);
    etiqueta.title = listo
        ? "Usa el proveedor configurado en Perfil y vuelve al motor local si falla."
        : "Respuestas calculadas en este dispositivo con tus datos reales.";
}

function renderizarMensajes() {
    const contenedor = document.getElementById("asistente-mensajes");
    if (!contenedor) {
        return;
    }

    contenedor.replaceChildren();

    mensajes.forEach((mensaje) => {
        const burbuja = document.createElement("article");
        burbuja.className = `mensaje-asistente mensaje-${mensaje.rol}`;

        const etiqueta = document.createElement("span");
        etiqueta.className = "mensaje-autor";
        if (mensaje.rol === "usuario") {
            etiqueta.textContent = "Tú";
        } else {
            etiqueta.textContent = mensaje.proveedor === "externo"
                ? "Asistente · proveedor externo"
                : "Asistente · local";
        }

        const texto = document.createElement("p");
        texto.className = "mensaje-texto";
        texto.textContent = mensaje.texto;

        burbuja.append(etiqueta, texto);
        contenedor.appendChild(burbuja);
    });

    if (enviando) {
        const esperando = document.createElement("p");
        esperando.className = "mensaje-esperando";
        esperando.textContent = "Calculando respuesta...";
        contenedor.appendChild(esperando);
    }

    contenedor.scrollTop = contenedor.scrollHeight;
}

function renderizarSugerencias() {
    const contenedor = document.getElementById("asistente-sugerencias");
    if (!contenedor) {
        return;
    }

    contenedor.replaceChildren();

    sugerencias.slice(0, 6).forEach((pregunta) => {
        const boton = document.createElement("button");
        boton.type = "button";
        boton.className = "chip-pregunta";
        boton.dataset.pregunta = pregunta;
        boton.textContent = pregunta;
        boton.disabled = enviando;
        contenedor.appendChild(boton);
    });
}

async function enviarPregunta(pregunta) {
    if (enviando) {
        return;
    }

    const textoLimpio = String(pregunta ?? "").trim().slice(0, 300);
    if (!textoLimpio) {
        return;
    }

    mensajes.push({ rol: "usuario", texto: textoLimpio });
    enviando = true;
    actualizarControlesEnvio(true);
    renderizarMensajes();

    const datos = cargarDatos();
    const respuestaLocal = responderConsulta(textoLimpio, datos, { hoy: hoyLocal() });
    const config = configuracionAsistente();
    let respuesta = {
        texto: respuestaLocal.texto,
        proveedor: "local"
    };

    if (proveedorExternoListo(config)) {
        try {
            const textoExterno = await consultarProveedorExterno(textoLimpio, datos, config);
            respuesta = { texto: textoExterno, proveedor: "externo" };
        } catch (error) {
            console.warn("El proveedor externo del asistente no respondió; se usa el motor local.");
            mostrarAviso("El proveedor externo no respondió. Se muestra la respuesta local.", "aviso", 5000);
        }
    }

    mensajes.push({
        rol: "asistente",
        texto: respuesta.texto,
        proveedor: respuesta.proveedor
    });
    sugerencias = Array.isArray(respuestaLocal.sugerencias) && respuestaLocal.sugerencias.length > 0
        ? [...respuestaLocal.sugerencias]
        : [...SUGERENCIAS_INICIALES];
    enviando = false;
    actualizarControlesEnvio(false);
    renderizarMensajes();
    renderizarSugerencias();
}

function actualizarControlesEnvio(ocupado) {
    const boton = document.getElementById("btn-enviar-asistente");
    const entrada = document.getElementById("asistente-entrada");
    const formulario = document.getElementById("form-asistente-chat");

    if (boton) {
        boton.disabled = ocupado;
        boton.textContent = ocupado ? "..." : "Enviar";
    }
    if (entrada) {
        entrada.disabled = ocupado;
    }
    if (formulario) {
        formulario.setAttribute("aria-busy", String(ocupado));
    }
}

// Contexto agregado y saneado para proveedores externos. No incluye datos
// personales sensibles ni el contenido de fotos o medidas.
export function construirContextoAsistente(datos, hoy = hoyLocal()) {
    const general = calcularEstadisticasGenerales(datos, { hoy });
    const musculares = calcularEstadisticasMusculares(datos, { hoy, semanas: 4 });
    const rangos = calcularResumenRangos(datos?.entrenos ?? [], datos?.ajustes ?? {});

    return {
        totalEntrenos: general.totalEntrenos,
        totalSeries: general.totalSeries,
        volumenTotal: Math.round(general.volumenTotal),
        tiempoTotalMin: general.tiempoTotalMin,
        frecuenciaSemanalPromedio: general.frecuenciaSemanalPromedio,
        racha: {
            semanas: general.racha.racha,
            entrenosSemanaActual: general.racha.entrenosSemanaActual,
            objetivoSemanal: general.racha.objetivoSemanal
        },
        seriesSemanaActual: general.seriesSemanaActual.reduce((total, dia) => total + dia.series, 0),
        musculos: musculares.musculos.map((musculo) => ({
            musculo: musculo.musculo,
            seriesSemanales: musculo.seriesPorSemana,
            seriesSemanaActual: musculo.seriesSemanaActual,
            distribucionPct: musculo.distribucionPct
        })),
        rangos: {
            global: rangos.global?.rango?.rango?.nombre ?? null,
            musculos: rangos.grupos.map((grupo) => ({
                musculo: grupo.nombre,
                rango: grupo.rango?.rango?.nombre ?? null
            }))
        },
        ultimosEntrenos: general.ultimosEntrenos.slice(0, 4).map((entreno) => ({
            fecha: entreno.fecha,
            ejercicios: entreno.totalEjercicios,
            series: entreno.totalSeries,
            volumen: Math.round(entreno.volumen),
            duracionMin: entreno.duracionMin
        })),
        recordsRecientes: general.prs.slice(0, 5).map((pr) => ({
            fecha: pr.fecha,
            ejercicio: pr.nombre,
            tipo: pr.etiqueta,
            valor: pr.valor
        }))
    };
}

async function consultarProveedorExterno(pregunta, datos, config) {
    const controlador = new AbortController();
    const temporizador = window.setTimeout(() => controlador.abort(), TIEMPO_MAXIMO_PROVEEDOR);

    try {
        const contexto = construirContextoAsistente(datos);
        const cabeceras = {
            "Content-Type": "application/json"
        };
        const clave = String(config.clave ?? "").trim();
        if (clave) {
            cabeceras.Authorization = `Bearer ${clave}`;
        }

        const respuesta = await fetch(config.endpoint.trim(), {
            method: "POST",
            headers: cabeceras,
            body: JSON.stringify({
                model: config.modelo.trim(),
                temperature: 0.2,
                max_tokens: 400,
                messages: [
                    {
                        role: "system",
                        content: [
                            "Eres el asistente de entrenamiento de IronPulse.",
                            "Responde en español, de forma breve y práctica, usando solo los datos agregados proporcionados.",
                            "No inventes marcas ni percentiles. Si faltan datos, dilo.",
                            "No des diagnósticos médicos ni afirmaciones sobre genética, físico o fotos; recomienda consultar a un profesional sanitario cuando corresponda.",
                            "Los rangos de IronPulse son umbrales internos de la app, no percentiles reales."
                        ].join(" ")
                    },
                    {
                        role: "user",
                        content: `Datos agregados del usuario (JSON): ${JSON.stringify(contexto)}\n\nPregunta: ${pregunta}`
                    }
                ]
            }),
            signal: controlador.signal
        });

        if (!respuesta.ok) {
            throw new Error(`El proveedor respondió con estado ${respuesta.status}.`);
        }

        const contenido = await respuesta.json();
        const texto = contenido?.choices?.[0]?.message?.content;
        if (typeof texto !== "string" || !texto.trim()) {
            throw new Error("El proveedor devolvió una respuesta vacía.");
        }

        return texto.trim().slice(0, 2500);
    } finally {
        window.clearTimeout(temporizador);
    }
}
