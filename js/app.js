// Arranque de IronPulse y navegación inferior.
import { inicializarAjustes, renderizarAjustes } from "./ajustes.js";
import { inicializarAsistente, renderizarAsistente } from "./asistente.js";
import { inicializarBiblioteca, renderizarBiblioteca } from "./biblioteca.js";
import { inicializarCabecera } from "./cabecera.js";
import {
    inicializarEntrenos,
    renderizarEntrenar,
    renderizarHistorial
} from "./entrenos.js";
import { inicializarEstadisticas, renderizarEstadisticas } from "./estadisticas-ui.js";
import { inicializarInicio, renderizarInicio } from "./inicio.js";
import { inicializarPerfil, renderizarPerfil } from "./perfil.js";
import { inicializarProgreso, renderizarProgreso } from "./progreso.js";
import { inicializarPWA } from "./pwa.js";
import { inicializarRangos, renderizarRangos } from "./rangos.js";
import { inicializarRespaldo } from "./respaldo.js";
import { inicializarRutinasUI, renderizarRutinas } from "./rutinas-ui.js";
import { inicializarInterfaz } from "./ui.js";

const PESTANAS = ["inicio", "rangos", "entrenar", "biblioteca", "perfil"];
const PANELES_SECUNDARIOS = ["historial", "progreso", "estadisticas"];
const TITULOS = {
    inicio: "IronPulse · Inicio",
    rangos: "IronPulse · Rangos",
    entrenar: "IronPulse · Entrenar",
    biblioteca: "IronPulse · Biblioteca",
    perfil: "IronPulse · Perfil",
    historial: "IronPulse · Historial",
    progreso: "IronPulse · Progreso",
    estadisticas: "IronPulse · Estadísticas"
};

let panelActivo = "inicio";

function normalizarPanel(nombre) {
    // "ajustes" era el nombre antiguo de la pestaña Perfil: se mantiene como alias.
    if (nombre === "ajustes") {
        return "perfil";
    }
    if (PESTANAS.includes(nombre) || PANELES_SECUNDARIOS.includes(nombre)) {
        return nombre;
    }
    return null;
}

function activarPanel(nombreSolicitado, { desplazar = true } = {}) {
    const nombre = normalizarPanel(nombreSolicitado);
    if (!nombre) {
        return;
    }

    panelActivo = nombre;

    PESTANAS.forEach((clave) => {
        const boton = document.getElementById(`tab-${clave}`);
        const panel = document.getElementById(`panel-${clave}`);
        const activo = clave === nombre;

        if (boton) {
            boton.classList.toggle("activa", activo);
            boton.setAttribute("aria-selected", String(activo));
            boton.tabIndex = activo ? 0 : -1;
        }

        if (panel) {
            panel.hidden = !activo;
        }
    });

    PANELES_SECUNDARIOS.forEach((clave) => {
        const panel = document.getElementById(`panel-${clave}`);
        if (panel) {
            panel.hidden = clave !== nombre;
        }
    });

    switch (nombre) {
        case "inicio":
            renderizarInicio();
            renderizarAsistente();
            break;
        case "rangos":
            renderizarRangos();
            break;
        case "entrenar":
            renderizarEntrenar();
            renderizarRutinas();
            break;
        case "biblioteca":
            renderizarBiblioteca();
            break;
        case "perfil":
            renderizarPerfil();
            renderizarAjustes();
            break;
        case "historial":
            renderizarHistorial();
            break;
        case "progreso":
            renderizarProgreso();
            break;
        case "estadisticas":
            renderizarEstadisticas();
            break;
        default:
            break;
    }

    document.title = TITULOS[nombre];

    if (desplazar) {
        window.scrollTo({ top: 0, behavior: "smooth" });
    }
}

function inicializarNavegacion() {
    const navegacion = document.querySelector(".navegacion-inferior");
    if (!navegacion) {
        return;
    }

    PESTANAS.forEach((clave) => {
        document.getElementById(`tab-${clave}`)?.addEventListener("click", () => {
            activarPanel(clave);
        });
    });

    navegacion.addEventListener("keydown", (evento) => {
        const boton = evento.target.closest('[role="tab"]');
        if (!boton) {
            return;
        }

        const indiceActual = PESTANAS.indexOf(boton.dataset.panel);
        if (indiceActual < 0) {
            return;
        }

        let siguiente = null;

        if (evento.key === "ArrowRight") {
            siguiente = (indiceActual + 1) % PESTANAS.length;
        } else if (evento.key === "ArrowLeft") {
            siguiente = (indiceActual - 1 + PESTANAS.length) % PESTANAS.length;
        } else if (evento.key === "Home") {
            siguiente = 0;
        } else if (evento.key === "End") {
            siguiente = PESTANAS.length - 1;
        }

        if (siguiente === null) {
            return;
        }

        evento.preventDefault();
        const siguienteBoton = document.getElementById(`tab-${PESTANAS[siguiente]}`);
        siguienteBoton?.focus();
        activarPanel(PESTANAS[siguiente]);
    });

    // Botones "Volver a Inicio" de los paneles secundarios.
    document.addEventListener("click", (evento) => {
        const boton = evento.target.closest('button[data-accion="volver-inicio"]');
        if (boton) {
            activarPanel("inicio");
        }
    });
}

function iniciarAplicacion() {
    inicializarInterfaz();
    inicializarCabecera();
    inicializarAjustes();
    inicializarRespaldo();
    inicializarPWA();
    inicializarNavegacion();
    inicializarEntrenos({ irAPestana: activarPanel });
    inicializarRangos({ irAPestana: activarPanel });
    inicializarProgreso({ irAPestana: activarPanel });
    inicializarInicio({ irAPestana: activarPanel });
    inicializarBiblioteca({ irAPestana: activarPanel });
    inicializarRutinasUI({ irAPestana: activarPanel });
    inicializarPerfil();
    inicializarEstadisticas({ irAPestana: activarPanel });
    inicializarAsistente();
    activarPanel(panelActivo, { desplazar: false });
}

if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", iniciarAplicacion, { once: true });
} else {
    iniciarAplicacion();
}
